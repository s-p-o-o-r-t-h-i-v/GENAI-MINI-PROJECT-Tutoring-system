from langchain_chroma import Chroma
from langchain_huggingface import HuggingFaceEmbeddings
from config import VECTOR_DB_DIR, EMBEDDING_MODEL, TOP_K_RESULTS

def get_vectorstore():
    embeddings = HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL)
    vectorstore = Chroma(
        persist_directory=VECTOR_DB_DIR,
        embedding_function=embeddings
    )
    return vectorstore

def get_retriever(k=TOP_K_RESULTS):
    vs = get_vectorstore()
    return vs.as_retriever(search_kwargs={"k": k})