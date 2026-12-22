"""Serve the same application as local uvicorn under the hosted /api prefix."""
import sys
from pathlib import Path

from fastapi import FastAPI

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))
from app.main import app as backend

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.mount('/api', backend)
