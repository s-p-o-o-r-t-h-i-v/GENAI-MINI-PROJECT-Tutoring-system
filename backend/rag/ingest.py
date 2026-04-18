import os, fitz, pickle, faiss, numpy as np
from sentence_transformers import SentenceTransformer
from langchain_text_splitters import RecursiveCharacterTextSplitter
embedder = SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")


def build_subject_index(subject):
    folder = f"../subject_materials/{subject}"
    chunks = []
    splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)

    for file in os.listdir(folder):
        if file.endswith((".pdf", ".pptx")):
            if file.endswith(".pdf"):
                doc = fitz.open(os.path.join(folder, file))
                text = "".join([p.get_text() for p in doc])
                chunks.extend(splitter.split_text(text))

    embeddings = embedder.encode(chunks)
    index = faiss.IndexFlatL2(embeddings.shape[1])
    index.add(np.array(embeddings))

    os.makedirs(f"vector_db/{subject}", exist_ok=True)
    faiss.write_index(index, f"vector_db/{subject}/index.bin")

    with open(f"vector_db/{subject}/chunks.pkl", "wb") as f:
        pickle.dump(chunks, f)