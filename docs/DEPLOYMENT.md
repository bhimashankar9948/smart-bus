# Deployment

## Docker Compose
1. Create a `.env` next to `docker-compose.yml` with a strong secret:
   `JWT_SECRET=$(node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")`
2. `docker compose up -d --build`
3. Open http://localhost:3000. API health: http://localhost:5000/api/health/ready

The backend refuses to start in production without `JWT_SECRET` (16+ characters).
SQLite data lives in the `backend-data` volume (`/app/data/prod.db`). Back it up with `docker run --rm -v smart-bus_backend-data:/d -v $PWD:/b alpine tar czf /b/data.tgz /d`.

## Before real use
- Demo accounts and their shared password are seeded on first start. Change or delete them (admin can add accounts only via the database today).
- All bus positions and crowd levels are simulated. Nothing here is connected to real GPS or ticketing hardware.
- Put the stack behind HTTPS (a reverse proxy or your host's TLS) and set `ALLOWED_ORIGINS` to your real domain.

## Troubleshooting
- `JWT_SECRET must be set`: provide the variable in `.env`.
- Frontend loads but shows "Could not reach the server": check `docker compose ps` and the backend health check.
- Map tiles blank: the browser needs access to tile.openstreetmap.org.
