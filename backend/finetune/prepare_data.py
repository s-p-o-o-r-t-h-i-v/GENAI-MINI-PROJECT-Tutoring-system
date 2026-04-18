"""
Prepares fine-tuning data in OpenAI JSONL format from subject materials.
Usage: python finetune/prepare_data.py
"""
import json, os
from config import SUBJECT_MATERIALS_DIR

SYSTEM_PROMPT = "You are an expert AI tutor. Answer clearly and pedagogically."

def create_sample_finetune_data():
    """Creates a sample JSONL file for fine-tuning."""
    samples = [
        {"question": "What is Newton's second law?", "answer": "F = ma. Force equals mass times acceleration."},
        {"question": "Explain photosynthesis.", "answer": "Plants convert sunlight, water, and CO₂ into glucose and oxygen."},
    ]
    output_path = os.path.join(os.path.dirname(__file__), "finetune_data.jsonl")
    with open(output_path, "w") as f:
        for s in samples:
            record = {
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT},
                    {"role": "user", "content": s["question"]},
                    {"role": "assistant", "content": s["answer"]}
                ]
            }
            f.write(json.dumps(record) + "\n")
    print(f"Saved {len(samples)} samples to {output_path}")

if __name__ == "__main__":
    create_sample_finetune_data()