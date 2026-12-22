# LabSphere Equipment Booking

[Open the live demo](https://labsphere-booking-ij.bonny-plume-4618.chatgpt.site/)

A researcher requests an instrument, a manager reviews training and reservations, and a technician schedules maintenance. Both the shared installation and the hosted demo use the Angular interface.

## Run the shared installation

Install Docker with Compose. From this repository root, run the following in a POSIX shell (Git Bash or WSL also work) to create local credentials and start the app. If you already have a .env file, use your existing passwords.

```sh
if [ ! -e .env ]; then
  (umask 077; for key in LAB_DB_PASSWORD LAB_RESEARCHER_PASSWORD LAB_MANAGER_PASSWORD LAB_TECHNICIAN_PASSWORD; do
    printf '%s=%s\n' "$key" "$(openssl rand -hex 24)"
  done > .env)
fi
docker compose up --build -d
docker compose logs -f app
```

Open http://localhost:8080. Each role uses its matching password from the local .env file. Inventory and upcoming approved slots are visible to guests. PostgreSQL stores equipment, training records and reservations in the bookings volume. Use `docker compose down` to stop the app and retain its data. To host this version on a server, run the same commands with persistent Docker storage, set LAB_HTTPS=true in .env, and route your HTTPS reverse proxy to 127.0.0.1:8080.

## Walk through a reservation

Use **Cmd/Ctrl+K** or the search button to find an instrument, review requests or change roles in the demo. Times use the browser’s local time zone. Training expiry dates use UTC.

1. Sign in as researcher, choose the fluorescence microscope, select a future interval and enter a purpose. The fixture includes training for this instrument.
2. Switch to manager. In the shared installation, sign out and sign in with the manager password. Approve the request. Approval requires training valid through the end of the booking and a slot free of other approved reservations. Adjacent slots can be approved. To try another instrument, use **Researcher training** first.
3. Switch to technician and take the instrument out of service. This cancels its pending and approved reservations that have not ended. Return it to service to accept new requests.

The Docker installation uses Java 21, Spring Boot, Flyway and PostgreSQL with one named training record and one login per role. Concurrent approvals lock the relevant instrument before checking for overlaps.

## Hosted portfolio edition

The hosted edition uses the same Angular application with a Worker and D1 persistence. Each browser gets a separate demo workspace lasting 30 days. Select any role without a password to try a workflow. Role switching affects only that workspace. Updates use version-checked writes to prevent competing approvals from being committed against stale state. Clearing the workspace cookie starts a new demo.

The desk suggests a free hour starting from 9 am tomorrow and checks both pending and approved requests. The server checks training and conflicts again during approval.

Build the hosted edition with Node 22.12+ and run the scheduling and Worker tests.

```sh
(cd frontend && npm ci && npm run build && node --experimental-strip-types --test schedule.test.mjs)
(cd hosting-worker && npm ci && npm test && npm run build)
```

The generated Worker entry point is hosting-worker/dist/server/index.js. Bind a D1 database as DB and apply the checked-in migration in hosting-worker/drizzle before routing requests. The compiled Angular assets are included in the Worker.
