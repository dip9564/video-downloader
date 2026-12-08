# GrabIt — Full-Stack Media Downloader

A mobile-first, PWA-ready media downloader web app built with **React + Vite + Tailwind + Framer Motion** (Vercel) and **FastAPI + yt-dlp + FFmpeg + SQLite** (Render Docker).

> **Legal Notice:** GrabIt is built for downloading media you own, created, or have explicit permission to save. DRM-protected streaming services and live broadcasts are blocked.

---

## Architecture

```mermaid
flowchart LR
    User["Mobile / Desktop Browser (PWA)"] -->|HTTPS REST & SSE| Vercel["Frontend: Vercel (React + Vite Static)"]
    Vercel -->|VITE_API_URL /api/*| Render["Backend: Render Docker (FastAPI)"]
    Render -->|Thread Executor| YtDlp["yt-dlp + FFmpeg"]
    Render -->|Async State & DMCA| SQLite["SQLite (/tmp/grabit_downloads/grabit.db)"]
    Render -->|Temp Media & ZIP| Disk["Ephemeral /tmp Storage (TTL Cleanup)"]
    YtDlp -->|SSRF Guard + Cookies/Proxy| Source["Media Hosts"]
```

---

## Monorepo Layout

```
├── backend/
│   ├── app/
│   │   ├── api/routes.py        # /api/* endpoints + SSE + HTTP Range FileResponse
│   │   ├── core/                # config, JSON logging, errors, SSRF & filename security
│   │   ├── models/schemas.py    # Pydantic v2 models
│   │   ├── services/            # JobStore (SQLite), ytdlp_service, JobManager + TTL cleanup
│   │   └── main.py              # FastAPI app, CORS, slowapi, middleware, lifespan
│   ├── tests/                   # pytest suite
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── public/                  # favicon, PWA icons, offline.html
│   ├── src/
│   │   ├── config/app.ts        # Single APP_CONFIG constant (app name, limits)
│   │   ├── components/          # Mobile-first UI components & sheets
│   │   ├── i18n/                # English, Hindi, Bengali translations
│   │   ├── lib/                 # Typed API client & SSE with 2s poll fallback
│   │   ├── pages/               # Home, Queue, History, Settings, Legal, Offline
│   │   └── stores/              # Zustand stores (jobs, settings, history, toasts)
│   ├── vercel.json
│   └── vite.config.ts           # /api dev proxy + vite-plugin-pwa + share_target
├── render.yaml                  # Render Blueprint
└── README.md
```

---

## Local Setup

### Prerequisites
- **Python 3.11+** (tested on 3.11 & 3.13)
- **Node.js 20+** and **npm**
- **FFmpeg** installed and on your `PATH` (`brew install ffmpeg` on macOS, `apt install ffmpeg` on Ubuntu/Debian)

### 1. Start the Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```
Verify at `http://localhost:8000/api/health`.

### 2. Start the Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` to `http://localhost:8000` automatically.

### 3. Run Tests & Build
```bash
# Backend tests
cd backend && .venv/bin/python -m pytest -v

# Frontend typecheck & production build
cd frontend && npm run build
```

---

## Environment Variables (Backend)

| Variable | Default | Description |
| --- | --- | --- |
| `APP_NAME` | `GrabIt` | Display name in API responses |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS origins (set to your Vercel URL in prod) |
| `ALLOWED_ORIGIN_REGEX` | `""` | Optional regex for Vercel preview URLs (e.g. `https://grabit-.*\.vercel\.app`) |
| `DOWNLOAD_DIR` | `/tmp/grabit_downloads` | Temporary directory for downloaded media |
| `DB_PATH` | `/tmp/grabit_downloads/grabit.db` | SQLite database file path |
| `FILE_TTL_MINUTES` | `30` | Minutes before files & job records are auto-deleted |
| `MAX_DURATION_SECONDS` | `10800` | Maximum video duration (3 hours) |
| `MAX_FILESIZE_MB` | `500` | Maximum file size in MB |
| `MAX_PLAYLIST_ITEMS` | `25` | Max playlist items selectable per batch |
| `MAX_CONCURRENT_JOBS` | `2` | Max parallel downloads (semaphore) |
| `RATE_LIMIT_INFO` | `20/minute` | Rate limit per IP for `POST /api/info` |
| `RATE_LIMIT_DOWNLOAD` | `10/minute` | Rate limit per IP for download endpoints |
| `BLOCKED_DOMAINS` | `netflix.com,primevideo.com,...` | Comma-separated blocked DRM domains |
| `YTDLP_COOKIES_B64` | `""` | Optional base64-encoded Netscape `cookies.txt` |
| `YTDLP_PROXY` | `""` | Optional HTTP/SOCKS proxy URL for `yt-dlp` |
| `AUTO_UPDATE_YTDLP` | `false` | If `true`, runs `pip install -U yt-dlp` at startup |
| `LOG_LEVEL` | `INFO` | Logging verbosity (`INFO`, `DEBUG`, `WARNING`) |

---

## Step-by-Step Deployment

### Part 1: Deploy Backend on Render (Docker)
1. Push this repository to GitHub or GitLab.
2. In the [Render Dashboard](https://dashboard.render.com), click **New + → Blueprint** (or **Web Service**).
3. Connect your repository:
   - If using **Blueprint**, Render automatically reads `render.yaml` (`rootDir: backend`, `runtime: docker`, `healthCheckPath: /api/health`).
   - If creating a manual **Web Service**, choose **Docker**, set **Root Directory** to `backend`, **Health Check Path** to `/api/health`, and copy the env vars from `backend/.env.example`.
4. **Note on Render Free Tier Storage:** Render's free tier uses an ephemeral filesystem; `/tmp/grabit_downloads` is ideal because all files are temporary and auto-cleaned every 30 minutes.
5. Deploy and copy your live Render URL (e.g. `https://grabit-backend.onrender.com`). Verify `https://grabit-backend.onrender.com/api/health` returns `{"status":"ok", "ffmpeg_available": true, ...}`.

### Part 2: Deploy Frontend on Vercel
1. In the [Vercel Dashboard](https://vercel.com), click **Add New… → Project** and import the same repository.
2. Configure Project Settings:
   - **Root Directory:** `frontend`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add Environment Variable:
   - Name: `VITE_API_URL`
   - Value: `https://your-backend.onrender.com` *(no trailing slash, no `/api`)*
4. Click **Deploy** and copy your production Vercel URL (e.g. `https://grabit-app.vercel.app`).

### Part 3: Update CORS on Render (Crucial!)
1. Go back to your Render service → **Environment**.
2. Set `ALLOWED_ORIGINS` to your exact Vercel URL (comma-separated if you have multiple domains):
   ```
   https://grabit-app.vercel.app
   ```
3. *(Optional)* To allow Vercel preview deployments, set `ALLOWED_ORIGIN_REGEX`:
   ```
   https://grabit-app-.*\.vercel\.app
   ```
4. Save changes so Render restarts with the updated CORS allowlist.

---

## Troubleshooting

- **Cold starts on Render Free Tier:** Free services spin down after 15 minutes of inactivity. GrabIt pings `/api/health` on load and displays a friendly waking-up banner after 3 seconds while retrying automatically. You can also point an uptime pinger (e.g., UptimeRobot or cron-job.org) at `https://your-backend.onrender.com/api/health` every 10–14 minutes.
- **`yt-dlp` extractor breakage:** Platforms update their players frequently. Rebuild/redeploy on Render (or set `AUTO_UPDATE_YTDLP=true` temporarily) to pull the latest `yt-dlp` release.
- **Bot detection / "Sign in to confirm you're not a bot":** Cloud datacenter IPs are sometimes challenged by video platforms. Export a Netscape-format `cookies.txt` from a throwaway browser session, base64-encode it (`base64 -i cookies.txt | tr -d '\n'`), and paste it into `YTDLP_COOKIES_B64` on Render (and/or configure `YTDLP_PROXY`).
- **CORS errors in browser console:** Verify `ALLOWED_ORIGINS` on Render matches the exact protocol + domain in your browser address bar (no trailing `/`), and `VITE_API_URL` on Vercel does not have a trailing `/api`.
