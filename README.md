# Landing Pages — Canideos, PAMA & PTP tenders

One SvelteKit + Svelte 5 app on Cloudflare Workers, containing the Landing Pages solution with three vertical groups:
`licenca-animal`, `movimento-associativo` and `concursos-publicos`.

Implemented pages:

```
/licenca-animal/{guid}/pedido                         Canideos pet registration
/movimento-associativo/{guid}/plano-anual             PAMA annual activity plan (two-step wizard)
/movimento-associativo/{guid}/pedido-extraordinario   PAMA ad-hoc support request
/movimento-associativo/{guid}/calendario-actividades  PAMA public activities calendar
/concursos-publicos/{guid}/concursos               PTP public tender catalogue
/concursos-publicos/{guid}/concursos/{id}          PTP tender detail and bid submission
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

Open the clean static URLs directly:

```
http://127.0.0.1:5173/licenca-animal/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/pedido
http://127.0.0.1:5173/movimento-associativo/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/plano-anual
http://127.0.0.1:5173/movimento-associativo/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/pedido-extraordinario
http://127.0.0.1:5173/movimento-associativo/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/calendario-actividades
http://127.0.0.1:5173/concursos-publicos/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/concursos
http://127.0.0.1:5173/concursos-publicos/557bb62a-a037-4bc6-9f7f-5ac11a2f7094/concursos/11111111-1111-4111-8111-000000000011
```

The legacy URLs (`ScreenName=CANIDEOS_PETCREATE` / `PAMA_ACTIVITIES` / `PAMA_ADHOCREQUEST` /
`PAMA_CALENDARVIEW` / `PTP_TENDERS` / `PTP_TENDER`) 301 to those clean paths; `PTP_TENDER` maps `ItemId` to the
nested tender detail path. In fixture mode tender `11111111-1111-4111-8111-000000000011` is published with two
required documents, `…000000000007` is expired and `…000000000010` is in analysis (no bid form).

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
| `PAMA_ACCEPTED_STATUS_GUID` | The only plan statuses the public calendar publishes, as one GUID or a comma-separated list. Drives both the activity query and the association dropdown. `wrangler.jsonc` currently sets the Dev tenant's accepted status `9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3` = "Revisto"; a production Creatio environment using "Aprovado" sets `8e2962c8-a919-46cf-a7fd-0c29c5e531c7` (or its approved list). Quoted env values are stripped before validation; GUIDs are sent unquoted to OData. |
| `PTP_DRAFT_STATUS_GUID` | Tender status excluded from the public catalogue (default `7e64ae73-ce3e-4024-a74e-82bcc1bad04b` = "Em Preparação") |
| `PTP_PUBLISHED_STATUS_GUID` | Published tender status used by the detail/bid guard (`65f01e85-69cb-43be-84c6-11016615cc83`) |
| `PTP_STATUS_COLOR_CODES` / `PTP_CATEGORY_COLOR_CODES` | `guid:colourName;` badge colour maps from the OutSystems site properties (defaults match Dev) |

In live mode the gateway uses direct calls: OAuth token mint/cache, OData reads with structured parameters,
`RunProcess` for `UsrPetGetOrganizationName` / `UsrPetCreateWithLicence` / `UsrPAMAGetOrganizationName` /
`UsrPAMACreateAnnualPlanAndActivities` / `UsrPAMACreateAdhocRequest` / `Usr_PTP_CreateTenderResponse` /
`Usr_PTP_UpdateTenderSubmissionFile`, OData reads of `UsrAnnualPlanActivity` expanded to `UsrParentPlan` for the
calendar, `UsrPublicTenderProcurement` expanded to status/category plus `UsrTenderSubmissionRequiredFiles` for the
PTP catalogue and detail, and `FileApiService/UploadFile` with `Content-Range` for vaccination certificates,
annual-plan attachments and required tender-document files (`UsrVaccinationRecordFile`, `UsrAnnualPlanFile`,
`UsrTenderSubmissionFile`).

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm setup` | Create local `.dev.vars` (fixture mode) |
| `pnpm dev` | Vite dev server on 127.0.0.1:5173 |
| `pnpm dev:hosted` | Guarded hosted workspace preview (`docs/hosted-preview.md`) |
| `pnpm check` | Type check |
| `pnpm test` | Unit tests (Canideos + PAMA validation, calendar colours/window, PTP colours/paging/bid rules/server validation, clean URLs + legacy mapping, gateway contract) |
| `pnpm test:e2e` | Playwright tests for Canideos, PAMA annual plan, ad-hoc request, public calendar, PTP tender catalogue and tender detail/bid |
| `pnpm build` | Build the Cloudflare Worker bundle |
| `pnpm validate` | `check` + `test` + `build` |

## Notes

- No database, no R2 bucket, no outbox: writes go directly to Creatio; failures redirect to `/erro`.
- The shared Creatio error page (`/erro`) uses the common header band + card layout, generic Portuguese copy
  (“Ocorreu um erro. Por favor, tente novamente mais tarde.”), a validated UUID failure reference (`Referência: …`),
  a safe same-origin “Tentar novamente” link (falling back to browser back) and no form, stack trace, internal
  detail or Creatio call. The error page makes no Creatio call; the reference matches the structured server log.
- Public URLs are clean static paths; the organisation GUID is resolved against Creatio on each request.
- All validation messages are Portuguese (as requested on the Canideos review), including PAMA annual plan
  and ad-hoc rules; section heading icons use the same dark aligned treatment as Canideos.
- PAMA attachments are optional (up to 5 files, 5 MB each, PDF/PNG/JPG/DOCX) and are forwarded directly to
  `UsrAnnualPlanFile` after the plan is created — no local staging or outbox.
- Turnstile is verified server-side on writes; bypass is configuration only.
- The test requester e-mail is `pedro.isidoro@peaceful-evolution.com` in fixtures and e2e tests.
