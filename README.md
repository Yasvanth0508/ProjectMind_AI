# ProjectMind AI

**Ask questions across your PDFs, images and saved web pages, then check the passage behind each answer.** ProjectMind keeps documents and conversations together in private projects. A citation opens the relevant text first, so you can check a claim without searching through a whole PDF.

[Open ProjectMind](https://projectmind-ai-yasvanth0508.vercel.app) · [Visual tour](#visual-tour) · [Run locally](#run-locally) · [Deployment](#deploy-to-vercel) · [Troubleshooting](#troubleshooting)

[![ProjectMind homepage with the blue, gold and purple assistants](docs/images/landing.webp)](https://projectmind-ai-yasvanth0508.vercel.app)

## Try it with one document

1. Sign in with email or Google. Create a project for one topic, such as a field study.
2. Upload a searchable PDF. Open **Documents** and wait for **Ready** before asking a question.
3. Ask something you can verify, such as *How many visitors took part, and what were they asked to do?*
4. Select a numbered source below the answer. Compare the passage with the claim, or choose **Open original PDF** for more context.
5. Ask a follow-up in the same chat. Use **Shift + Enter** for a new line and **Enter** to send.

![Workspace with project folders, recent PDFs, chat composer and mode controls](docs/images/workspace.webp)

## Import sources

Choose **Add source** in the header or **+** beside the composer. Pasting a screenshot or a standalone URL into an empty composer also opens the importer. Review the destination project and choose **Import source**. The importer does not automatically fetch pasted links. Check **Documents** for indexing progress before asking a question.

| Source | Processing and limits |
| --- | --- |
| Text PDF | Original file stored privately. Up to 10 MB, subject to the hosting provider's request limit. Scanned PDF pages are not automatically transcribed. |
| PNG, JPEG or WebP | Still images up to 4 MB and 20 megapixels. A resized copy goes to Gemini for transcription. The stored PDF snapshot includes the image and extracted text, not the original image file. Check numbers and names against the image. |
| Public HTTPS page | Imports a single HTML or plain-text page, up to 2 MB and 60,000 extracted characters. No logins, crawling or JavaScript execution. Only import content you have permission to use. Do not paste links containing secrets. |

The [source importer](backend/app/services/source_service.py) creates static PDF snapshots so all three formats use the same private storage, indexing, citation and deletion paths. Web citations refer to the saved snapshot, not a live website. Reimport a changed page to update the available information. No new database schema or API key is needed.

Authenticated clients can send `POST /upload` as multipart form data containing `project_id` and exactly one of `file` or `url`. A `202` response means indexing was queued, not that the source is already searchable.

## Answer modes

Choose a mascot on the new-chat screen or use the selector beside **Send** during a conversation. Your browser remembers the selection. Switching modes affects the next reply, not earlier messages.

| Character | Voice | How it answers “What did the field study find?” |
| --- | --- | --- |
| 🔵 Ask | Friendly research partner | Leads with the finding, then adds a short explanation. |
| 🟠 Summary | Upbeat editor | Gives a one-sentence takeaway and up to four key points, preserving figures and caveats. |
| 🟣 Study | Patient tutor | Explains the evidence step by step and may finish with a self-check question. |

Both `POST /chat` and `POST /stream-chat` accept an optional `mode` of `ask` (default), `summary` or `study`. Each selects a [server-side system instruction](backend/app/services/llm_service.py). The model, project scope, retrieval and citation rules are shared. Study does not introduce outside facts and Summary does not search beyond the retrieved passages.

## Visual tour

These are browser captures of the deployed interface. Private screens use fictional account details, documents and example responses rather than customer data. Open an image for a closer look.

[View the complete homepage, including privacy, FAQ and footer →](docs/images/full-page.webp)

### Account access

Sign in or create an account with Google or email. For an email account, request a reset link and open it in the same browser to set a new password.

![Sign in, create account, request a reset link and set a new password](docs/images/account.webp)

### Projects and conversations

The sidebar groups chats by project. Search by project or conversation title. Use the actions beside a name to rename it or review a deletion before confirming.

![First workspace, new project form, project settings and chat deletion confirmation](docs/images/projects.webp)

### Document library

An upload confirmation means the file was accepted. Indexing runs separately. **Documents** shows progress, lets you retry an interrupted job and provides preview, download and deletion controls.

![New chat, PDF upload confirmation, document library and original PDF preview](docs/images/library.webp)

### Answers and evidence

The assistant moves from searching to writing as the response streams. Matching passages with identical text after case and whitespace normalization appear once, while distinct excerpts from the same page remain separate.

![Searching documents, cited answer, supporting passage and chat settings](docs/images/chat.webp)

## How answers are built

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

For a new Supabase project, review and run [the combined setup SQL](supabase/setup_projectmind.sql) in the SQL Editor. It sets up the workspace schema, vector search, storage policies and chat functions. The [ordered migrations](supabase/migrations) are an alternative, not an additional setup step. Back up existing databases before applying schema changes.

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

## Retrieval console

Use the standard ProjectMind sign-in. Supabase retrieval administrators go to `/admin`; regular accounts go to chat. The dashboard shares your ProjectMind session. Only questions and passages owned by the signed-in account are readable; other workspaces expose measurements, not their text. Use **Refresh** to check for new runs.

- Filter by mode or outcome. Search and summary cards cover the visible page (up to 50 attempts). Timing is server-side; stages overlap. A cosine score measures similarity, not correctness.
- Select a query and label each passage **Relevant** or **Not relevant**. Click again to clear. Precision measures the relevant share of selected passages. Mean reciprocal rank averages the inverse rank of the first relevant passage, counting none as zero. Only completely graded, nonempty results contribute.
- Capture is best effort for new requests, not historical chats. Deleting a chat removes its runs. No query text or document content is duplicated in telemetry.

For a new deployment, apply `supabase/migrations/202612230001_retrieval_runs.sql` after workspace setup. Generate a random 32-byte secret encoded as hex for the server-only `PM_METRICS_WRITER` environment variable. Insert the SHA-256 hex digest of the UTF-8 **encoded string** into `pm_internal.writer(digest)` using a trusted database connection. Using Supabase admin tools only, set `app_metadata.pm_retrieval_admin` to boolean `true` for a dedicated account. Never use editable user metadata or put the writer secret in client variables.
