from langchain_groq import ChatGroq
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_core.runnables import RunnablePassthrough
from config import LLM_MODEL, GROQ_API_KEY, VECTOR_DB_DIR, EMBEDDING_MODEL, TOP_K_RESULTS
from rag.validator import validate_response
import os

prompt = ChatPromptTemplate.from_template("""
You are an intelligent subject tutor. Use ONLY the following context from the uploaded study material to answer the student's question.

If the context is empty or does not contain relevant information, say exactly:
"I don't have enough study material to answer this. Please upload and index the relevant PDF first."

Do NOT use any outside knowledge. Only answer from the context below.

Context:
{context}

Question: {question}

Answer:""")

def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs)

def has_documents(subject: str) -> bool:
    """Check if vector DB exists and has documents for this subject."""
    subject_db_path = os.path.join(VECTOR_DB_DIR, subject)
    if not os.path.exists(subject_db_path):
        return False
    # Check if chroma DB has any files
    files = os.listdir(subject_db_path)
    return len(files) > 0

def build_rag_chain(subject: str = "cloud_computing"):
    llm = ChatGroq(model=LLM_MODEL, groq_api_key=GROQ_API_KEY, temperature=0.3)
    subject_db_path = os.path.join(VECTOR_DB_DIR, subject)
    os.makedirs(subject_db_path, exist_ok=True)
    embeddings = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL)
    vectorstore = Chroma(persist_directory=subject_db_path, embedding_function=embeddings)
    retriever = vectorstore.as_retriever(search_kwargs={"k": TOP_K_RESULTS})
    chain = (
        {"context": retriever | format_docs, "question": RunnablePassthrough()}
        | prompt | llm | StrOutputParser()
    )
    return chain

def ask(question: str, chain=None, subject: str = "cloud_computing", validate: bool = True) -> dict:
    # Block if no documents uploaded
    if not has_documents(subject):
        return {
            "answer": "⚠️ No study material found for this subject. Please upload a PDF and click 'Index Files' first.",
            "sources": [],
            "validation": None
        }

    if chain is None:
        chain = build_rag_chain(subject)

    print(f"  [Layer 1] Generating response...")
    raw_answer = chain.invoke(question)
    print(f"  [Layer 1] Done.")

    # Also block if LLM says no context
    no_context_phrases = [
        "don't have enough study material",
        "no relevant information",
        "context is empty",
        "cannot answer",
        "no information available"
    ]
    if any(p in raw_answer.lower() for p in no_context_phrases):
        return {
            "answer": "⚠️ I couldn't find relevant information in the uploaded material. Try uploading more PDFs or ask a different question.",
            "sources": [],
            "validation": None
        }

    if not validate:
        return {"answer": raw_answer, "sources": [], "validation": None}

    print(f"  [Layer 2] Validating...")
    validation = validate_response(question, raw_answer)
    print(f"  [Layer 2] Verdict: {validation['verdict']}")

    return {
        "answer": validation["final_response"],
        "sources": [],
        "validation": {
            "verdict": validation["verdict"],
            "confidence": validation["confidence"],
            "issues": validation["issues"],
            "was_revised": validation["was_revised"],
            "original": validation["original_response"] if validation["was_revised"] else None
        }
    }