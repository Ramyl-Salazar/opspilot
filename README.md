# OpsPilot

OpsPilot is a responsive web application that turns unstructured operational messages into a reviewable request queue. It classifies each request, extracts useful fields, proposes an owner, and records every human decision in an organization-scoped audit trail.

The default classifier is deterministic and works without paid API credentials. A production model can replace it behind the existing backend boundary after an evaluation dataset is available.

## What works

- Create requests from form, email, or upload text
- Offline-safe classification across Finance, IT support, Events, Partnerships, and People
- Priority, confidence, amount, and date extraction
- Human review with duplicate-status safeguards
- Persistent SQL storage using SQLite locally
- Signed eight-hour demo sessions and organization-scoped API queries
- Search, filters, request detail, overview analytics, routing rules, and activity log
- Read-only seeded fallback when the API is unavailable
- Keyboard-accessible modal behavior and responsive layouts from phone to desktop

## Architecture

```mermaid
flowchart LR
    UI[React + TypeScript UI] -->|signed demo session| API[FastAPI API]
    API --> Classifier[Deterministic classifier]
    API --> Repository[SQLAlchemy repository]
    Repository --> DB[(SQLite locally)]
    API --> Audit[Organization-scoped activity log]
```

The frontend uses the Vite development proxy for `/api`. The repository reads `DATABASE_URL`, so a hosted SQL database can replace local SQLite without changing the API contract.

## Run locally

Prerequisites: Node.js, npm, and Python 3.12 or newer.

In the first PowerShell terminal:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

In a second terminal:

```powershell
npm install
npm run dev
```

Open `http://127.0.0.1:5173`. API documentation is available at `http://127.0.0.1:8000/docs`.

The app creates `backend/opspilot.db` on first run and seeds a safe demo workspace. Set `DATABASE_URL` to use another SQLAlchemy database URL. Set `OPSPILOT_TOKEN_SECRET` before any non-local deployment; the bundled demo secret is development-only.

## Verify

```powershell
npm run lint
npm run test
npm run build
cd backend
.venv\Scripts\python.exe -m pytest
```

Current automated coverage includes frontend data behavior and authenticated API list, create, classify, review, validation, audit, and duplicate-review behavior.

## 90-second demo path

1. Open **New request** and paste an urgent reimbursement or access request.
2. Show the category, confidence, suggested route, and extracted fields.
3. Approve or keep a request for review and open **Activity log** to show the audit event.
4. Open **Overview** and explain why model accuracy is not claimed without a reviewed evaluation set.
5. Resize to a phone width and show the responsive queue and keyboard-accessible intake dialog.

## Honest MVP boundaries

- The signed session demonstrates API authorization and tenant scoping; it is not a production identity system.
- SQLite is the zero-setup local database. Hosted Postgres and migrations belong in deployment work.
- Classification is a transparent rules baseline, not a trained or hosted AI model.
- Meaningful accuracy and impact claims require a reviewed dataset and real-user pilot.

See [the portfolio launch plan](docs/BUILD_PLAN.md) for the remaining work needed for a live recruiter-ready case study.
