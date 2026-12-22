import unittest
from types import SimpleNamespace
from unittest.mock import patch

from fastapi.testclient import TestClient
from supabase_auth.errors import AuthApiError
from app.main import app


class AuthTests(unittest.TestCase):
    client = TestClient(app)
    headers = {"Authorization": "Bearer test-token"}

    def test_private_routes(self):
        self.assertEqual(self.client.get("/health").status_code, 200)
        for path, methods in app.openapi()["paths"].items():
            if path in ("/", "/health"):
                continue
            for method in methods:
                with self.subTest(path=path, method=method):
                    url = path.replace("{project_id}", "p").replace("{chat_id}", "c")
                    self.assertEqual(self.client.request(method, url).status_code, 401)

    @patch("app.auth.supabase")
    def test_verified_identity(self, provider):
        user = SimpleNamespace(id="alice", email="alice@example.com")
        provider.auth.get_user.return_value = SimpleNamespace(user=user)
        response = self.client.get("/me", headers=self.headers)
        self.assertEqual(response.json(), vars(user))
        provider.auth.get_user.assert_called_once_with("test-token")

    @patch("app.auth.supabase")
    def test_rejected_session(self, provider):
        provider.auth.get_user.side_effect = AuthApiError("Expired", 401, "bad_jwt")
        self.assertEqual(self.client.get("/projects", headers=self.headers).status_code, 401)

    @patch("app.auth.supabase")
    def test_provider_down(self, provider):
        provider.auth.get_user.side_effect = TimeoutError()
        self.assertEqual(self.client.get("/me", headers=self.headers).status_code, 503)

    @patch("app.db.supabase_client.SyncPostgrestClient")
    @patch("app.auth.supabase")
    def test_chat_project_guard(self, provider, client):
        provider.auth.get_user.return_value = SimpleNamespace(user=SimpleNamespace(id="alice"))
        db = client.return_value.__enter__.return_value
        query = db.table.return_value.select.return_value
        query.eq.return_value = query
        query.execute.return_value.data = []
        body = {
            "project_id": "00000000-0000-4000-8000-000000000001",
            "chat_id": "00000000-0000-4000-8000-000000000002",
            "question": "test",
        }
        for path in ["/chat", "/stream-chat"]:
            response = self.client.post(path, json=body, headers=self.headers)
            self.assertEqual(response.status_code, 404)
            self.assertEqual(client.call_args.kwargs["headers"]["Authorization"], "Bearer test-token")
            query.eq.assert_any_call("project_id", body["project_id"])
            db.rpc.assert_not_called()
            db.table.return_value.insert.assert_not_called()

    @patch("app.routes.project_routes.get_all_projects")
    @patch("app.auth.supabase")
    def test_missing_schema(self, provider, projects):
        from postgrest.exceptions import APIError
        provider.auth.get_user.return_value = SimpleNamespace(user=SimpleNamespace(id="alice"))
        projects.side_effect = APIError({"code": "PGRST205", "message": "Missing table"})
        response = self.client.get("/projects", headers={**self.headers, "Origin": "http://localhost:3000"})
        self.assertEqual(response.status_code, 503)
        self.assertIn("Supabase workspace setup", response.json()["detail"])
        self.assertIn("access-control-allow-origin", response.headers)
