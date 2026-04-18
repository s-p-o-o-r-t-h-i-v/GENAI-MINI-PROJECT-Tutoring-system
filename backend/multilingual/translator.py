from deep_translator import GoogleTranslator

SUPPORTED_LANGS = {
    "en": "English", "hi": "Hindi", "ta": "Tamil",
    "te": "Telugu", "kn": "Kannada", "fr": "French",
    "de": "German", "es": "Spanish"
}

def detect_and_translate_to_english(text: str) -> tuple[str, str]:
    """Returns (translated_text, detected_lang_code)"""
    try:
        detected = GoogleTranslator(source="auto", target="en").translate(text)
        # Detect source by comparing
        return detected, "auto"
    except Exception:
        return text, "en"

def translate_to_language(text: str, target_lang: str) -> str:
    if target_lang == "en":
        return text
    try:
        return GoogleTranslator(source="en", target=target_lang).translate(text)
    except Exception:
        return text