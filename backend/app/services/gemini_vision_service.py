from google import genai
from app.config import settings

client = genai.Client(
    api_key=settings.gemini_api_key
)


def extract_text_using_gemini(pdf_path):

    uploaded_file = client.files.upload(file=pdf_path)

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=[
            uploaded_file,
            """
            Extract every piece of text from this PDF.

            Preserve:

            - headings
            - tables
            - bullet points
            - paragraphs

            Return only extracted text.

            Do not summarize.
            """
        ]
    )

    return response.text