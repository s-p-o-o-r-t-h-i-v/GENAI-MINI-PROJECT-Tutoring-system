from transformers import AutoTokenizer, AutoModelForSeq2SeqLM
from rag.retriever import retrieve_notes

model_name = "google/flan-t5-base"

tokenizer = AutoTokenizer.from_pretrained(model_name)
model = AutoModelForSeq2SeqLM.from_pretrained(model_name)

def answer_question(subject, question):
    context = retrieve_notes(subject, question, top_k=3)

    if not context.strip():
        return "Answer not found in uploaded notes."

    prompt = f"""
You are a subject tutor.

IMPORTANT RULES:
1. Answer ONLY using the given notes.
2. If answer is not in notes, say "Not found in uploaded notes".
3. Explain in detail using simple student-friendly language.
4. Give examples if present in notes.

NOTES:
{context}

QUESTION:
{question}

DETAILED ANSWER:
"""

    inputs = tokenizer(prompt, return_tensors="pt", truncation=True, max_length=512)
    outputs = model.generate(
        **inputs,
        max_new_tokens=200,
        temperature=0.3
    )

    return tokenizer.decode(outputs[0], skip_special_tokens=True)