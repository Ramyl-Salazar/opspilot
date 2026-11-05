# OpsPilot: four-week build plan

## Current implementation status

**Built and verified:** responsive queue, intake with samples, rules classifier with visible reasoning, field extraction, human review with a validated lifecycle, route corrections, audit history, hosted Postgres with migrations, per-visitor sandboxes, rate limiting, a repeatable evaluation on synthetic data, unit, API, and browser tests, CI, and a live deployment.

**Still needs real people, so it is not done:**

- Interview a real operations owner and collect anonymized requests
- Evaluate on that real data, since current results are synthetic
- Pilot with 3 to 10 users and measure handling time, correction rate, and feedback
- Write the quantified case study and resume bullet from those results

**Deliberately not built yet:** real login and roles, a hosted AI model, file upload and parsing, and notifications to the routed team. These should follow pilot feedback, and a model should have to beat the rules on the same evaluation.

The weekly plan below is the original plan, kept for reference.

## Outcome

Ship a production-shaped, AI-assisted operations queue used by at least one real student organization or small business. The portfolio should prove product judgment, full-stack delivery, AI reliability, testing, and measurable impact.

## Week 1 — Product foundation

- Interview one operations owner and collect 20 anonymized example requests.
- Implement the responsive request queue and human review flow.
- Add a FastAPI contract, typed client, health endpoint, and seeded repository. **Complete**
- Establish frontend build and backend test gates.

Exit criterion: the queue is usable on mobile and desktop, a reviewer can approve a suggestion, and both applications run locally.

## Week 2 — Persistence and safe AI extraction

- Move the SQLAlchemy repository from local SQLite to hosted PostgreSQL with migrations.
- Add organization membership, authentication, and role-based access.
- Build structured AI extraction using a strict schema rather than free-form text.
- Store model, prompt version, confidence, latency, and human corrections.
- Add a background job for document processing and safe retry behavior.

Exit criterion: a user can upload a request, inspect the extracted fields, and approve or correct the result without losing provenance.

## Week 3 — Reliability and evaluation

- Create a versioned evaluation set with at least 50 anonymized examples.
- Measure field accuracy, routing accuracy, abstention rate, and processing latency.
- Add unit, integration, and Playwright end-to-end tests.
- Add rate limiting, tenant-isolation tests, audit logging, and error monitoring.
- Document failure modes and require human review below a chosen confidence threshold.

Exit criterion: the README includes reproducible evaluation results and the system fails safely on ambiguous inputs.

## Week 4 — Real users and portfolio launch

- Pilot with 3–10 users for at least one week.
- Measure requests processed, median handling time, correction rate, and user feedback.
- Improve the top two workflow problems found during the pilot.
- Deploy the frontend, API, and database; add CI/CD and a demo workspace.
- Publish a 90-second demo, architecture diagram, decision log, and quantified case study.

Exit criterion: a recruiter can open the live demo, understand the problem in 30 seconds, inspect credible engineering evidence, and discuss tradeoffs with the builder.

## Portfolio acceptance checklist

- Live deployment with safe demo data
- Clear problem statement and named target user
- Real-user or pilot evidence
- Architecture and data-flow diagram
- Tests and passing CI
- AI evaluation dataset and results
- Security and privacy notes
- Screenshots and 90-second demo
- Concise resume bullet with measured impact
