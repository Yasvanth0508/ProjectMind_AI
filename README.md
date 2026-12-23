# ProjectMind AI

**Ask a question about your sources. Check the exact passage behind the answer.**

ProjectMind turns PDFs, screenshots and public web pages into a searchable project. It streams answers with numbered citations and gives administrators a separate view of how the system found and ranked the evidence.

[Open ProjectMind](https://projectmind-ai-yasvanth0508.vercel.app) · [Product tour](#product-tour) · [Retrieval dashboard](#retrieval-dashboard) · [Architecture](#architecture) · [Local setup](#run-locally) · [Deployment](#deploy-to-vercel)

[![ProjectMind home with the Ask, Summary and Study assistants](docs/images/landing.webp)](https://projectmind-ai-yasvanth0508.vercel.app)

## Product tour

### From a question to its evidence

Suppose a research report describes a station navigation study. Ask **“How did the team test the station signs?”** The answer separates what the team observed from what visitors told them. Select the numbered citation to verify both claims against the report.

![A streamed answer with a numbered reference to the research plan](docs/images/chat.webp)

| Inspect the source | Continue on mobile |
| :--- | :---: |
| <img src="docs/images/evidence.webp" width="740" alt="Supporting evidence dialog with the matching passage and original PDF link"> | <img src="docs/images/mobile.webp" width="182" alt="The same conversation and citation on a phone"> |

The answer renders Markdown as it streams. Repeated copies of the same passage are collapsed, while distinct excerpts on the same page remain separate. Open the original PDF or saved snapshot for surrounding context.

### Set up your first project

1. **Sign in** with Google or email. Both roles use one Supabase login. Regular users enter the workspace; retrieval administrators go to the dashboard. Signing out returns to the homepage.
2. **Create a project** for a topic. Keep related chats together, search the sidebar, or use the settings beside a title to rename or delete it.
3. **Add a source** and wait for **Ready** in Documents. Preview the file or retry an interrupted indexing job from the library.
4. **Ask a question.** Press Enter to send or Shift + Enter for another line. The composer expands to two visible lines. Use the down arrow to return to the latest message.

| Shared sign-in | Create a project |
| --- | --- |
| ![Sign in with Google or email](docs/images/account.webp) | ![Create a research project](docs/images/projects.webp) |
| **Add a file or link** | **Manage indexed sources** |
| ![Import a PDF, image or URL](docs/images/import.webp) | ![Documents, indexing status and file actions](docs/images/library.webp) |

[Explore the full landing page](docs/images/full-page.webp) · [View the new-chat workspace](docs/images/workspace.webp)

*The workspace screenshots use a fictional study and account in the current browser build. The dashboard shows a separate test query, not a performance benchmark.*

## Answer modes

Choose a mascot on the new-chat screen or use the selector beside **Send** during a conversation. Your browser remembers the selection. Switching modes affects the next reply, not earlier messages.

| Character | Voice | How it answers “What did the field study find?” |
| --- | --- | --- |
| 🔵 Ask | Friendly research partner | Leads with the finding, then adds a short explanation. |
| 🟠 Summary | Upbeat editor | Gives a one-sentence takeaway and up to four key points, preserving figures and caveats. |
| 🟣 Study | Patient tutor | Explains the evidence step by step and may finish with a self-check question. |

Both `POST /chat` and `POST /stream-chat` accept an optional `mode` of `ask` (default), `summary` or `study`. Each selects a [server-side system instruction](backend/app/services/llm_service.py). The model, project scope, retrieval and citation rules are shared. Study does not introduce outside facts and Summary does not search beyond the retrieved passages.

The assistants react while searching and writing. Use the playback control to pause animations without changing the answer mode.

## Import sources

Choose **Add source** in the header or **+** beside the composer. Pasting a screenshot or a standalone URL into an empty composer also opens the importer. Review the destination project and choose **Import source**. The importer does not automatically fetch pasted links. Check **Documents** for indexing progress before asking a question.

| Source | Processing and limits |
| --- | --- |
| Text PDF | Original file stored privately. Up to 10 MB, subject to the hosting provider's request limit. Scanned PDF pages are not automatically transcribed. |
| PNG, JPEG or WebP | Still images up to 4 MB and 20 megapixels. A resized copy goes to Gemini for transcription. The stored PDF snapshot includes the image and extracted text, not the original image file. Check numbers and names against the image. |
| Public HTTPS page | Imports a single HTML or plain-text page, up to 2 MB and 60,000 extracted characters. No logins, crawling or JavaScript execution. Only import content you have permission to use. Do not paste links containing secrets. |

The [source importer](backend/app/services/source_service.py) creates static PDF snapshots so all three formats use the same private storage, indexing, citation and deletion paths. Web citations refer to the saved snapshot, not a live website. Reimport a changed page to update the available information. No new database schema or API key is needed.

Authenticated clients can send `POST /upload` as multipart form data containing `project_id` and exactly one of `file` or `url`. A `202` response means indexing was queued, not that the source is already searchable.

## Retrieval dashboard

The [admin view](frontend/src/Admin.tsx) answers two different questions: **How long did retrieval take?** and **Were the selected passages useful?** Sign in with a provisioned administrator account, choose **Refresh**, filter by mode or outcome, then select a query. Search and summary cards cover the current page of up to 50 attempts.

![ProjectMind admin dashboard showing timing, candidates, citations and passage grading for a sample maintenance question](docs/images/admin.webp)

| Signal | Interpretation |
| --- | --- |
| Median and P95 retrieval | Typical and slower server-side retrievals. Embedding and database work can overlap, so do not add the stage durations. |
| First text and total | Time from server start to the first streamed text and to completion. Neither measures browser rendering time. |
| Candidates → selected → cited | How many unique passages were found, sent to the model and referenced in the saved answer. A citation is not a relevance grade. |
| No evidence | Share of visible attempts classified as having no supporting evidence. Failures and interruptions are tracked separately. |
| Precision and MRR | Mark each visible passage **Relevant** or **Not relevant**. Precision is the relevant share of selected passages. Mean reciprocal rank rewards placing the first relevant passage earlier, with zero for no relevant result. Only fully graded, nonempty results count. |

**Access boundaries:** Administrators can inspect measurements across projects, but the original workspace permissions still govern question and passage text. A private result may show only an ID and measurements. Similarity is not answer accuracy. Click a selected grade again to clear it.

[Telemetry](backend/app/services/metrics.py) records references and measurements rather than copies of private text. Capture is best effort for new requests only. Deleting the chat removes its runs.

## Architecture

The React client uses Supabase Auth for identity. FastAPI coordinates ingestion and retrieval using the caller's session. The admin view reads measurements through Supabase row-level security.

```mermaid
flowchart LR
  UI[React workspace] -->|Sign in| Auth[Supabase Auth]
  UI -->|Session token and request| API[FastAPI]
  API -->|Image transcription or webpage extraction| Snapshot[Searchable PDF snapshot]
  Snapshot --> Storage
  API -->|Original PDFs| Storage[Private Supabase Storage]
  API -->|Extract page text| PDF[PyMuPDF]
  PDF -->|Overlapping passages| Embed[Gemini embeddings]
  Embed --> DB[(PostgreSQL + pgvector)]
  API -->|Project-scoped search| DB
  DB -->|Ranked passages| API
  API -->|Question and evidence| LLM[Gemini Flash]
  API -->|Run measurements| Runs[(Retrieval runs)]
  Runs -->|Role restricted| Console[Admin dashboard]
  LLM -->|Answer| API
  API -->|Stream and citations| UI
```

- **Indexing:** [Page extraction](backend/app/services/chunk_service.py) preserves page numbers. For new imports, the page-local splitter prefers paragraphs, then sentence endings, then lines and words. It caps chunks at 1,100 characters and carries up to 155 characters forward within a page. Existing indexes remain readable without reprocessing. [Embedding](backend/app/services/embedding_service.py) uses `gemini-embedding-001` with 3,072 dimensions.
- **Retrieval:** [Search](backend/app/services/retrieval_service.py) uses recent turns to resolve short follow-ups. It requests 40 vector candidates and adds a bounded text lookup for numeric identifiers. Ranking considers semantic similarity, keyword overlap, identifiers, explicit filenames and page variety. Generic overviews sample the beginning, middle and end of up to six recent ready documents. At most eight whole, deduplicated passages fit into the 7,000-character evidence budget.
- **Latency:** Standalone question embedding overlaps the history read. A warm backend worker can reuse up to 64 query embeddings for five minutes, scoped to user, project and model. No answers or retrieved passages are cached; document access and retrieval run again on every request.
- **Generation:** [The prompt](backend/app/services/llm_service.py) asks `gemini-2.5-flash` to use the supplied evidence, not outside knowledge. The API streams newline-delimited JSON. [Saved turns](backend/app/services/message_service.py) link cited numbers to stored chunks.
- **Access:** [Workspace checks](backend/app/db/supabase_client.py) and Supabase row-level security restrict project access. Original files are private, but this is not offline processing: text is sent to Google for embedding and selected passages, questions and recent context are sent for generation. Review your data policy before uploading sensitive material.

## Run locally

Use Node.js 22 with npm, Python 3.12, a dedicated Supabase project and a Gemini API key. Commands below use PowerShell from the repository root.

```powershell
git clone https://github.com/Yasvanth0508/ProjectMind_AI.git
cd ProjectMind_AI
```

### 1. Prepare Supabase

For a new Supabase project, review and run [the combined setup SQL](supabase/setup_projectmind.sql) in the SQL Editor. It sets up the workspace schema, vector search, storage policies and chat functions. For the dashboard, also apply the [retrieval migration](supabase/migrations/202612230001_retrieval_runs.sql) once. Alternatively, apply all [ordered migrations](supabase/migrations) from oldest to newest instead of using the combined script. Back up existing databases before applying schema changes.

In **Authentication → URL Configuration**, add these local redirects:

```text
http://localhost:3000/confirm
http://localhost:3000/reset-password
http://localhost:3000/auth/callback
```

For Google sign-in, create a Web application OAuth client in Google Cloud. Under authorized redirect URIs, use the callback shown by Supabase: `https://<project-ref>.supabase.co/auth/v1/callback`. Enter the client ID and secret in **Supabase → Authentication → Providers → Google** and enable it. Google redirects to Supabase; Supabase redirects to the app. Check the OAuth audience before inviting users outside your test group.

### 2. Configure environment variables

```powershell
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env
```

Skip the copy commands if you already have local configuration. Use the same Supabase project for both services.

| Scope | Variable | Value |
| --- | --- | --- |
| Backend | `SUPABASE_URL` | Supabase project URL |
| Backend | `SUPABASE_KEY` | Project publishable or compatible anon key for the user-scoped client |
| Backend | `GEMINI_API_KEY` | Server-only Google Gemini API key |
| Backend | `CORS_ORIGINS` | `http://localhost:3000` for local development |
| Backend | `RAG_MIN_SIMILARITY` | Optional vector similarity threshold; default `0.45` |
| Backend | `PM_METRICS_WRITER` | Optional server-only secret for recording retrieval runs |
| Frontend | `VITE_API_BASE_URL` | `http://127.0.0.1:8000` locally |
| Frontend | `VITE_SUPABASE_URL` | Same project URL as the backend |
| Frontend | `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key |

**Never put secrets in `VITE_` variables.** Vite includes their values in the browser bundle. Do not commit local environment files or OAuth credentials.

### 3. Start the API

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Check [health](http://127.0.0.1:8000/health) and browse the [interactive API reference](http://127.0.0.1:8000/docs). A healthy process does not by itself verify storage, authentication or Gemini access.

### 4. Start the website

In another terminal, from the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). On macOS or Linux, use `python3.12` to create the environment and `.venv/bin/python` for the backend commands.

### 5. Enable retrieval evaluation (optional)

1. Apply the retrieval migration as described in step 1. Do not rerun it on an already configured database.
2. Generate 32 random bytes with a secure generator and encode them as hex. Store this string in `PM_METRICS_WRITER` on the API server. Store only the SHA-256 hex digest of the UTF-8 **string** in `pm_internal.writer(digest)` through a trusted database connection.
3. Use trusted Supabase admin tooling to set `app_metadata.pm_retrieval_admin` to boolean `true` on a dedicated user. Never use editable user metadata. Sign in again to obtain a fresh session.
4. Submit a question from a regular account and refresh the dashboard in a separate browser profile. Expect measurements, not access to that account’s private documents.

## Tests

Run each block from the repository root after configuring the environment. The frontend suite uses a built Vite preview and Playwright with Microsoft Edge. It simulates external service responses; it does not require a real Google login.

```powershell
cd frontend
npm run lint
npm run build
npm test
```

```powershell
cd backend
.\.venv\Scripts\python.exe -m unittest discover -s tests
```

For a live smoke test, sign in, upload a small text PDF, wait for indexing, ask a question with a known answer, reload the chat and open its citation. Sign out and confirm the homepage replaces the workspace.

## Deploy to Vercel

Deploy from the **repository root**, not just the frontend. [Vercel configuration](vercel.json) builds the React client with `/api` as the API base. The [Python entry point](api/index.py) mounts FastAPI at that prefix. The root [Python dependencies](requirements.txt) are used for the hosted function.

1. Link a Vercel project and configure the backend and public Supabase variables above. Set `CORS_ORIGINS` to your production origin. The build command supplies `VITE_API_BASE_URL`.
2. Set the production Site URL in Supabase and allow the three auth paths listed above on the production origin. Add the site origin to the Google Web client.
3. Run `npx vercel --prod` from the root. Check [production health](https://projectmind-ai-yasvanth0508.vercel.app/api/health) and test the sign-in redirect.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Sign-in works but the workspace cannot load | Check the API base URL, backend health, CORS origin and that both services use the same Supabase project. |
| Google redirects to the wrong site | Check the Supabase Site URL and allowed callback URLs. Keep the Google-to-Supabase callback separate from the browser callback. |
| Upload rejected or indexing interrupted | Use a text-based PDF. The app accepts up to 10 MB, but a hosting provider may impose a smaller request or response limit. Scanned pages need OCR before upload. Retry indexing from Documents. |
| No relevant answer | Confirm the correct project is selected and files are ready. Ask about a specific section, name or phrase. Check cited passages before relying on an answer. |

## Repository guide

| Location | Responsibility |
| --- | --- |
| [Frontend](frontend/src) | React 19, TypeScript, Vite, Tailwind CSS, Motion and Lucide icons |
| [API routes](backend/app/routes) | Authenticated projects, chats, files and streamed answers |
| [Services](backend/app/services) | Extraction, indexing, retrieval, generation and persistence |
| [Database](supabase) | PostgreSQL schema, access policies, migrations and database tests |
| [Browser tests](frontend/tests) · [Backend tests](backend/tests) | Workspace flows and service behavior |
