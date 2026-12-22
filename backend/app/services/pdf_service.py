import fitz


def extract_text_from_pdf(pdf_path):

    extracted_text = ""

    pdf_document = fitz.open(pdf_path)

    try:

        for page in pdf_document:
            extracted_text += page.get_text()

        return extracted_text

    finally:
        pdf_document.close()