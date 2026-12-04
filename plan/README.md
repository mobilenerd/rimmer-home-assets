# TIC Plan (ticadeedoodah.co.uk/plan)

To-do list for the 2027 TIC circle that generates a Gantt chart. Every task is tagged to a TIC step (1 to 10) and to a Circle Evaluation Form criterion, with an owner, contributors and an evidence link, so the plan builds the evidence the judges score.

- **Tasks**: grouped by TIC step, the current step opens first. Tap the circle to mark a task done, tap the task to edit.
- **Gantt**: generated from the tasks' start and due dates. Week or month view, today line, gate submissions as diamonds. Print gives an A3 landscape chart for the storyboard.
- **Scorecard**: the 10 evaluation criteria with weightings (135 points), linked tasks, evidence count and a member contribution table.
- Seeded with 32 tasks across the 10 steps, including the three gate submissions (Circle Registration, Theme Registration, Proposed Improvement form). Only 4 January 2027 is a confirmed date; the rest are estimates to adjust once the TIC Coach confirms deadlines.

## Logins and roles

People sign in with their **Nextcloud username and password** from team.ticadeedoodah.co.uk. The app checks the password with Nextcloud once and keeps its own session cookie for 30 days. No passwords are stored.

| Role | Who | Can |
|---|---|---|
| admin | usernames in `PLAN_ADMINS` (Barry) | everything, plus set the current TIC step |
| viewer | usernames in `PLAN_VIEWERS` (coach) | read only, enforced on the server |
| member | any other Nextcloud user (or only those in `PLAN_ALLOWED`) | add, edit, delete tasks |

If someone uses two-factor authentication in Nextcloud, they sign in with an app password (Nextcloud: Personal settings, Security, Create new app password).

Optional local accounts, without Nextcloud: `docker exec -it tic-plan node server.js set-password <username> [Display name]`.

## Install on Unraid

1. Copy this `plan` folder to the server, for example `/mnt/user/appdata/tic-plan-src`.
2. Edit `docker-compose.yml`: the Nextcloud usernames for `PLAN_ADMINS` and `PLAN_VIEWERS`, and a free LAN port (default `8095`).
3. Build and start: `cd /mnt/user/appdata/tic-plan-src && docker compose up -d --build`.
4. Check it: `curl http://<unraid-ip>:8095/healthz` returns `ok`.

Data lives in `/mnt/user/appdata/tic-plan/plan.db` (SQLite). Back up that folder with the rest of appdata.

## Reverse proxy (Nginx)

The app serves everything under `/plan/`, so it can sit on the existing ticadeedoodah.co.uk host without touching any other path. The `.ics` calendar URLs, Home and TIC Timer are unchanged.

### Nginx Proxy Manager

Open the existing `ticadeedoodah.co.uk` proxy host, **Custom locations**, **Add location**:

- Location: `/plan`
- Scheme `http`, Forward hostname/IP: the Unraid IP, Forward port: `8095`
- In the location's gear (advanced) box:

```nginx
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
```

Leave the forward path empty so `/plan/...` is passed through unchanged. Save. SSL stays as it is on the host.

### Plain Nginx

Inside the existing `server { ... }` block for ticadeedoodah.co.uk (HTTPS):

```nginx
location /plan/ {
    proxy_pass http://127.0.0.1:8095;     # no trailing slash: keeps the /plan prefix
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
location = /plan { return 301 /plan/; }
```

Then `nginx -t && nginx -s reload`.

The session cookie is marked `Secure`, so the app must be reached over HTTPS. For a test over plain HTTP on the LAN, set `COOKIE_SECURE=false`.

## Settings

| Variable | Default | Purpose |
|---|---|---|
| `NEXTCLOUD_URL` | none | Nextcloud base URL used to check passwords |
| `PLAN_ADMINS` | none | Admin usernames, comma separated |
| `PLAN_VIEWERS` | none | Read-only usernames |
| `PLAN_ALLOWED` | any | Restrict sign-in to these usernames |
| `BASE_PATH` | `/plan` | URL prefix |
| `SESSION_DAYS` | `30` | How long a sign-in lasts |
| `COOKIE_SECURE` | `true` | Set `false` only for HTTP testing |

## Run without Docker

Node 22.13 or newer, no npm packages needed:

```sh
NEXTCLOUD_URL=https://team.ticadeedoodah.co.uk PLAN_ADMINS=barry COOKIE_SECURE=false node --no-warnings server.js
# open http://localhost:8080/plan/
```
