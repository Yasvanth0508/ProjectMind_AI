import math
import time

from google import genai
from google.genai import types

from app.config import settings

MODEL = "gemini-embedding-001"
DIMENSIONS = 3072
client = genai.Client(api_key=settings.gemini_api_key, http_options=types.HttpOptions(timeout=30000))


def embed_batch(texts):
    for attempt in range(3):
        try:
            response = client.models.embed_content(
                model=MODEL, contents=texts,
                config=types.EmbedContentConfig(output_dimensionality=DIMENSIONS),
            )
            vectors = [item.values for item in response.embeddings]
            if len(vectors) != len(texts) or any(
                len(v) != DIMENSIONS or not all(map(math.isfinite, v)) or not any(v)
                for v in vectors
            ):
                raise ValueError("Invalid embedding batch")
            return vectors
        except Exception as exc:
            if attempt == 2 or getattr(exc, "code", None) in (400, 401, 403, 404):
                raise RuntimeError("Embedding provider failed. Retry indexing.") from exc
            time.sleep(2 ** attempt)


def generate_embedding(text):
    try:
        return embed_batch([text])[0]
    except RuntimeError:
        return None
