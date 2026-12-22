# ProjectMind AI | Working prototype backlog

Scope: private, single-owner workspaces, text PDFs up to 10 MB, persistent conversations and streamed Gemini answers with page citations. Keep React, FastAPI and Supabase. This is a plan, not a record of implemented features. Work in order; check each module only after recording its acceptance test result. Use staging with non-sensitive fixtures, never real customer documents.

## Milestone A — A private workspace

- [x] **01. One API and honest failure states.** Use one trusted deployment-configured FastAPI URL for every request including streams; remove editable local API overrides before sending bearer tokens. Retire Express mock endpoints and frontend simulated replies, uploads and projects. Keep an empty workspace distinct from a disconnected backend. Add regression tests for the existing upload 500 and incorrect chunk count.
  - Pass: with FastAPI stopped, no new project, file or answer appears as saved. With a healthy empty database the user sees Create project, not Offline.
  - Local checks passed: TypeScript + Vite production build, four FastAPI upload tests, and an Edge workspace test with intercepted requests for offline/retry, empty workspace, save failure, upload failure and chat recovery. No live provider or hosted backend verification.
- [ ] **02. Supabase Auth.** Use the Supabase browser SDK with a publishable key. Add email/password signup, confirmation, login, password recovery, session restoration, refresh and logout. Configure approved callback URLs. Protect React routes. Send access tokens to FastAPI; verify via Supabase Auth, derive identity from the verified user and require it on every data route. Keep health public and secrets server-only. Clear old workspace caches on account changes.
  - Pass: registration through logout and password reset work. Refresh retains the correct session. Missing or invalid tokens return 401; switching accounts never shows the old workspace.
  - Module 02 code implemented. Eight backend tests, production build and intercepted browser flow passed. Live redirect allowlist, email delivery and real-session tests remain outstanding.
- [ ] **03. Ownership and migrations.** Inventory existing Supabase tables, policies, vector dimensions and match_documents before changes. Back up first. Add versioned migrations for projects owned by auth.users, chats, messages, document records, chunks and citation links. Existing documents rows represent chunks: preserve them and quarantine unowned legacy data until ownership is confirmed. Use request-scoped user credentials and Row Level Security for tables, private storage and invoker-rights retrieval. Never share mutable auth state across requests. Validate chat/project membership before reading history or writing messages.
  - Pass: migrations work on fresh and populated staging databases. Two accounts cannot read, edit, retrieve or download each other's data; a mismatched project and chat is rejected. Test through API and Supabase policies.
  - Module 03: request-scoped PostgREST and pm_ migration implemented locally. Before deployment: inspect staging schema and storage policies, back up, check 3072-dimensional vectors, apply transactional migration, then deploy matching API. Legacy tables become admin-only, not assigned to users. Verify real two-account access and storage with Supabase before marking complete. Local SQL tests: install dependencies in supabase/tests with npm ci and run node test.mjs.
- [ ] **04. Workspace persistence.** Implement create/list/edit/delete for projects and chats, including descriptions and rename. Confirm deletions. Fetch history on selection and reconcile after mutations. Keep local storage for preferences only. Handle failed initial chat creation without duplicating a project.
  - Pass: create two projects and several chats. Refresh, sign in from another browser, then rename and delete. Both browsers show the same persisted state after refresh.

  - Module 04 implemented locally. Build, nine backend tests and intercepted browser workflow passed, including edit, refresh, cancel and delete. Real two-browser persistence remains pending staging migration.

## Milestone B — A document you can trust

- [ ] **05. Private PDF library.** Validate size, actual PDF readability and usable text. Return clear 413/415/422 errors. Store originals privately with stable document IDs, filenames, hashes and status. Add list, preview, download, delete and retry. Prevent duplicate ingestion per project. Exclude deleted documents immediately and clean up objects, chunks and pending jobs.
  - Pass: invalid, oversized, corrupt and unsupported scanned PDFs produce actionable errors, not 500. A valid PDF reopens after refresh; deletion removes access.
  - M05 implemented locally. Apply the document library migration after the workspace migration. Fresh/legacy SQL, production build, browser fixtures and nine backend tests passed. Verify original PDF transfer and removal with live private storage in staging.
- [ ] **06. Reliable indexing.** Preserve page boundaries and chunk order. Use a persisted job with bounded retries and visible progress. Verify embedding dimensions before insertion. Track expected, stored and failed counts. Publish only complete indexes; retries must not duplicate chunks. Recover interrupted jobs.
  - Pass: force one of two embeddings to fail. Show one stored out of two, not Ready. Retry to exactly two unique chunks. Restart during indexing and verify recovery.
  - M06 implemented locally for searchable PDFs. Saved batches resume from Documents after retry; allow three minutes after a worker crash. Production build, browser fixtures, 11 backend tests and fresh/legacy SQL passed. Verify real provider batches and restart recovery on staging after migration 003.
- [ ] **07. Grounded retrieval.** Scope match_documents to the authenticated owner's selected project and ready documents. Return page, document ID, chunk ID and relevance. Tune relevance against known answers and unrelated questions. Distinguish provider failure from no evidence. Treat document content as evidence, not instructions.
  - Pass: use two projects with conflicting facts. Each returns only its own evidence. Unrelated questions yield an explicit no-evidence response. Failed embeddings produce a retryable error.
  - M07 implemented locally. Sixteen backend tests and fresh/legacy isolation checks passed. RAG_MIN_SIMILARITY defaults to 0.65; calibrate against live embeddings and representative PDFs before release.
- [ ] **08. Streaming, memory and citations.** Use one streaming contract with structured text, source, completion and error events. Handle split network frames. Include the current question once, bound prior turns, store message status and validated source links. Never mark interrupted responses complete. Support stop and retry without duplicate messages. Open citations at the correct PDF page.
  - Pass: ask a known question and a follow-up, open the cited page, refresh and verify history. Disconnect mid-answer, retry and verify a single completed reply. Deleted sources must no longer open.

  - M08 implemented locally. Production build, browser fixtures, 16 backend tests, and fresh/legacy SQL checks passed. Verify real Gemini streaming, disconnects, and PDF page navigation against staging after migration 004.

## Milestone C — A repeatable demo

- [ ] **09. Finish the interface.** Connect every visible action or hide unsupported controls. Show loading, empty, processing, offline and retry states. Prevent stale responses during project switches. Check keyboard navigation, narrow screens, long conversations and upload feedback.
  - Pass: a new user can sign in, upload, ask, verify and delete without developer assistance. Switching projects during streaming never moves an answer to the wrong chat.
  - M09 implemented locally. Production build and intercepted Edge tests passed for chat-title search, keyboard selection, mobile drawer dismissal, narrow toolbar layout and project switching during a delayed reply. Live end-to-end checks remain for staging.
- [ ] **10. Release checks.** Run TypeScript and production builds, backend regression tests, database policy tests and browser workflows in CI. Use deterministic provider fixtures in CI and a separate staging smoke test with live Gemini and Supabase. Restrict CORS, add request limits, timeouts and redacted logs. Document setup, migrations, auth redirects, worker startup, deployment and rollback. Align API docs with FastAPI.
  - Pass: a fresh checkout can reproduce the demo below on staging. Record build revision, environment, pass/fail and remaining issues. Do not release with failed isolation, false success or data loss.

## Final demo script

1. Alice signs up, verifies her email, creates a project and uploads a two-page PDF with a unique fact on page two.
2. After Ready, Alice asks about that fact, opens the page-two citation and asks a follow-up. A second browser restores the same document and conversation.
3. Bob signs in and sees no Alice data. Verify isolation for files, retrieval and messages. Alice's second project also cannot retrieve the first project's fact.
4. Demonstrate a failed upload and interrupted generation, then recover without duplicate records. Delete the PDF and ask in a new chat; the old fact must not be retrieved.
5. Sign out, reload and confirm the private workspace is gone.

Defer until after this demo: Google OAuth, scanned-document OCR, standalone image uploads, general chat, team sharing, advanced reranking and analytics.
