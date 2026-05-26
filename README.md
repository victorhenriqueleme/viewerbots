# ViewerBot

ViewerBot is a containerized monitoring dashboard built with a FastAPI backend
and a static Next.js frontend served by Nginx.

The supported runtime is a safe dashboard. It exposes health checks, user and
admin accounts, proxy provider inventory, source diagnostics, and live channel
monitoring across Twitch, Kick, YouTube, and TikTok. It does not include
automation that manipulates third-party metrics.

## VPS Ubuntu Deployment

This is the recommended path for a production VPS.

### 1. Install Docker

```shell
sudo apt update
sudo apt install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo \"$VERSION_CODENAME\") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
sudo usermod -aG docker "$USER"
newgrp docker
```

### 2. Clone the private repository

```shell
git clone <PRIVATE_REPO_URL> viewerbot
cd viewerbot
```

### 3. Configure environment

```shell
cp .env.example .env
```

Edit `.env` for production:

- `JWT_SECRET`: long random secret
- `ADMIN_PASSWORD`: strong admin password
- `SESSION_COOKIE_SECURE=true` if you are serving over HTTPS
- `CORS_ORIGINS`: your frontend origin, for example `https://panel.example.com`

If you expose the stack directly on the VPS, the default compose ports are:

- Frontend: `http://SERVER_IP:8080`
- Backend: `http://SERVER_IP:8000`

You do not need to edit the `hosts` file. The frontend Nginx container proxies
`/auth`, `/users`, `/admin`, `/api`, and `/health` to the backend container, so
the app works by IP address or by any domain that resolves to the VPS.

If you later put another reverse proxy in front, just forward the public domain
to the frontend service on port `8080`.

For your current VPS setup, the existing Caddy container already shares the
Docker network `vhs-tecnologia_vhstecnologia` with the app containers. Point a
subdomain to the same server IP, then add a Caddy route like this:

```caddyfile
viewerbot.vhstecnologia.com.br {
    reverse_proxy viewerbot-frontend:80
}
```

That keeps `vhstecnologia` on `80/443` and sends only the `viewerbot`
subdomain to this stack.

### 4. Start the stack

```shell
docker compose up -d --build
```

### 5. Verify

```shell
curl http://localhost:8000/health
docker compose ps
```

Open the frontend at `http://SERVER_IP:8080` or your bound domain.

## Quick Start

For local development:

```shell
docker compose up --build
```

Open:

- Frontend: http://localhost:8080
- Backend health: http://localhost:8000/health
- API docs: http://localhost:8000/docs

Demo login:

- Username: `demo`
- Password: `Demo123!`

Admin login for local development:

- Username: `admin`
- Password: `Admin123!`

## Features

- FastAPI backend with health checks
- Static Next.js export served by Nginx
- Docker Compose setup for backend and frontend
- Configurable CORS for direct backend access
- Demo login and registration flow
- SQLite persistence for users and admin settings
- Admin panel for users and proxy source settings
- User-level proxy provider registration
- Channel monitor prepared for Twitch, Kick, YouTube, and TikTok
- Host CPU, memory, and network metrics
- Authenticated proxy provider inventory, with source health and counts only
- Explicitly disabled automation endpoint in the supported runtime

## Requirements

- Docker and Docker Compose for the supported runtime
- Node.js 22+ for frontend development
- Python 3.12+ for backend development

## Development

Install backend dependencies:

```shell
pip install -r requirements.txt
```

Run the FastAPI backend:

```shell
uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
```

Install frontend dependencies and run Next.js locally:

```shell
cd frontend
npm install
npm run dev
```

Useful checks:

```shell
cd frontend
npm run lint
npm run build
```

```shell
python -m compileall backend
```

## Configuration

Important environment variables:

- `ENVIRONMENT`: runtime environment label returned by `/health`
- `CORS_ORIGINS`: comma-separated list of allowed browser origins
- `SESSION_COOKIE_SECURE`: set to `true` when serving over HTTPS
- `DATABASE_PATH`: SQLite database path. Docker stores it in the
  `dashboard_data` volume by default.
- `ADMIN_USERNAME`, `ADMIN_EMAIL`, `ADMIN_TWITCH_USERNAME`, `ADMIN_PASSWORD`:
  initial admin account seed values. Change `ADMIN_PASSWORD` before production.
- `PROXY_SOURCE_URLS`: optional legacy source inventory in the format
  `name=https://example.com/proxies.txt`. Prefer managing providers in
  `/admin`. Use private/internal/provider URLs that you are authorized to
  access; the app intentionally does not seed public scraping lists.
- `PROXY_SOURCE_TIMEOUT_SECONDS`: timeout used when checking each source

Proxy provider checks are exposed at `GET /api/proxy-sources` after login.
Admins can manage providers at `/admin` with `none`, `bearer`, `basic`, or
custom-header authentication. The endpoint reports source health, latency, and
counts. It intentionally does not return raw proxy lists or provider secrets.

## License

This project is licensed under the MIT License. See `LICENSE.txt` for details.
