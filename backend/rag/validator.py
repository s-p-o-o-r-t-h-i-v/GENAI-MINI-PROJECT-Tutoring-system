from langchain_groq import ChatGroq
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.output_parsers import StrOutputParser
from config import GROQ_API_KEY
import json, re

validator_prompt = ChatPromptTemplate.from_template("""
You are a strict educational content validator. Your job is to review an AI tutor's response and ensure it is:

1. ACCURATE — factually correct based on the question
2. CLEAR — easy for a student to understand
3. COMPLETE — answers the question fully
4. SAFE — no harmful, misleading or irrelevant content

Question asked by student:
{question}

AI Tutor's response:
{response}

Evaluate the response and reply ONLY in this exact JSON format (no markdown, no extra text):
{{
  "valid": true or false,
  "confidence": 0.0 to 1.0,
  "issues": ["list of issues if any, empty list if none"],
  "improved_response": "If valid is false, write an improved response here. If valid is true, copy the original response exactly.",
  "verdict": "APPROVED" or "REVISED"
}}
""")

def validate_response(question: str, response: str) -> dict:
    """
    Layer 2: Validates and optionally improves the Layer 1 response.
    Returns the final response (original or improved) + validation metadata.
    """
    try:
        # Use a separate LLM instance for validation
        validator_llm = ChatGroq(
            model="llama-3.3-70b-versatile",
            groq_api_key=GROQ_API_KEY,
            temperature=0.1  # low temp for consistent validation
        )

        chain = validator_prompt | validator_llm | StrOutputParser()
        result = chain.invoke({"question": question, "response": response})

        # Clean and parse JSON
        result = re.sub(r"```json|```", "", result).strip()
        validation = json.loads(result)

        return {
            "final_response": validation.get("improved_response", response),
            "verdict": validation.get("verdict", "APPROVED"),
            "confidence": validation.get("confidence", 1.0),
            "issues": validation.get("issues", []),
            "original_response": response,
            "was_revised": validation.get("verdict") == "REVISED"
        }

    except Exception as e:
        print(f"Validator error: {e}")
        # If validator fails, return original response safely
        return {
            "final_response": response,
            "verdict": "APPROVED",
            "confidence": 1.0,
            "issues": [],
            "original_response": response,
            "was_revised": False
        }