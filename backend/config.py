import os

GROQ_API_KEY = "Actual key"  # paste your real Groq key
LLM_MODEL = "llama-3.3-70b-versatile"
EMBEDDING_MODEL = "all-MiniLM-L6-v2"

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
SUBJECT_MATERIALS_DIR = os.path.join(BASE_DIR, "..", "subject_materials")
VECTOR_DB_DIR = os.path.join(BASE_DIR, "..", "vector_db")

CHUNK_SIZE = 500
CHUNK_OVERLAP = 50
TOP_K_RESULTS = 4

CORS_ORIGINS = ["*"]