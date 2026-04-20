# Investment Thesis Generator

A full-stack web application that analyzes startup pitch decks (PPT/PPTX) and generates downloadable PDF investment thesis reports using Claude AI.

## Architecture

```
┌─────────────┐    ┌──────────────┐    ┌───────────────────┐
│  React.js   │───▶│  Node.js /   │───▶│  Python Extraction│
│  Frontend   │    │  Express API │    │  Service (flask)  │
└─────────────┘    └──────┬───────┘    └───────────────────┘
                          │
              ┌───────────┼───────────┐
              ▼           ▼           ▼
         ┌─────────┐ ┌────────┐ ┌─────────┐
         │PostgreSQL│ │  AWS   │ │ Claude  │
         │   DB    │ │  S3    │ │   API   │
         └─────────┘ └────────┘ └─────────┘
```

## Prerequisites

- Node.js 20.x
- Python 3.11+
- PostgreSQL 15.x
- Tesseract 5.x
- Docker & Docker Compose (recommended)

## Quick Start (Docker)

```bash
git clone <repo>
cd investment-thesis-generator
cp .env.example .env
# Fill in your .env values
docker-compose up --build
```

App runs at http://localhost:3000

## Manual Setup

### 1. Database
```bash
psql -U postgres -c "CREATE DATABASE investment_thesis;"
psql -U postgres -d investment_thesis -f backend/migrations/001_initial.sql
```

### 2. Backend
```bash
cd backend
npm install
npm run dev
```

### 3. Python Extraction Service
```bash
cd extraction-service
pip install -r requirements.txt
python app.py
```

### 4. Frontend
```bash
cd frontend
npm install
npm start
```

## Environment Variables

See `.env.example` for all required variables.

Key variables:
- `ANTHROPIC_API_KEY` — Claude API key
- `DATABASE_URL` — PostgreSQL connection string
- `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_S3_BUCKET`
- `JWT_SECRET` — Strong random secret for JWT signing
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — Google OAuth
- `LINKEDIN_CLIENT_ID` / `LINKEDIN_CLIENT_SECRET` — LinkedIn OAuth

## API Routes

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /auth/register | No | Email/password registration |
| POST | /auth/login | No | Email/password login |
| GET | /auth/oauth/google | No | Google OAuth redirect |
| GET | /auth/oauth/linkedin | No | LinkedIn OAuth redirect |
| POST | /upload | JWT | Upload PPTX file |
| GET | /report/:report_id | JWT | Get report download URL |
| GET | /history | JWT | Get past analyses |

## Processing Pipeline

1. **Upload** → File validated (type, size, slide count)
2. **Extract** → python-pptx extracts text + slide metadata
3. **OCR** → Tesseract OCR for image-based slides
4. **Detect** → LLM classifies slide types
5. **Validate** → Min 5 slides, max 20 slides, ≥3 slide types
6. **Analyze** → Claude scores 9 categories (0–10 each)
7. **Generate** → pdfkit creates A4 PDF report
8. **Store** → PDF saved to S3, download link returned

## Scoring

| Category | Weight |
|----------|--------|
| Problem Statement | 10% |
| Solution/Product | 15% |
| Market Opportunity | 20% |
| Business Model | 15% |
| Competitive Landscape | 10% |
| Team | 15% |
| Traction/Milestones | 10% |
| Financial Projections | 10% |
| Clarity & Presentation | 5% |

- **≥75** → Strong Buy
- **50–74** → Hold  
- **<50** → Pass
