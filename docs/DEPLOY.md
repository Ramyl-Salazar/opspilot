# Deployment

The frontend and API deploy together to Vercel. `vercel.json` sends `/api/*` to the FastAPI app in `api/index.py`. Data lives in Supabase Postgres.

## Environment variables

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Supabase pooler URL, port 6543, as the `opspilot_app` role. Keep `?sslmode=require`. |
| `OPSPILOT_TOKEN_SECRET` | Signs session tokens. The API refuses to issue tokens on a hosted environment without it. |
| `OPSPILOT_DEMO_SESSIONS_PER_HOUR` | Optional. New sandboxes per network per hour. Defaults to 20. |

Current values are in the git-ignored `.env.production.local` at the project root. Never commit that file.

## Deploy

```powershell
npx vercel login
npx vercel link --yes --project opspilot
```

Add `DATABASE_URL` and `OPSPILOT_TOKEN_SECRET` to the project's Production environment, either in the Vercel dashboard or with `npx vercel env add`, then:

```powershell
npx vercel deploy --prod
```

To verify:

```powershell
curl https://YOUR-URL/api/health        # expect {"status":"ok","database":"ok"}
$env:E2E_BASE_URL = "https://YOUR-URL"; npm run test:e2e
```

### Windows note

The Vercel CLI builds locally for anonymous `--temporary` deployments, and its builder fails on Windows without Developer Mode (symlink `EPERM`). Logged-in deployments build on Vercel. If you need a local build, run it from WSL on a copy of the project, and never keep `.env*` files in the folder being deployed.

## Database

Tables live in a private `opspilot` schema, which Supabase's public REST API does not expose. The app connects as `opspilot_app`, which can read and write those tables only and cannot change the schema.

Schema changes use Alembic with an owner connection, because the app role cannot run DDL:

```powershell
cd backend
.venv\Scripts\python.exe -m alembic revision --autogenerate -m "describe change"
.venv\Scripts\python.exe -m alembic upgrade head --sql    # review, then apply in the Supabase SQL editor
```

Run the generated SQL with `SET LOCAL search_path TO opspilot;` first, and grant the app role access to any new table.

## Free-tier behavior

Supabase pauses free projects after about a week without activity, and the app then falls back to its read-only sample. `.github/workflows/keep-awake.yml` pings `/api/health` twice a week to prevent that once `OPSPILOT_URL` is set as a repository variable. Before an important demo, open the link early to check it.

## Rotating secrets

- **Token secret:** change `OPSPILOT_TOKEN_SECRET` and redeploy. Existing sessions end, and visitors get a new sandbox automatically.
- **Database password:** in the Supabase SQL editor run `ALTER ROLE opspilot_app PASSWORD '...'`, then update `DATABASE_URL` and redeploy.
