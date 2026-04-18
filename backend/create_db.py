import os
from langchain_community.document_loaders import DirectoryLoader, PyPDFLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_chroma import Chroma
from langchain_huggingface import HuggingFaceEmbeddings
from config import SUBJECT_MATERIALS_DIR, VECTOR_DB_DIR, EMBEDDING_MODEL, CHUNK_SIZE, CHUNK_OVERLAP

SUBJECTS = ["cloud_computing", "computer_networks", "dbms"]

def create_db_for_subject(subject: str):
    subject_folder = os.path.join(SUBJECT_MATERIALS_DIR, subject)
    subject_db = os.path.join(VECTOR_DB_DIR, subject)

    if not os.path.exists(subject_folder):
        print(f"  Folder not found, skipping: {subject_folder}")
        return

    os.makedirs(subject_db, exist_ok=True)
    all_docs = []

    try:
        pdf_loader = DirectoryLoader(
            subject_folder, glob="**/*.pdf",
            loader_cls=PyPDFLoader, recursive=True, show_progress=True
        )
        pdf_docs = pdf_loader.load()
        print(f"  PDFs loaded: {len(pdf_docs)} pages")
        all_docs.extend(pdf_docs)
    except Exception as e:
        print(f"  PDF error: {e}")

    try:
        txt_loader = DirectoryLoader(
            subject_folder, glob="**/*.txt",
            loader_cls=TextLoader, recursive=True, show_progress=True
        )
        txt_docs = txt_loader.load()
        print(f"  TXT loaded: {len(txt_docs)} chunks")
        all_docs.extend(txt_docs)
    except Exception as e:
        print(f"  TXT error: {e}")

    if not all_docs:
        print(f"  No documents found in {subject_folder} — skipping.")
        return

    print(f"  Total: {len(all_docs)} pages/chunks")

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=CHUNK_SIZE,
        chunk_overlap=CHUNK_OVERLAP
    )
    chunks = splitter.split_documents(all_docs)
    print(f"  Split into {len(chunks)} chunks")

    print(f"  Generating embeddings...")
    embeddings = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL)
    Chroma.from_documents(
        documents=chunks,
        embedding=embeddings,
        persist_directory=subject_db
    )
    print(f"  Done! Saved to: {subject_db}")

def create_all():
    print("=" * 50)
    print("Indexing all subjects...")
    print("=" * 50)
    for subject in SUBJECTS:
        print(f"\n>>> Subject: {subject}")
        create_db_for_subject(subject)
    print("\n" + "=" * 50)
    print("All subjects indexed!")
    print("=" * 50)

if __name__ == "__main__":
    create_all()