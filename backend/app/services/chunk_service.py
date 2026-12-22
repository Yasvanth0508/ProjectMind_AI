import fitz
from langchain_text_splitters import RecursiveCharacterTextSplitter

splitter = RecursiveCharacterTextSplitter(chunk_size=900, chunk_overlap=120)


def page_chunks(content):
    chunks = []
    with fitz.open(stream=content, filetype="pdf") as pdf:
        for page in pdf:
            text = page.get_text("text", sort=True).replace("\x00", "").strip()
            if not text and page.get_images():
                raise ValueError("Image-only page detected. Upload a searchable text PDF.")
            for part in splitter.split_text(text):
                chunks.append({"page": page.number + 1, "content": part})
    if not chunks:
        raise ValueError("No readable text. Upload a searchable text PDF.")
    return chunks
