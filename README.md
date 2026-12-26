# Roadmap Platform

A personal learning platform that helps users organize
their learning paths, connect knowledge, and track
their learning progress.

## Project Status

The MVP backend implements authentication, roadmap and topic management, dependencies, progress, movement, notes and learning resources. The frontend is in progress.

## Fresh backend setup (PowerShell)

Install or configure these prerequisites before starting.

- Go 1.27 (see `backend/go.mod`).
- Docker Desktop with Docker Compose v2 and its Linux container engine running.
- Goose, the PostgreSQL migration CLI. Install it with `go install github.com/pressly/goose/v3/cmd/goose@v3.30.2` and ensure the Go binary directory is on your PATH.
- A Google OAuth 2.0 web application client. Register `http://localhost:8081/api/v1/auth/google/callback` as an authorized redirect URI.

From the repository root, enter the backend directory and download its Go dependencies.

```powershell
cd backend
go mod download
```

### Configure the local environment

For a new installation, generate a local PostgreSQL password and JWT signing key, then create `backend/.env` using the following commands. Existing installations should use their existing `.env` and database credentials.

```powershell
if (Test-Path .env) { throw 'An .env already exists. Use its existing configuration.' }
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$dbBytes = New-Object byte[] 24
$jwtBytes = New-Object byte[] 32
$rng.GetBytes($dbBytes)
$rng.GetBytes($jwtBytes)
$rng.Dispose()
$dbPassword = [BitConverter]::ToString($dbBytes).Replace('-', '').ToLowerInvariant()
$jwtKey = [Convert]::ToBase64String($jwtBytes)
@"
POSTGRES_PASSWORD=$dbPassword
DATABASE_URL=postgres://roadmap_dev:${dbPassword}@localhost:5432/roadmap_platform?sslmode=disable
TEST_DATABASE_URL=postgres://roadmap_dev:${dbPassword}@localhost:5432/roadmap_test?sslmode=disable
GOOGLE_CLIENT_ID=replace-with-your-client-id
GOOGLE_CLIENT_SECRET=replace-with-your-client-secret
GOOGLE_REDIRECT_URL=http://localhost:8081/api/v1/auth/google/callback
JWT_SECRET=$jwtKey
FRONTEND_URL=http://localhost:3000
APP_ENV=development
COOKIE_SAMESITE=Lax
PORT=8081
"@ | Set-Content -LiteralPath .env -Encoding ascii
```

Replace the two Google OAuth placeholders with your own credentials. Keep `.env` private and use unquoted `NAME=value` entries. The local database URLs use the generated hexadecimal password, which needs no URL encoding. URL-encode special characters if using another password. The `sslmode=disable` setting is for the local development database.

Load the environment into the current PowerShell session whenever starting the backend manually.

```powershell
Get-Content -LiteralPath .env | Where-Object { $_ -match '^[A-Za-z_][A-Za-z0-9_]*=' } | ForEach-Object {
    $entry = $_ -split '=', 2
    [Environment]::SetEnvironmentVariable($entry[0], $entry[1], 'Process')
}
```

### Start PostgreSQL and apply migrations

```powershell
docker compose up -d db
docker compose exec db pg_isready -U roadmap_dev -d roadmap_platform
```

Wait until PostgreSQL accepts connections. The Compose service creates `roadmap_platform` on first initialization. Create the dedicated integration-test database once on a fresh installation.

```powershell
docker compose exec db createdb -U roadmap_dev roadmap_test
```

Apply the version-controlled migrations to both databases. Goose reads its connection string from the environment so credentials stay out of command arguments.

```powershell
$env:GOOSE_DRIVER = 'postgres'
$env:GOOSE_DBSTRING = $env:DATABASE_URL
goose -env none -dir migrations up
goose -env none -dir migrations status

$env:GOOSE_DBSTRING = $env:TEST_DATABASE_URL
goose -env none -dir migrations up
goose -env none -dir migrations status
```

Both databases must have all eight migrations applied. Use `roadmap_test` exclusively for integration tests. Preserve existing database volumes and use `goose up` for subsequent schema changes.

### Run and verify the backend

```powershell
go build ./...
go vet ./...
./test.ps1
go run ./cmd/api
```

In another terminal, check `Invoke-RestMethod http://localhost:8081/health`. It should return `status: ok`. Live Google sign-in requires valid OAuth credentials and network access. Air is optional for live reload and reads `backend/.env` through the existing `.air.toml` configuration.

## Frontend setup

Install pnpm 10. It downloads the Node.js version pinned in `frontend/pnpm-workspace.yaml` and uses it for this project. From the repository root:

```powershell
cd frontend
Copy-Item .env.example .env.local
pnpm install --frozen-lockfile
pnpm dev
```

In `.env.local`, use the same port as `PORT` in `backend/.env`.

Open `http://localhost:3000`. After changing `docs/api/openapi.yaml`, run `pnpm api:types`. Run `pnpm check` before committing. It checks that the API types are up to date, then runs lint, type checks, tests and a production build. The build downloads the fonts from Google, so it needs network access.

## Backend authentication configuration

Run the API from `backend/` using the environment variables below. Air reads `backend/.env` for local development. Keep credentials in environment variables.

| Variable | Description |
| --- | --- |
| `PORT` | API port, default `8081`. |
| `DATABASE_URL` | PostgreSQL connection string. |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google OAuth application credentials. |
| `GOOGLE_REDIRECT_URL` | Register the backend callback URL with Google, for example `http://localhost:8081/api/v1/auth/google/callback`. |
| `JWT_SECRET` | Base64-encoded random signing key of at least 32 bytes. |
| `FRONTEND_URL` | Trusted frontend Home URL and source of the allowed browser origin. Default `http://localhost:3000`. |
| `APP_ENV` | `development` (default) or `production`. Production requires HTTPS frontend and callback URLs and sets Secure cookies. HTTP is permitted for loopback development URLs only. |
| `COOKIE_SAMESITE` | `Lax` (default) for same-site applications or `None` for separate-site HTTPS deployment. OAuth state always uses Lax. |
| `TEST_DATABASE_URL` | Dedicated `roadmap_test` database connection string for integration tests. |

### Browser integration

- Navigate the browser to `GET /api/v1/auth/google` for sign-in. Google returns to the backend callback, which sets the HttpOnly access and refresh cookies and redirects to `FRONTEND_URL`. If sign-in is cancelled or fails, it redirects there with `?auth_error=cancelled` or `?auth_error=failed` instead.
- Send API requests with `credentials: "include"`. Every API mutation must originate from the configured frontend origin. For local development use the same hostname, for example `localhost`, across the frontend and backend.
- `GET /api/v1/auth/me` returns the current account. On access-token expiration, call `POST /api/v1/auth/refresh`. A successful refresh returns HTTP 204 and rotates both cookies. Coordinate refresh requests, including across browser tabs where possible, because reusing a consumed refresh token revokes the session.
- `POST /api/v1/auth/logout` revokes the session and clears both cookies. The refresh cookie works after access-token expiration. Successful logout returns HTTP 204.
- Non-browser API clients must explicitly provide `Origin` equal to the configured frontend origin on state-changing requests. Missing or untrusted origins return HTTP 403.
- Host the frontend and API on the same site over HTTPS where possible. Cross-site `COOKIE_SAMESITE=None` requires HTTPS, and browser third-party cookie policies may still block authentication.

API request bodies are limited to 4 MiB (4194304 bytes). Larger requests return HTTP 413 with the JSON error code `PAYLOAD_TOO_LARGE`.

## Documentation

- [Project Definition](docs/project-definition.md)
