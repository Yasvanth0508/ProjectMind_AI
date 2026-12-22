from app.services.pdf_service import extract_text_from_pdf
from app.services.gemini_vision_service import extract_text_using_gemini


MIN_TEXT_LENGTH = 50


def extract_document_text(pdf_path: str):

    text = extract_text_from_pdf(pdf_path)

    if text is None:
        text = ""

    text = text.strip()

    # Digital PDF
    if len(text) > MIN_TEXT_LENGTH:
        return text

    print("Scanned PDF detected. Using Gemini Vision...")

    return extract_text_using_gemini(pdf_path)