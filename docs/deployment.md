# Deployment notes — Landing Pages

Deployment is **not authorised by building the app**. Do not provision Cloudflare resources or deploy without an
explicit instruction for this app.

## Cloudflare configuration

Wrangler config: `wrangler.jsonc` (Worker `agl-landing-pages`, static assets, no D1/R2 bindings).
Pushes to `main` trigger a build under Workers & Pages → `agl-landing-pages` → Builds.

Production vars (set per environment by AGL operations):

- `TURNSTILE_SITE_KEY=<site key>`
- `PAMA_ACCEPTED_STATUS_GUID=<published annual-plan status GUID(s) for this Creatio environment>` (one GUID or a
  comma-separated list; the calendar publishes activities whose plan status matches any of them, and the
  association dropdown lists only those plans). The plan default `8e2962c8-a919-46cf-a7fd-0c29c5e531c7` is
  "Aprovado"; the current Dev tenant uses `9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3` = "Revisto" and `wrangler.jsonc`
  sets that Dev value for the Dev-connected Workers Builds deployment. A production Creatio environment must set
  its own approved status GUID(s) (typically "Aprovado" `8e2962c8-a919-46cf-a7fd-0c29c5e531c7`). Keep this list to
  the statuses that are safe to publish. Values are trimmed and surrounding quotes are stripped; the OData filter
  always emits bare unquoted GUIDs.
- `PTP_DRAFT_STATUS_GUID`, `PTP_PUBLISHED_STATUS_GUID` (defaults match Dev: Em Preparação / Publicado)
- `PTP_STATUS_COLOR_CODES`, `PTP_CATEGORY_COLOR_CODES` (`guid:colourName;` maps; defaults match Dev site properties)

Required Worker secrets (set on the Worker, never in git):

- `CREATIO_MODE=live`
- `CREATIO_DATA_URL=https://<creatio-data-host>`
- `CREATIO_AUTH_URL=https://<creatio-oauth-host>`
- `CREATIO_TOKEN_PATH=<path from REST definition, e.g. /connect/token>`
- `CREATIO_CLIENT_ID`
- `CREATIO_CLIENT_SECRET`
- `TURNSTILE_BYPASS=false`
- `TURNSTILE_SECRET_KEY`

`TURNSTILE_BYPASS=true` is a deliberate backdoor for a catastrophic Turnstile outage or development tests; it is
never accepted from the client and must remain `false` in production by default.

## Local-only state

`.dev.vars` (gitignored) holds the local fixture configuration and signing secret. No database, bucket or
migration exists for this Worker.
