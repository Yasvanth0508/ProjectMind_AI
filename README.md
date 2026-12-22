# ProjectMind AI - Fullstack RAG Chatbot

![Python](https://img.shields.io/badge/Python-3.10%2B-blue.svg)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100%2B-009688.svg)
![React](https://img.shields.io/badge/React-19.0-61DAFB.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6.svg)
![Vite](https://img.shields.io/badge/Vite-6.2-646CFF.svg)
![Supabase](https://img.shields.io/badge/Supabase-Vector_DB-3ECF8E.svg)
![Gemini AI](https://img.shields.io/badge/Google_Gemini-API-8E75B2.svg)

**ProjectMind AI** is an end-to-end, enterprise-grade **Retrieval-Augmented Generation (RAG)** chatbot web application. It combines document processing, vector search, streaming LLM intelligence, and multimodal vision analysis into a modern project workspace interface.

---

## 🏗️ Repository Architecture

```
Rag_chatbot/
├── backend/                  # FastAPI Python Backend
│   ├── app/
│   │   ├── db/               # Database client wrappers (Supabase)
│   │   ├── models/           # Pydantic data schemas
│   │   ├── routes/           # REST & Streaming API endpoints
│   │   ├── services/         # RAG, LLM, Vector Search, PDF & Vision Services
│   │   ├── config.py         # Centralized environment configuration
│   │   └── main.py           # FastAPI application entrypoint
│   ├── uploads/              # Temporary file storage (gitignored)
│   ├── .env.example          # Environment variable template
│   ├── requirements.txt      # Python dependencies
│   └── README.md             # Backend deployment & setup guide
│
├── frontend/                 # React 19 + TypeScript + Vite Frontend
│   ├── src/
│   │   ├── api/              # Frontend API client modules
│   │   ├── components/       # UI Components (Sidebar, Modals, ChatInput, etc.)
│   │   ├── data/             # Mock data & state initializers
│   │   ├── services/         # EventStream & real-time chat handlers
│   │   ├── App.tsx           # Application main container
│   │   ├── main.tsx          # React entrypoint
│   │   └── types.ts          # TypeScript interfaces & domain types
│   ├── .env.example          # Frontend environment template
│   ├── package.json          # Frontend dependencies & build scripts
│   └── README.md             # Frontend development guide
│
├── .gitignore                # Root Git ignore rules
└── README.md                 # Project root documentation
```

---

## ✨ Key Features

- 📁 **Project Workspaces**: Organize documents, vector indexes, and chat sessions into discrete workspace projects.
- 📄 **Multimodal & Document Processing**: Upload PDFs and images for automated text extraction, chunking, and vision analysis using Google Gemini Vision.
- 🔍 **Vector Search & RAG**: Semantic vector retrieval stored in Supabase Vector database for accurate context grounding.
- ⚡ **Real-Time Streaming LLM**: Interactive, low-latency streaming chat responses powered by Google Gemini models.
- 🔒 **Clean Architecture**: Decoupled FastAPI backend and React frontend ready for seamless cloud deployment (Render, Railway, Fly.io, Vercel).

---

## 🛠️ Technology Stack

### Backend
- **Framework**: FastAPI (Python 3.10+)
- **LLM & Embeddings**: Google Gemini AI (`@google/genai` / `google-generativeai`)
- **Vector Database**: Supabase (pgvector)
- **PDF & OCR Extraction**: PyMuPDF / PyPDF / Gemini Vision

### Frontend
- **Framework**: React 19 with TypeScript
- **Bundler**: Vite
- **Styling**: Tailwind CSS & Lucide Icons
- **Animation**: Motion (Framer Motion)

---

## 🚀 Quick Start Guide

### Prerequisites

Ensure you have the following installed on your machine:
- **Python**: `3.10+`
- **Node.js**: `18.0+` & `npm`
- **Git**

---

### 1. Backend Setup

```bash
# Navigate to the backend directory
cd backend

# Create a virtual environment
python -m venv venv

# Activate the virtual environment
# Windows:
venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy environment template and configure secrets
cp .env.example .env
```

Edit your `backend/.env` file:
```env
SUPABASE_URL=https://your-supabase-project.supabase.co
SUPABASE_KEY=your-supabase-anon-or-service-key
GEMINI_API_KEY=your-gemini-api-key
CORS_ORIGINS=*
BACKEND_HOST=0.0.0.0
BACKEND_PORT=8000
```

Start the FastAPI backend server:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
API Documentation will be available at [http://localhost:8000/docs](http://localhost:8000/docs).

---

### 2. Frontend Setup

In a new terminal window:

```bash
# Navigate to the frontend directory
cd frontend

# Install Node dependencies
npm install

# Copy environment template
cp .env.example .env
```

Start the frontend development server:
```bash
npm run dev
```
Open your browser at `http://localhost:3000` (or `http://localhost:5173`).

---

## 📡 API Reference Overview

| Endpoint | Method | Description |
|---|---|---|
| `/test` | `GET` | Health check endpoint |
| `/upload/pdf` | `POST` | Upload and process PDF documents for RAG indexing |
| `/chat` | `POST` | Send chat prompt and receive RAG-augmented response |
| `/chat/stream` | `POST` | Stream chat response tokens in real-time |
| `/projects` | `GET / POST` | List or create project workspaces |
| `/sessions` | `GET / POST` | Manage chat session histories |

---

## 🚢 Production Deployment Guide

- **Backend Deployment**: Ready for deployment on [Render](https://render.com/), [Railway](https://railway.app/), or [Fly.io](https://fly.io/). See [`backend/README.md`](file:///d:/Project/Rag_chatbot/backend/README.md) for details.
- **Frontend Deployment**: Deployable to [Vercel](https://vercel.com/), [Netlify](https://netlify.com/), or Cloudflare Pages.

---

## 📝 License

This project is licensed under the MIT License - see the LICENSE file for details.
