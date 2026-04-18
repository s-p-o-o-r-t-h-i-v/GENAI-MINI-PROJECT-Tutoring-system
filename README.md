# 🎓 GENAI MINI PROJECT – AI Tutoring System

An intelligent **AI-powered tutoring system** built using **Generative AI, RAG (Retrieval-Augmented Generation), FastAPI, and Streamlit**.

This project helps students **upload study materials, ask doubts, receive contextual answers, and take quizzes** based on uploaded notes.

---

##  Features

- 📚 Upload subject notes / study materials
- 🤖 AI-powered doubt clarification
- 🔍 RAG-based semantic search
- 🧠 Vector database for document retrieval
- 🌐 FastAPI backend
- 🎨 Streamlit interactive frontend
- 📝 Quiz generation from uploaded content
- 🌍 Multilingual translation support
- 📈 Difficulty-level based response system
- 💬 Chat history support

---

## 🏗️ System Architecture

```text
Frontend (Streamlit)
        ↓
Backend API (FastAPI)
        ↓
RAG Pipeline
        ↓
Vector Database
        ↓
LLM Response Generation

Installation
1 Clone repository
git clone https://github.com/s-p-o-o-r-t-h-i-v/GENAI-MINI-PROJECT-Tutoring-system.git
cd GENAI-MINI-PROJECT-Tutoring-system

2 Create virtual environment
python -m venv venv

3 Install dependencies
pip install -r requirements.txt

Environment Variables

Create .env file inside backend folder:
GROQ_API_KEY=your_api_key_here

Run Backend
cd backend
uvicorn main:app --reload

Backend runs at:
http://127.0.0.1:8000

Run Frontend
Open another terminal:
cd frontend
streamlit run app.py

How It Works
1. User uploads notes
2. Notes converted into embeddings
3. Stored in vector database
4. User asks question
5. Relevant chunks retrieved using RAG
6. LLM generates accurate contextual answer
7. Quiz questions generated from notes
