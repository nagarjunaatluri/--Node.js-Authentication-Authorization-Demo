# Node.js Authentication & Authorization Demo (macOS)

A local full-stack demonstration of registration, login, JWT authentication, RBAC, resource ownership, role changes, and stale-token authorization.

## Requirements

- macOS
- Node.js 20 LTS or newer
- npm (included with Node.js)

Check:
```bash
node -v
npm -v
```

## 1. Install and run

Unzip the project, open Terminal, and enter the project directory:
```bash
cd node-authz-mac-demo
npm install
npm start
```
Open http://localhost:3000

The app creates `data/db.json` automatically on first run. It uses a simple JSON-backed local store to keep the demo easy to run without installing a database. For a production system, replace this with PostgreSQL or another managed database.

## 2. Seed accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@example.com | Admin123! |
| Manager | manager@example.com | Manager123! |
| Employee | employee@example.com | Employee123! |

These credentials are for local demonstration only.

## 3. Demonstrate the baseline

The default mode is `jwt-only`.

1. Sign in as `manager@example.com`.
2. Click **GET users**. Expect HTTP 200.
3. Keep this browser session/token active.
4. In another browser profile or private window, sign in as `admin@example.com`.
5. Change `u-manager` to `EMPLOYEE`.
6. Return to the manager's original session and click **GET users** again.
7. In `jwt-only` mode, the old signed token still contains `MANAGER`, so the request will still be allowed. This demonstrates the stale-role weakness.

Important: use a separate browser profile/private window for the second user so the two tokens do not overwrite each other. Alternatively, use the API commands below.

## 4. Demonstrate the improved mode

Stop the server with Ctrl+C. Start it in DB-backed mode:
```bash
AUTHZ_MODE=db-backed npm start
```
On macOS zsh, this command sets the environment variable for that process.

If you changed the seeded roles during the previous run, reset them:
```bash
npm run reset
```
Restart in DB-backed mode if needed. Repeat the same scenario:

1. Sign in as Manager and retain the original token.
2. Sign in as Admin in another browser profile.
3. Demote the Manager to Employee.
4. Reuse the Manager's original token to call **GET users**.
5. Expect HTTP 403. The token is cryptographically valid, but the database says the user's current role is EMPLOYEE.

## 5. Run automated tests

```bash
npm test
```
The tests demonstrate the JWT-only stale-role weakness and the DB-backed authorization behavior, plus missing-token and ownership checks.

## 6. API quick reference

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | Authenticated |
| POST | `/api/auth/logout` | Authenticated |
| GET | `/api/admin/secret` | Admin |
| GET | `/api/users` | Admin, Manager |
| GET | `/api/users/:id` | Admin, Manager, own Employee profile |
| PATCH | `/api/users/:id/role` | Admin |
| PATCH | `/api/users/:id/active` | Admin |
| GET | `/api/admin/audit` | Admin |

All protected endpoints use `Authorization: Bearer <token>`.

## 7. API-driven demo (optional)

Start the server, then in Terminal:
```bash
# Admin login
curl -s -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@example.com","password":"Admin123!"}'
```
Copy `accessToken` from the response into `ADMIN_TOKEN`. Login as manager and copy that token into `MANAGER_TOKEN`.

```bash
ADMIN_TOKEN='paste-admin-token'
MANAGER_TOKEN='paste-manager-token'

# Manager can list users before demotion
curl -i http://localhost:3000/api/users \
  -H "Authorization: Bearer $MANAGER_TOKEN"

# Admin demotes the manager
curl -i -X PATCH http://localhost:3000/api/users/u-manager/role \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"role":"EMPLOYEE"}'

# Reuse the same manager token
curl -i http://localhost:3000/api/users \
  -H "Authorization: Bearer $MANAGER_TOKEN"
```
Expected result: JWT-only mode returns 200 after demotion; DB-backed mode returns 403 after demotion.

## 8. Suggested 12–15 minute recording

1. (0–2 min) Explain the user roles, threat model, and starter project.
2. (2–5 min) Walk through login, bcrypt hashing, JWT signing, and authentication middleware.
3. (5–8 min) Run JWT-only mode; log in as Manager, demote that account as Admin, reuse the old token, and show that access remains.
4. (8–11 min) Restart in DB-backed mode and repeat; show the same old token now receives 403.
5. (11–13 min) Run `npm test` and explain the assertions.
6. (13–15 min) Discuss the latency/security trade-off and production hardening.

## 9. Important engineering notes / limitations

This is a focused local engineering demo, not a production-ready identity platform.

- The local data store is JSON-backed, not a concurrent production database.
- The browser stores the demo bearer token in `sessionStorage` for ease of demonstration. Production browser apps should consider secure HttpOnly cookies with CSRF defenses or a carefully designed BFF pattern.
- Logout currently clears the browser token; it does not revoke a copied JWT server-side.
- The `db-backed` mode checks the current account and role on each request, but does not yet compare the `authzVersion` claim. This is intentional for the role-freshness demonstration.
- For production, implement refresh-token rotation, server-side session/token revocation, robust audit logging, schema validation, CSRF protections where cookies are used, database transactions, structured logging, secrets management, and comprehensive security testing.
- The project generates a temporary random JWT secret if `JWT_SECRET` is not supplied. For a stable demo, set a fixed secret in the shell before starting both modes.

## 10. Reset the demo

```bash
npm run reset
```
This restores the three seed accounts and clears audit history.
