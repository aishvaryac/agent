# NEXUS OPS — Vercel + Render deployment

## Vercel (React frontend)
- Root Directory: repository root (`./`), where `package.json` and `vite.config.js` are located.
- Framework Preset: Vite
- Build Command: `npm run build`
- Output Directory: `dist`
- Install Command: `npm install`
- Environment Variable:
  - `VITE_API_BASE_URL` = `https://agent-1-emga.onrender.com`

After changing the environment variable, redeploy the Vercel project.

## Render (Python Flask API)
Deploy the repository as a Python Web Service:
- Root Directory: leave blank (repository root)
- Build Command: `pip install -r requirements.txt`
- Start Command: `python app.py`

Set these Render environment variables:
- `MONGO_URI` = your MongoDB Atlas connection string
- `MONGO_DB` = `nexus_ops_enterprise`
- `JWT_SECRET` = a unique random secret with at least 24 characters
- `NEXUS_ENV` = `production`
- `GEMINI_API_KEY` = optional

Do not put the MongoDB URI or JWT secret in Vercel. Keep them only in Render environment variables.

## Health check
After Render finishes deploying, open:
`https://agent-1-emga.onrender.com/api/health`

A JSON response with `ok: true` indicates the Flask process is responding. `mongodb: true` indicates MongoDB Atlas is reachable.

## Important
This patch makes the frontend call the Render API instead of Vercel's own `/api` path and adds CORS response headers for `/api/*`. If the health endpoint reports MongoDB unavailable, check the Render `MONGO_URI`, Atlas Network Access allowlist, and Render logs.
