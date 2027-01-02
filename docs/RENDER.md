# Deplying the real API to Render

The static GitHub Pages site ships an in-browser **demo mode** so login and
scanning work with no backend at all. For **real** login, real scans, live
quantum scores, and persisted tenants, run the RivicQ OSS API somewhere public
and point the app at it via the `REACT_APP_API_URL` secret.

This repo already contains everything Render needs:

| File | Purpose |
| --- | --- |
| `render.yaml` | Render Blueprint: one Web Service + one free Postgres |
| `deploy/docker/Dockerfile.render` | Self-contained OSS image (runs migrations in-process) |
| `internal/server/server.go` | Honors the 12-factor `$PORT` Render injects |

## 1. Import the blueprint

1. Sign in to [render.com](https://render.com) → **New +** → **Blueprint**.
2. Pick `RivicQ/RivicQ_CSPM_EaaS`.
3. Review the two resources:
   - `rivicq-api` (Web Service, `deploy/docker/Dockerfile.render`)
   - `rivicq-db` (Postgres)
4. Click **Apply**. `JWT_SECRET` and `AUTH_BOOTSTRAP_PASSWORD` are generated
   automatically; Render prompts for `AUTH_BOOTSTRAP_EMAIL`, and `DATABASE_URL` is
   wired to the Postgres connection string.
5. Wait for the deploy. The health check hits `/readyz`, which turns 200 only
   after migrations have applied against the database.

> If you deploy manually instead (Web Service → Docker), set the same env vars:
> `JWT_SECRET` (≥ 32 bytes), `AUTH_BOOTSTRAP_EMAIL`, `AUTH_BOOTSTRAP_PASSWORD`,
> `DATABASE_URL`, `CORS_ORIGINS` optional. Do **not** set `CRYPTOBOM_PORT` or
> `PORT` — Render supplies `PORT` automatically.

## 2. Verify the API

```bash
# Health + readiness
curl https://<your-app>.onrender.com/readyz
curl https://<your-app>.onrender.com/healthz

# Auth smoke test (community edition accepts the bootstrap account)
curl -X POST https://<your-app>.onrender.com/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"<AUTH_BOOTSTRAP_EMAIL>","password":"<generated AUTH_BOOTSTRAP_PASSWORD>"}'
```

## 3. Point the GitHub Pages app at it

GitHub Pages builds the React app (`web/`) with the `REACT_APP_API_URL` secret:

1. Repo → **Settings → Secrets and variables → Actions**.
2. Add repository secret:
   - Name: `REACT_APP_API_URL`
   - Value: `https://<your-app>.onrender.com/api/v1`
3. Re-run the `Deploy GitHub Pages` workflow (or push).
4. The deployed app now calls the live API for login and scanning. The
   in-browser demo responder only activates when this secret is **not** set,
   so production traffic always goes to the real backend.

> CORS already permits `https://rivicq.github.io` by default
> (`internal/middleware/cors.go`); add other origins via the `CORS_ORIGINS`
> env var on the service.

## 4. Running locally (no hosting needed)

```bash
# Start Postgres + the OSS server
docker compose up -d db
make run            # or: DATABASE_URL=... go run ./cmd/server/oss/main.go

# Serve the app against the local API
cd web
REACT_APP_API_URL=http://localhost:8080/api/v1 npm start
```

Login with the bootstrap account, or use the app’s client-side demo mode.

## 5. Run Enterprise beside it

The edition belongs to the server, not to the account: everyone who signs in on
the Enterprise server gets Enterprise, and everyone on the open source server
gets Community. `deploy/render/enterprise.yaml` adds a second server and a
console of its own. It uses the open source server's database, so the same
members can sign in on both. Use a separate database for a paying customer.

1. Make a licence on your own machine (valid for one year) and keep the signing
   key private:

   ```bash
   KEY=$(openssl rand -hex 32); M="rivicq.$(( $(date +%s) + 31536000 ))"
   SIG=$(printf '%s' "$M" | openssl dgst -sha256 -hmac "$KEY" | sed 's/.*= //')
   echo "CRYPTOBOM_LICENSE_KEY=cryptobom-beta-v1.$M.$SIG"
   echo "CRYPTOBOM_LICENSE_SIGNING_KEY=$KEY"
   ```

2. Render → **New +** → **Blueprint** → this repository, and set the Blueprint
   path to `deploy/render/enterprise.yaml`. Paste the two values when prompted.
3. Open the `rivicq-enterprise` site and sign in with an existing account.

If Render gives the console another address than
`https://rivicq-enterprise.onrender.com`, set `CORS_ORIGINS` on
`rivicq-enterprise-api` to that address.
