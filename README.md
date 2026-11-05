# OpsPilot

OpsPilot turns messy operational messages into a queue a person can review. It suggests a category, route, and priority, shows exactly why, pulls out useful details, and records every human decision in an audit trail.

**Who it is for:** the operations lead of a student organization or small team whose requests arrive as unstructured emails, forms, and attachments.

**[Demo script](docs/DEMO.md)** · **[Deployment guide](docs/DEPLOY.md)** · **[Build plan and open evidence gaps](docs/BUILD_PLAN.md)**

## What it does

- **Intake:** create a request from pasted form, email, or document text
- **Transparent suggestions:** category, route, priority, and confidence, with the exact words that matched
- **Field extraction:** amounts, dates, reference numbers, and contact emails
- **Refuses to guess:** ties and no-match cases are held for a person, and anything with a money amount always needs human sign-off
- **Human decisions:** approve, correct the route, and move through In progress to Resolved, with invalid transitions rejected
- **Audit trail:** per-request history and a workspace activity log
- **Measured:** correction rate and time to review in the app, plus a reproducible classifier evaluation
- **Private sandboxes:** each visitor gets their own seeded workspace, removed after 24 hours

## Architecture

```mermaid
flowchart LR
    UI[React + TypeScript UI] -->|signed session token| API[FastAPI on Vercel Functions]
    API --> Classifier[Rules classifier]
    API --> Repo[SQLAlchemy repository]
    Repo -->|least-privilege role via pooler| DB[(Supabase Postgres, private schema)]
    Repo -.->|local development| SQLite[(SQLite)]
```

The classifier sits behind one function, `classify_request`, so an evaluated model could replace it without touching the API contract or the UI.

### Decisions worth discussing

| Decision | Why |
| --- | --- |
| Rules first, not an LLM | Works with no API key or per-request cost, is fully explainable, and sets a baseline any model has to beat. |
| Per-visitor sandboxes | A public demo with a shared database invites vandalism. Isolation also exercises tenant scoping on every query. |
| Money always gets a person | A wrong route on a payment costs more than a slower queue, so confidence alone never auto-routes it. |
| Private schema and a limited database role | Supabase's public REST API cannot see the tables, and the app's role cannot alter schema or read anything else. |
| No connection pool in the app | Serverless instances come and go, so the external pooler owns connections. |

## Evaluation

The rules were tuned on a `dev` split only, then scored once on a `holdout` split. Reproduce with `python -m eval.run` from `backend/`; a test fails if the published results go stale.

| Metric | Dev (36) | Holdout (24) |
| --- | --- | --- |
| Category accuracy | 97% | **71%** |
| Priority accuracy | 100% | 100% |
| Amount and date extraction | 100% | 100% |
| Auto-routed without review | 50% | 25% |
| Auto-route precision | 100% | 100% |
| Wrongly auto-routed | 0 | 0 |

**How to read this:** the gap between 97% and 71% shows keyword rules overfit, and a real product would need a better classifier or more signals. All 7 holdout misses failed safely: each abstained to General at 25% confidence and went to a person, so nothing was wrongly routed.

**Limits:** every example is synthetic and was labelled by the developer, so the set is small and shares an author's writing style. It demonstrates the evaluation method and is not evidence of real-world accuracy. Confidence is a heuristic score, not a calibrated probability.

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
npm run local
```

Open `http://127.0.0.1:5173`. API documentation is at `http://127.0.0.1:8000/api/docs`. The API creates `backend/opspilot.db` on first run, with no database setup.

`npm run local` serves a production build. `npm run dev` gives hot reload, but Vite's dev server cannot load modules when the project path contains `#`, so use it only from a folder without that character.

## Verify

```powershell
npm run lint
npm run test
npm run build
npm run test:e2e        # needs the API and frontend running; first run: npx playwright install chromium
cd backend
.venv\Scripts\python.exe -m pytest
```

`npm run test` works around the `#` limitation by running from a temporary copy when needed. To test a deployment, set `E2E_BASE_URL` and run `npm run test:e2e`.

## Known limits

- **No real users yet.** There is no pilot data, so no impact has been measured. Time-to-review figures on seeded requests are staged.
- **Demo identity only.** The signed session is not a login system, and there are no real accounts or roles.
- **Text only.** "Upload" is a source label for pasted text; there is no file upload or document parsing.
- **Suggestions are not delivered.** Routing records the decision but sends nothing to the team it names.
- **Rate limiting is per network.** 20 new sandboxes an hour per hashed IP, which slows casual abuse but is not a defense against a determined attacker.
