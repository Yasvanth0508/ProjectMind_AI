from collections import OrderedDict
from hashlib import sha256
from threading import Lock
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


# Bounded warm-worker cache. No questions, answers or document content are retained.
_query_cache = OrderedDict()
_cache_lock = Lock()


def query_embedding(owner, project_id, text, metrics=None):
    key = (owner, project_id, MODEL, sha256(text.encode()).digest())
    with _cache_lock:
        entry = _query_cache.get(key)
        if entry and entry[0] > time.monotonic():
            if metrics is not None:
                metrics["cache_hit"] = True
            _query_cache.move_to_end(key)
            return entry[1]
    if metrics is not None:
        metrics["cache_hit"] = False
    vector = generate_embedding(text)
    if vector:
        with _cache_lock:
            _query_cache[key] = (time.monotonic() + 300, vector)
            if len(_query_cache) > 64:
                _query_cache.popitem(last=False)
    return vector
