from fastapi import FastAPI, HTTPException, UploadFile, File, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
from rag.pipeline import build_rag_chain, ask
from rag.mcq_generator import generate_mcq
from multilingual.translator import detect_and_translate_to_english, translate_to_language
from rl.difficulty import record_score, record_mcq_score, get_difficulty, get_difficulty_prompt, get_score_summary
from auth import register_user, login_user, verify_token
from config import SUBJECT_MATERIALS_DIR, VECTOR_DB_DIR, EMBEDDING_MODEL, CHUNK_SIZE, CHUNK_OVERLAP
import os, shutil, sqlite3, json, threading
from contextlib import contextmanager

from langchain_community.document_loaders import PyPDFLoader, TextLoader, DirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_chroma import Chroma
from langchain_huggingface import HuggingFaceEmbeddings

app = FastAPI(title="AI Tutor API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

rag_chains: dict[str, object] = {}
SUBJECTS = ["cloud_computing", "OOAD", "dbms"]

# ── Per-user DB directory ──────────────────────────────────────────────────────
USER_DB_DIR = os.path.join("history_data", "users")
os.makedirs(USER_DB_DIR, exist_ok=True)

# One lock per user to prevent concurrent write conflicts
_db_locks: dict[str, threading.Lock] = {}
_locks_meta = threading.Lock()

def _get_lock(username: str) -> threading.Lock:
    with _locks_meta:
        if username not in _db_locks:
            _db_locks[username] = threading.Lock()
        return _db_locks[username]

def _db_path(username: str) -> str:
    """Return the SQLite file path for a given user."""
    safe = "".join(c for c in username if c.isalnum() or c in ("_", "-"))
    return os.path.join(USER_DB_DIR, f"{safe}.db")

@contextmanager
def _get_conn(username: str):
    """Thread-safe context manager that yields a sqlite3.Connection."""
    lock = _get_lock(username)
    path = _db_path(username)
    with lock:
        conn = sqlite3.connect(path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

def _init_user_db(username: str):
    """Create tables for a user if they don't exist yet."""
    with _get_conn(username) as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS chat_messages (
                id        INTEGER PRIMARY KEY AUTOINCREMENT,
                subject   TEXT    NOT NULL,
                role      TEXT    NOT NULL,          -- 'user' | 'bot' | 'system'
                text      TEXT    NOT NULL,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            );

            CREATE TABLE IF NOT EXISTS mcq_attempts (
                id             INTEGER PRIMARY KEY AUTOINCREMENT,
                subject        TEXT    NOT NULL,
                question       TEXT    NOT NULL,
                options_json   TEXT    NOT NULL,
                correct_answer TEXT    NOT NULL,
                selected       TEXT    NOT NULL,
                is_correct     INTEGER NOT NULL,     -- 0 or 1
                difficulty     TEXT,
                topic          TEXT,
                explanation    TEXT,
                created_at     DATETIME DEFAULT CURRENT_TIMESTAMP
            );
        """)

# ── Chat history helpers ───────────────────────────────────────────────────────

def get_chat_hist(username: str, subject: str) -> list[dict]:
    _init_user_db(username)
    with _get_conn(username) as conn:
        rows = conn.execute(
            "SELECT role, text FROM chat_messages WHERE subject = ? ORDER BY id",
            (subject,)
        ).fetchall()
    return [{"role": r["role"], "text": r["text"]} for r in rows]

def save_chat_msg(username: str, subject: str, role: str, text: str):
    _init_user_db(username)
    with _get_conn(username) as conn:
        conn.execute(
            "INSERT INTO chat_messages (subject, role, text) VALUES (?, ?, ?)",
            (subject, role, text)
        )

def insert_session_break(username: str, subject: str):
    """Insert a SESSION_BREAK system marker."""
    save_chat_msg(username, subject, "system", "SESSION_BREAK")

def clear_chat_hist(username: str, subject: str):
    _init_user_db(username)
    with _get_conn(username) as conn:
        conn.execute(
            "DELETE FROM chat_messages WHERE subject = ?",
            (subject,)
        )

def restore_session_messages(username: str, subject: str, messages: list[dict]):
    """
    Replace the active (post-last-break) messages with the given list.
    Keeps all archived session rows intact; only touches rows after the last SESSION_BREAK.
    """
    _init_user_db(username)
    with _get_conn(username) as conn:
        # Find the id of the last SESSION_BREAK for this subject
        row = conn.execute(
            """SELECT MAX(id) as max_id FROM chat_messages
               WHERE subject = ? AND role = 'system' AND text = 'SESSION_BREAK'""",
            (subject,)
        ).fetchone()
        last_break_id = row["max_id"] if row["max_id"] else 0

        # Delete everything after the last break
        conn.execute(
            "DELETE FROM chat_messages WHERE subject = ? AND id > ?",
            (subject, last_break_id)
        )

        # Re-insert the restored messages
        for m in messages:
            conn.execute(
                "INSERT INTO chat_messages (subject, role, text) VALUES (?, ?, ?)",
                (subject, m["role"], m["text"])
            )

# ── MCQ history helpers ────────────────────────────────────────────────────────

def get_mcq_hist(username: str, subject: str) -> list[dict]:
    _init_user_db(username)
    with _get_conn(username) as conn:
        rows = conn.execute(
            """SELECT question, options_json, correct_answer, selected,
                      is_correct, difficulty, topic, explanation
               FROM mcq_attempts WHERE subject = ? ORDER BY id""",
            (subject,)
        ).fetchall()
    result = []
    for r in rows:
        result.append({
            "question":       r["question"],
            "options":        json.loads(r["options_json"]),
            "answer":         r["correct_answer"],
            "selected":       r["selected"],
            "correct":        bool(r["is_correct"]),
            "difficulty":     r["difficulty"],
            "topic":          r["topic"],
            "explanation":    r["explanation"],
        })
    return result

def save_mcq_attempt(username: str, subject: str, mcq: dict, selected: str, is_correct: bool):
    _init_user_db(username)
    with _get_conn(username) as conn:
        conn.execute(
            """INSERT INTO mcq_attempts
               (subject, question, options_json, correct_answer, selected,
                is_correct, difficulty, topic, explanation)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                subject,
                mcq.get("question", ""),
                json.dumps(mcq.get("options", {})),
                mcq.get("answer", ""),
                selected,
                int(is_correct),
                mcq.get("difficulty"),
                mcq.get("topic"),
                mcq.get("explanation"),
            )
        )

def clear_all_user_data(username: str):
    _init_user_db(username)
    with _get_conn(username) as conn:
        conn.execute("DELETE FROM chat_messages")
        conn.execute("DELETE FROM mcq_attempts")

# ── RAG helpers ───────────────────────────────────────────────────────────────

def get_or_build_chain(subject):
    if subject not in rag_chains:
        print(f"Building RAG chain for: {subject}")
        rag_chains[subject] = build_rag_chain(subject)
    return rag_chains[subject]

def index_subject(subject):
    subject_folder = os.path.join(SUBJECT_MATERIALS_DIR, subject)
    subject_db     = os.path.join(VECTOR_DB_DIR, subject)
    os.makedirs(subject_folder, exist_ok=True)
    os.makedirs(subject_db,     exist_ok=True)
    all_docs = []
    try:
        all_docs.extend(DirectoryLoader(subject_folder, glob="**/*.pdf",
            loader_cls=PyPDFLoader, recursive=True, show_progress=False).load())
    except: pass
    try:
        all_docs.extend(DirectoryLoader(subject_folder, glob="**/*.txt",
            loader_cls=TextLoader, recursive=True, show_progress=False).load())
    except: pass
    if not all_docs:
        return 0
    chunks = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE, chunk_overlap=CHUNK_OVERLAP
    ).split_documents(all_docs)
    Chroma.from_documents(
        documents=chunks,
        embedding=HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL),
        persist_directory=subject_db
    )
    if subject in rag_chains:
        del rag_chains[subject]
    return len(chunks)

def subject_has_docs(subject):
    subject_db = os.path.join(VECTOR_DB_DIR, subject)
    if not os.path.exists(subject_db):
        return False
    return len(os.listdir(subject_db)) > 0

# ── Schemas ───────────────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    username: str
    password: str
    email: str

class LoginRequest(BaseModel):
    username: str
    password: str

class QuestionRequest(BaseModel):
    question:    str
    student_id:  str = "default"
    target_lang: str = "en"
    subject:     str = "cloud_computing"

class FeedbackRequest(BaseModel):
    student_id: str
    correct:    bool

class MCQRequest(BaseModel):
    topic:      str
    student_id: str = "default"
    subject:    str = "cloud_computing"

class MCQAnswerRequest(BaseModel):
    student_id:     str
    selected:       str
    correct_answer: str
    question:       str
    difficulty:     str
    subject:        str = "cloud_computing"
    mcq:            Optional[dict] = None

class NewChatRequest(BaseModel):
    student_id: str
    subject:    str

class RestoreSessionRequest(BaseModel):
    student_id: str
    subject:    str
    messages:   list[dict]

# ── Startup ───────────────────────────────────────────────────────────────────

@app.on_event("startup")
async def startup():
    print("AI Tutor API started. Per-user SQLite databases at:", USER_DB_DIR)

# ── Auth ──────────────────────────────────────────────────────────────────────

@app.post("/auth/register")
async def register(req: RegisterRequest):
    if len(req.username) < 3:
        raise HTTPException(status_code=400, detail="Username must be at least 3 characters")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
    if "@" not in req.email:
        raise HTTPException(status_code=400, detail="Invalid email")
    result = register_user(req.username, req.password, req.email)
    if not result["success"]:
        raise HTTPException(status_code=400, detail=result["message"])
    # Pre-create the user's DB
    _init_user_db(req.username)
    return result

@app.post("/auth/login")
async def login(req: LoginRequest):
    result = login_user(req.username, req.password)
    if not result["success"]:
        raise HTTPException(status_code=401, detail=result["message"])
    # Ensure DB exists for returning users
    _init_user_db(req.username)
    return result

@app.get("/auth/me")
async def me(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Not authenticated")
    token = authorization.replace("Bearer ", "")
    username = verify_token(token)
    if not username:
        raise HTTPException(status_code=401, detail="Invalid token")
    return {"username": username, "authenticated": True}

# ── Subjects ──────────────────────────────────────────────────────────────────

@app.get("/")
def root():
    return {"message": "AI Tutor API is running"}

@app.get("/subjects")
def get_subjects():
    result = []
    for subject in SUBJECTS:
        folder = os.path.join(SUBJECT_MATERIALS_DIR, subject)
        os.makedirs(folder, exist_ok=True)
        files   = [f for f in os.listdir(folder) if f.endswith((".pdf", ".txt"))]
        db_path = os.path.join(VECTOR_DB_DIR, subject)
        result.append({
            "id":         subject,
            "name":       subject.replace("_", " ").title(),
            "files":      files,
            "indexed":    os.path.exists(db_path) and len(os.listdir(db_path)) > 0,
            "file_count": len(files),
        })
    return result

@app.post("/upload/{subject}")
async def upload_file(subject: str, file: UploadFile = File(...)):
    if subject not in SUBJECTS:
        raise HTTPException(status_code=400, detail="Invalid subject")
    if not file.filename.endswith((".pdf", ".txt")):
        raise HTTPException(status_code=400, detail="Only PDF and TXT files allowed")
    subject_folder = os.path.join(SUBJECT_MATERIALS_DIR, subject)
    os.makedirs(subject_folder, exist_ok=True)
    with open(os.path.join(subject_folder, file.filename), "wb") as f:
        shutil.copyfileobj(file.file, f)
    return {"message": f"Uploaded {file.filename}", "filename": file.filename}

@app.post("/index/{subject}")
async def index_subject_route(subject: str):
    if subject not in SUBJECTS:
        raise HTTPException(status_code=400, detail="Invalid subject")
    try:
        chunks = index_subject(subject)
        if chunks == 0:
            return {"message": "No files found. Upload files first.", "chunks": 0}
        return {"message": f"Successfully indexed {chunks} chunks for {subject}", "chunks": chunks}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.delete("/delete/{subject}/{filename}")
async def delete_file(subject: str, filename: str):
    if subject not in SUBJECTS:
        raise HTTPException(status_code=400, detail="Invalid subject")
    file_path = os.path.join(SUBJECT_MATERIALS_DIR, subject, filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="File not found")
    os.remove(file_path)
    subject_db = os.path.join(VECTOR_DB_DIR, subject)
    if os.path.exists(subject_db):
        shutil.rmtree(subject_db)
        os.makedirs(subject_db, exist_ok=True)
    if subject in rag_chains:
        del rag_chains[subject]
    return {"message": f"Deleted {filename} and cleared index."}

# ── Ask ───────────────────────────────────────────────────────────────────────

@app.post("/ask")
async def ask_question(req: QuestionRequest):
    try:
        if not subject_has_docs(req.subject):
            subject_name = req.subject.replace("_", " ").title()
            return {
                "answer": f"⚠️ No study material found for {subject_name}.\n\nTo get started:\n1. Go back to Home\n2. Upload a PDF for this subject\n3. Click 'Index Files'\n4. Come back and ask questions!",
                "sources": [], "difficulty": get_difficulty(req.student_id), "validation": None,
            }
        chain = get_or_build_chain(req.subject)
        print(f"[{req.subject}] [{req.student_id}] Q: {req.question}")
        english_q, _ = detect_and_translate_to_english(req.question)
        difficulty_hint = get_difficulty_prompt(req.student_id)
        full_query = f"{difficulty_hint}\n\nQuestion: {english_q}"
        result = ask(full_query, chain, subject=req.subject, validate=True)
        answer = translate_to_language(result["answer"], req.target_lang)
        save_chat_msg(req.student_id, req.subject, "user", req.question)
        save_chat_msg(req.student_id, req.subject, "bot",  answer)
        return {
            "answer": answer, "sources": result["sources"],
            "difficulty": get_difficulty(req.student_id),
            "validation": result.get("validation"),
        }
    except Exception as e:
        print(f"ERROR: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ── Chat history ──────────────────────────────────────────────────────────────

@app.get("/history/chat/{student_id}/{subject}")
async def get_chat_history_route(student_id: str, subject: str):
    history = get_chat_hist(student_id, subject)
    return {
        "student_id": student_id,
        "subject":    subject,
        "history":    history,
        "count":      len(history),
    }

@app.post("/history/new_session")
async def new_session(req: NewChatRequest):
    """Insert a SESSION_BREAK marker so the next load splits sessions correctly."""
    insert_session_break(req.student_id, req.subject)
    return {"message": f"Session break saved for {req.student_id}/{req.subject}"}

@app.post("/history/restore_session")
async def restore_session(req: RestoreSessionRequest):
    """Replace the active (post-last-break) messages with the provided list."""
    restore_session_messages(req.student_id, req.subject, req.messages)
    return {"message": f"Session restored for {req.student_id}/{req.subject}"}

@app.post("/history/new_chat")
async def new_chat(req: NewChatRequest):
    """Legacy endpoint: clear all chat history for a subject."""
    clear_chat_hist(req.student_id, req.subject)
    return {"message": f"New chat started for {req.student_id}/{req.subject}"}

@app.delete("/history/clear/{student_id}")
async def clear_all_history(student_id: str):
    """Wipe all chat and MCQ data for a user."""
    clear_all_user_data(student_id)
    return {"message": f"Cleared all history for {student_id}"}

# ── MCQ ───────────────────────────────────────────────────────────────────────

@app.get("/history/mcq/{student_id}/{subject}")
async def get_mcq_history_route(student_id: str, subject: str):
    history = get_mcq_hist(student_id, subject)
    total   = len(history)
    correct = sum(1 for h in history if h["correct"])
    return {
        "student_id": student_id,
        "subject":    subject,
        "history":    history,
        "total":      total,
        "correct":    correct,
        "percentage": round((correct / total) * 100) if total > 0 else 0,
    }

@app.post("/mcq/generate")
async def get_mcq(req: MCQRequest):
    try:
        if not subject_has_docs(req.subject):
            raise HTTPException(status_code=400, detail="No study material found. Upload and index a PDF first.")
        difficulty = get_difficulty(req.student_id)
        return generate_mcq(req.topic, difficulty, req.subject)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/mcq/submit")
async def submit_mcq(req: MCQAnswerRequest):
    try:
        correct = req.selected == req.correct_answer
        record_mcq_score(req.student_id, correct, req.question, req.difficulty)
        summary = get_score_summary(req.student_id)
        if req.mcq:
            save_mcq_attempt(req.student_id, req.subject, req.mcq, req.selected, correct)
        return {
            "correct":        correct,
            "correct_answer": req.correct_answer,
            "new_difficulty": get_difficulty(req.student_id),
            "score_summary":  summary,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/feedback")
async def submit_feedback(req: FeedbackRequest):
    record_score(req.student_id, req.correct)
    return {"message": "Feedback recorded"}

@app.get("/score/{student_id}")
async def get_score(student_id: str):
    return {
        "summary":            get_score_summary(student_id),
        "current_difficulty": get_difficulty(student_id),
    }

# ── Admin: list all user databases ────────────────────────────────────────────

@app.get("/admin/users")
async def list_users():
    """Returns basic stats for every user that has a database file."""
    users = []
    for fname in os.listdir(USER_DB_DIR):
        if not fname.endswith(".db"):
            continue
        username = fname[:-3]
        try:
            with _get_conn(username) as conn:
                chat_count = conn.execute("SELECT COUNT(*) FROM chat_messages").fetchone()[0]
                mcq_count  = conn.execute("SELECT COUNT(*) FROM mcq_attempts").fetchone()[0]
            users.append({
                "username":      username,
                "db_file":       fname,
                "chat_messages": chat_count,
                "mcq_attempts":  mcq_count,
                "db_size_kb":    round(os.path.getsize(_db_path(username)) / 1024, 1),
            })
        except Exception:
            pass
    return {"users": users, "total": len(users)}

@app.get("/health")
def health():
    return {"status": "ok", "user_db_dir": USER_DB_DIR}