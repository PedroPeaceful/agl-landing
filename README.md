# Landing Pages — Movimento Associativo / Canideos first slice

One SvelteKit + Svelte 5 app on Cloudflare Workers, containing the Landing Pages solution with three vertical groups:
`licenca-animal`, `movimento-associativo` and `concursos-publicos`.

This first slice implements the **Canideos pet-registration page**:

```
/licenca-animal/{guid}/pedido
```

The scope, URLs and 1-1 fidelity decisions come from [PLAN.html](../../docs/target/landing-page/PLAN.html) and
[IMPLEMENTATION-PLAN.md](../../docs/target/landing-page/IMPLEMENTATION-PLAN.md).

## Start locally

Requires Node 24+ and pnpm 11.25.0.

```sh
pnpm install --frozen-lockfile
pnpm setup
pnpm dev
```

Or from the workspace root: `pnpm dev:landing`.

`pnpm setup` creates a local-only `.dev.vars` (never committed) with `CREATIO_MODE=fixture` and
`TURNSTILE_BYPASS=true`; no Cloudflare account, database or bucket is provisioned.

In fixture mode the only valid organisation is:

- GUID `557bb62a-a037-4bc6-9f7f-5ac11a2f7094` — **Câmara Municipal do Barreiro**
- Test requester e-mail: `pedro.isidoro@peaceful-evolution.com`
- Lookups: fixture species/breed/sex lists in `src/lib/server/creatio/fixtures.ts`

Open the clean static URL directly:

```
http://127.0.0.1:5173/licenca-animal/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/pedido
```

The legacy URL `/LandingPage?OrganizationId=557bb62a-a037-4bc6-9f7f-5ac11a2f7094&ScreenName=CANIDEOS_PETCREATE`
also 301s to it.

### Fixture vs live Creatio

| Variable | Purpose |
| --- | --- |
| `CREATIO_MODE` | `fixture` (default in development) or `live` |
| `CREATIO_DATA_URL` | Creatio data host, no trailing slash (live) |
| `CREATIO_AUTH_URL` | Creatio OAuth host, no trailing slash (live) |
| `CREATIO_TOKEN_PATH` | Exact OAuth token path from the REST definition (live) |
| `CREATIO_CLIENT_ID`, `CREATIO_CLIENT_SECRET` | Creatio OAuth client-credentials pair (live) |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile keys when not bypassed |
| `TURNSTILE_BYPASS` | Local-only backdoor; default `false`, `.dev.vars` sets `true` for fixture dev |

In live mode the gateway uses `@fullcalendar`-free direct calls: OAuth token mint/cache, OData reads with
structured parameters, `RunProcess` for `UsrPetGetOrganizationName` / `UsrPetCreateWithLicence`, and
`FileApiService/UploadFile` with `Content-Range` for the vaccination certificate.

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm setup` | Create local `.dev.vars`, generate Worker types |
| `pnpm dev` | Vite dev server on 127.0.0.1:5173 |
| `pnpm dev:hosted` | Guarded hosted workspace preview (`docs/hosted-preview.md`) |
| `pnpm check` | Type check |
| `pnpm test` | Unit tests (validation, clean URLs + legacy mapping, gateway contract) |
| `pnpm test:e2e` | Playwright tests for the Canideos page |
| `pnpm build` | Build the Cloudflare Worker bundle |
| `pnpm validate` | `check` + `test` + `build` |

## Notes

- No database, no R2 bucket, no outbox: writes go directly to Creatio; failures redirect to `/erro`.
- Public URLs are clean static paths (`/licenca-animal/{guid}/pedido`); the organisation GUID is verified against Creatio on each request. The legacy compatibility route 301s to the clean path.
- Turnstile is verified server-side on writes; bypass is configuration only.
- Live Creatio validation still needs the colleague's credentials and the exact token path (the harvest redacted it).
