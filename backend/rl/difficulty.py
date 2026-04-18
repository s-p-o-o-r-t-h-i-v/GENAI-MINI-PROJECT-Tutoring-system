student_scores: dict[str, list[int]] = {}
student_mcq_history: dict[str, list[dict]] = {}
student_asked_questions: dict[str, set] = {}  # tracks asked question texts per student

DIFFICULTY_LEVELS = ["easy", "medium", "hard"]

def record_score(student_id: str, correct: bool):
    if student_id not in student_scores:
        student_scores[student_id] = []
    student_scores[student_id].append(1 if correct else 0)
    student_scores[student_id] = student_scores[student_id][-10:]

def record_mcq_score(student_id: str, correct: bool, question: str, difficulty: str):
    if student_id not in student_mcq_history:
        student_mcq_history[student_id] = []
    student_mcq_history[student_id].append({
        "correct": correct,
        "question": question,
        "difficulty": difficulty
    })
    record_score(student_id, correct)

def record_asked_question(student_id: str, question: str):
    if student_id not in student_asked_questions:
        student_asked_questions[student_id] = set()
    student_asked_questions[student_id].add(question.strip().lower())

def was_question_asked(student_id: str, question: str) -> bool:
    asked = student_asked_questions.get(student_id, set())
    return question.strip().lower() in asked

def get_asked_questions(student_id: str) -> list:
    return list(student_asked_questions.get(student_id, set()))

def get_score_summary(student_id: str) -> dict:
    scores = student_scores.get(student_id, [])
    if not scores:
        return {"total": 0, "correct": 0, "percentage": 0}
    correct = sum(scores)
    return {
        "total": len(scores),
        "correct": correct,
        "percentage": round((correct / len(scores)) * 100)
    }

def get_difficulty(student_id: str) -> str:
    scores = student_scores.get(student_id, [])

    if not scores:
        return "medium"

    avg = sum(scores) / len(scores)
    total = len(scores)

    if total < 3:
        return "medium"
    elif total < 5:
        if avg >= 0.8:
            return "medium"
        elif avg < 0.4:
            return "easy"
        else:
            return "medium"
    else:
        if avg >= 0.8:
            return "hard"
        elif avg >= 0.5:
            return "medium"
        else:
            return "easy"

def get_difficulty_prompt(student_id: str) -> str:
    level = get_difficulty(student_id)
    prompts = {
        "easy":   "Explain simply with basic examples. Assume no prior knowledge.",
        "medium": "Give a clear explanation with one example.",
        "hard":   "Give a concise technical explanation. Include edge cases."
    }
    return prompts[level]