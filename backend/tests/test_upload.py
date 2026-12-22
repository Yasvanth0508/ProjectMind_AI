from app.services import storage_service, embedding_service
from app.services.chunk_service import page_chunks
import fitz
import unittest
from unittest.mock import Mock, patch
from app.db.supabase_client import workspace

from fastapi.testclient import TestClient
from app.main import app
from app.auth import current_user
from app.routes import upload_routes as route


class UploadTests(unittest.TestCase):
    client = TestClient(app)

    def setUp(self):
        app.dependency_overrides[workspace] = lambda: Mock()
        self.addCleanup(app.dependency_overrides.pop, workspace)
        app.dependency_overrides[current_user] = lambda: object()
        self.addCleanup(app.dependency_overrides.pop, current_user)

    def upload(self, mime="application/pdf", content=None):
        if content is None:
            with fitz.open() as pdf:
                pdf.new_page()
                content = pdf.tobytes()
        return self.client.post(
            "/upload", data={"project_id": "00000000-0000-4000-8000-000000000001"},
            files={"file": ("test.pdf", content, mime)},
        )

    def test_wrong_type(self):
        self.assertEqual(self.upload("text/plain").status_code, 415)

    def test_corrupt_pdf(self):
        self.assertEqual(self.upload(content=b"test").status_code, 422)

    @patch.object(route, "reserve_document", return_value={"id": "doc", "project_id": "project"})
    @patch.object(route, "run_index")
    def test_background_upload(self, worker, reserve):
        result = self.upload()
        self.assertEqual(result.status_code, 202)
        self.assertEqual(result.json()["status"], "pending")
        worker.assert_called_once()

    def test_page_boundaries(self):
        with fitz.open() as pdf:
            for text in ["first", "second"]:
                pdf.new_page().insert_text((50, 50), text)
            chunks = page_chunks(pdf.tobytes())
        self.assertEqual(chunks, [{"page": 1, "content": "first"}, {"page": 2, "content": "second"}])

    @patch.object(embedding_service.time, "sleep")
    @patch.object(embedding_service, "client")
    def test_retry_bad_dimension(self, client, sleep):
        bad = Mock(values=[1])
        good = Mock(values=[1.0] * 3072)
        client.models.embed_content.side_effect = [Mock(embeddings=[bad]), Mock(embeddings=[good])]
        self.assertEqual(len(embedding_service.embed_batch(["text"])[0]), 3072)
        sleep.assert_called_once()

    @patch.object(storage_service, "page_chunks", return_value=[{"content": str(i), "page": i+1} for i in range(9)])
    @patch.object(storage_service, "embed_batch")
    def test_resume(self, embed, extract):
        ws = Mock()
        doc = {"id": "doc", "stored_chunks": 0, "index_manifest": None}
        ws.db.rpc.return_value.execute.side_effect = [Mock(data=n) for n in (0, 8, 8, 9)]
        embed.side_effect = [[[1]] * 8, RuntimeError("interrupted"), [[1]]]
        with self.assertRaises(RuntimeError):
            storage_service.process_batches(ws, doc, "first", b"")
        doc.update(stored_chunks=8, index_manifest=ws.db.rpc.call_args.args[1]["p_manifest"])
        storage_service.process_batches(ws, doc, "second", b"")
        self.assertEqual(embed.call_args.args[0], ["8"])
        self.assertEqual(ws.db.rpc.call_args.args[1]["p_start"], 8)
