import faiss
import pickle
import numpy as np
from sentence_transformers import SentenceTransformer

embedder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")


def retrieve_notes(subject, query, top_k=3):
    index = faiss.read_index(f"vector_db/{subject}/index.bin")

    with open(f"vector_db/{subject}/chunks.pkl", "rb") as f:
        chunks = pickle.load(f)

    q_emb = embedder.encode([query])
    _, I = index.search(np.array(q_emb), top_k)

    results = [chunks[i] for i in I[0] if i < len(chunks)]

    return "\n".join(results)