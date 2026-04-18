from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from langchain_chroma import Chroma
from langchain_huggingface import HuggingFaceEmbeddings
from config import LLM_MODEL, GROQ_API_KEY, VECTOR_DB_DIR, EMBEDDING_MODEL
from rl.difficulty import record_asked_question, get_asked_questions
import json
import re
import os

mcq_prompt = ChatPromptTemplate.from_template("""
You are a quiz generator. Generate exactly 1 multiple choice question STRICTLY about the topic: "{topic}".

IMPORTANT RULES:
- The question MUST be directly and specifically about "{topic}" only.
- Do NOT generate questions about unrelated concepts even if they appear in the context.
- Use the context only to get accurate facts about "{topic}".
- If the context does not have enough info about "{topic}", use your own knowledge about "{topic}".
- You MUST NOT repeat any of the previously asked questions listed below.

Previously asked questions (DO NOT repeat these):
{asked_questions}

Difficulty level: {difficulty}
- easy: basic definition or recall question about {topic}
- medium: application or understanding of {topic}
- hard: analysis, edge cases, or comparisons related to {topic}

Context (use only the parts relevant to "{topic}"):
{context}

Generate a BRAND NEW question that has NOT been asked before, in this EXACT JSON format (no extra text, no markdown):
{{
  "question": "Your new question here about {topic}?",
  "options": {{
    "A": "First option",
    "B": "Second option",
    "C": "Third option",
    "D": "Fourth option"
  }},
  "answer": "A",
  "explanation": "Brief explanation of why this is correct"
}}
""")

def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs)

def generate_mcq(topic: str, difficulty: str = "medium", subject: str = "cloud_computing", student_id: str = "default") -> dict:
    try:
        llm = ChatGroq(
            model=LLM_MODEL,
            groq_api_key=GROQ_API_KEY,
            temperature=0.8  # slightly higher temp for more variety
        )

        # Use subject-specific vector DB
        subject_db = os.path.join(VECTOR_DB_DIR, subject)
        vectorstore = Chroma(
            persist_directory=subject_db,
            embedding_function=HuggingFaceEmbeddings(model_name=EMBEDDING_MODEL)
        )
        retriever = vectorstore.as_retriever(search_kwargs={"k": 3})
        docs = retriever.invoke(topic)
        context = format_docs(docs)

        # Get previously asked questions for this student
        asked = get_asked_questions(student_id)
        if asked:
            asked_questions_str = "\n".join(f"- {q}" for q in asked)
        else:
            asked_questions_str = "None yet."

        chain = mcq_prompt | llm | StrOutputParser()
        result = chain.invoke({
            "context": context,
            "topic": topic,
            "difficulty": difficulty,
            "asked_questions": asked_questions_str
        })

        # Clean and parse JSON
        result = result.strip()
        result = re.sub(r"```json|```", "", result).strip()

        mcq = json.loads(result)
        mcq["difficulty"] = difficulty
        mcq["topic"] = topic

        # Record this question as asked
        record_asked_question(student_id, mcq["question"])

        return mcq

    except Exception as e:
        return {
            "question": f"What is the main concept of {topic}?",
            "options": {
                "A": "Option A - retry to get real question",
                "B": "Option B",
                "C": "Option C",
                "D": "Option D"
            },
            "answer": "A",
            "explanation": f"Error generating MCQ: {str(e)}",
            "difficulty": difficulty,
            "topic": topic
        }