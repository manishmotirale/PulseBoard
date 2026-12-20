# PulseBoard REST API Reference

All endpoints are mounted under `/api` and return JSON.

## Standard Response Envelopes

### Success

```json
{
  "success": true,
  "data": {},
  "meta": {
    "page": 1,
    "limit": 10,
    "total": 24,
    "totalPages": 3
  }
}
```

_(`meta` is included on paginated list endpoints.)_

### Error

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "url", "message": "Target URL must be a valid URL" }]
  }
}
```

_(Stack traces appear **only** when `NODE_ENV=development` on unexpected `500` errors.)_

## Authentication, Rate Limits & Ownership

- **Header:** `Authorization: Bearer <jwt>` on all protected routes.
- **Public routes:** `GET /api/health`, `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/status/:userId`.
- **Rate limits:** General API: `100 req / 15 min` (`RATE_LIMIT_MAX`). Auth routes (`/register`, `/login`): `10 req / 15 min` (`AUTH_RATE_LIMIT_MAX`). Exceeding returns `429 RATE_LIMITED`.
- **Tenant isolation:** Every query scopes by `{ owner: req.user.id }`. Accessing another user's monitor or incident returns **`404 NOT_FOUND`** (never `403`) to avoid leaking resource existence.

## Endpoint Matrix

| Group         | Method & Path                          | Auth               | Query / Body Parameters                                                        | Success                                                                 | Common Errors                            |
| ------------- | -------------------------------------- | ------------------ | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | ---------------------------------------- |
| **Health**    | `GET /api/health`                      | Public             | —                                                                              | `200` (`status`, `db.state`, `uptimeSeconds`, `version`)                | —                                        |
| **Auth**      | `POST /api/auth/register`              | Public (strict RL) | `{ name, email, password }`                                                    | `201` (`user`, `token`)                                                 | `400`, `409`, `422`, `429`               |
| **Auth**      | `POST /api/auth/login`                 | Public (strict RL) | `{ email, password }`                                                          | `200` (`user`, `token`)                                                 | `400`, `401`, `422`, `429`               |
| **Auth**      | `GET /api/auth/me`                     | Bearer             | —                                                                              | `200` (`user`)                                                          | `401`                                    |
| **Dashboard** | `GET /api/dashboard/summary`           | Bearer             | —                                                                              | `200` (`counts`, `incidents`, `last24h`, `monitors`, `activeIncidents`) | `401`                                    |
| **Monitors**  | `GET /api/monitors`                    | Bearer             | `?page&limit&search&status&sort`                                               | `200` (`monitors[]`, `meta`)                                            | `401`, `422`                             |
| **Monitors**  | `POST /api/monitors`                   | Bearer             | `{ name, url, method?, intervalMinutes?, expectedStatus?, timeoutMs?, tags? }` | `201` (`monitor`)                                                       | `400` (`SSRF_BLOCKED`), `401`, `422`     |
| **Monitors**  | `GET /api/monitors/:id`                | Bearer             | `:id` (24-hex ObjectId)                                                        | `200` (`monitor`)                                                       | `400`, `401`, `404`                      |
| **Monitors**  | `PATCH /api/monitors/:id`              | Bearer             | Partial monitor fields (min 1 key)                                             | `200` (`monitor`)                                                       | `400`, `401`, `404`, `422`               |
| **Monitors**  | `DELETE /api/monitors/:id`             | Bearer             | `:id` (cascades `Check` & `Incident` deletes)                                  | `200` (`deletedId`, `deletedChecksCount`, `deletedIncidentsCount`)      | `400`, `401`, `404`                      |
| **Monitors**  | `POST /api/monitors/:id/pause`         | Bearer             | `:id`                                                                          | `200` (`monitor`)                                                       | `400`, `401`, `404`                      |
| **Monitors**  | `POST /api/monitors/:id/resume`        | Bearer             | `:id`                                                                          | `200` (`monitor`)                                                       | `400`, `401`, `404`                      |
| **Monitors**  | `POST /api/monitors/:id/check`         | Bearer             | `:id` (triggers immediate probe + incident evaluation)                         | `200` (`monitor`, `check`)                                              | `400`, `401`, `404`                      |
| **Monitors**  | `GET /api/monitors/:id/checks`         | Bearer             | `?page&limit&status&range` (`24h\|7d\|30d`)                                    | `200` (`checks[]`, `meta`)                                              | `400`, `401`, `404`, `422`               |
| **Monitors**  | `GET /api/monitors/:id/checks/export`  | Bearer             | `?range=24h\|7d\|30d&status=up\|down`                                          | `200` (`text/csv` attachment download)                                  | `400`, `401`, `404`, `422`               |
| **Monitors**  | `GET /api/monitors/:id/stats`          | Bearer             | `?range=24h\|7d\|30d`                                                          | `200` (`summary`, `series[]`)                                           | `400`, `401`, `404`, `422`               |
| **Incidents** | `GET /api/incidents`                   | Bearer             | `?page&limit&status&monitorId`                                                 | `200` (`incidents[]`, `meta`)                                           | `401`, `404`, `422`                      |
| **Incidents** | `GET /api/incidents/:id`               | Bearer             | `:id`                                                                          | `200` (`incident` with populated `monitor`)                             | `400`, `401`, `404`                      |
| **Incidents** | `PATCH /api/incidents/:id/acknowledge` | Bearer             | `:id`                                                                          | `200` (`incident`)                                                      | `400`, `401`, `404`, `409` (if resolved) |
| **Incidents** | `PATCH /api/incidents/:id/resolve`     | Bearer             | `:id`                                                                          | `200` (`incident`)                                                      | `400`, `401`, `404`                      |
| **Incidents** | `POST /api/incidents/:id/notes`        | Bearer             | `{ text }` (1–1000 chars)                                                      | `201` (`incident`)                                                      | `400`, `401`, `404`, `422`               |
| **Status**    | `GET /api/status/:userId`              | Public             | `:userId` (24-hex ObjectId)                                                    | `200` (sanitized `workspace`, `overallStatus`, `services[]`, incidents) | `400`, `404`                             |

## Error Code Glossary

| Code                   | HTTP  | Meaning                                                                                                                   |
| ---------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------- |
| `BAD_REQUEST`          | `400` | Malformed JSON body or invalid URL parameter (e.g. invalid ObjectId).                                                     |
| `SSRF_BLOCKED`         | `400` | Target URL blocked by SSRF guard (non-HTTP(S), credentials, or private/metadata host when `ALLOW_PRIVATE_TARGETS=false`). |
| `UNAUTHORIZED`         | `401` | Missing, malformed, or invalid JWT bearer token or credentials.                                                           |
| `TOKEN_EXPIRED`        | `401` | Valid JWT whose `exp` timestamp has passed.                                                                               |
| `NOT_FOUND`            | `404` | Route does not exist, or resource does not exist / belongs to another user.                                               |
| `CONFLICT`             | `409` | Duplicate email, concurrent active incident (`E11000`), or invalid transition (acknowledging a resolved incident).        |
| `VALIDATION_ERROR`     | `422` | Request body or query failed Zod or Mongoose schema validation.                                                           |
| `RATE_LIMITED`         | `429` | Client IP exceeded the configured request window limit.                                                                   |
| `CORS_NOT_ALLOWED`     | `400` | Request `Origin` header is not permitted by CORS policy (`CORS_ORIGINS` or same-origin host match).                       |
| `INTERNAL_ERROR`       | `500` | Unexpected server error; message is sanitized in non-dev environments.                                                    |
| `SERVER_CONFIG_ERROR`  | `500` | Missing or invalid server environment variables (`MONGODB_URI`, `JWT_SECRET`) on serverless boot (`api/index.js`).        |
| `DATABASE_UNAVAILABLE` | `503` | MongoDB cluster could not be reached during serverless initialization (`api/index.js`).                                   |

> A runnable REST Client collection covering all 22 endpoints is available in [requests.http](../requests.http).
