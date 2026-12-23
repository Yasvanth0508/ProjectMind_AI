import re
import fitz

MAX_CHARS = 1100
MIN_BREAK = 630
OVERLAP = 155
BOUNDARIES = [re.compile(pattern) for pattern in (
    r"\n\s*\n", r"(?<=[.!?。！？])\s+", r"\n", r"\s+",
)]


def split_page(text):
    """Prefer paragraphs and sentences. Retain the last short sentence or line for context."""
    text = re.sub(r"(?<=[a-z])-\n(?=[a-z])", "", text.replace("\r\n", "\n"))
    start = 0
    while start < len(text):
        end = min(start + MAX_CHARS, len(text))
        if end == len(text):
            if text[start:].strip():
                yield text[start:].strip()
            return
        for pattern in BOUNDARIES:
            breaks = list(pattern.finditer(text, start + MIN_BREAK, end))
            if breaks:
                end = breaks[-1].end()
                break
        chunk = text[start:end].strip()
        if chunk:
            yield chunk
        start = end
        if chunk and text[end - 2:end] != "\n\n":
            # Never overlap across pages or start in the middle of a word.
            for pattern in BOUNDARIES[1:]:
                boundary = pattern.search(text, end - OVERLAP, end - 25)
                if boundary:
                    start = boundary.end()
                    break


def page_chunks(content):
    chunks = []
    with fitz.open(stream=content, filetype="pdf") as pdf:
        for page in pdf:
            text = page.get_text("text", sort=True).replace("\x00", "").strip()
            if not text and page.get_images():
                raise ValueError("Image-only page detected. Upload a searchable text PDF.")
            for part in split_page(text):
                chunks.append({"page": page.number + 1, "content": part})
    if not chunks:
        raise ValueError("No readable text. Upload a searchable text PDF.")
    return chunks
