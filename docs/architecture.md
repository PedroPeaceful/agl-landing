# Architecture — Landing Pages

## Scope of this slice

One SvelteKit app on one Cloudflare Worker (`agl-landing`) with three vertical groups. Implemented routes:

- `/licenca-animal/[guid]/pedido` — Canideos pet registration (`src/routes/licenca-animal/[guid]/pedido/`)
- `/movimento-associativo/[guid]/plano-anual` — PAMA annual activity plan two-step wizard
  (`src/routes/movimento-associativo/[guid]/plano-anual/`)
- `/movimento-associativo/[guid]/pedido-extraordinario` — PAMA ad-hoc support request one-step form
  (`src/routes/movimento-associativo/[guid]/pedido-extraordinario/`)
- `/movimento-associativo/[guid]/calendario-actividades` — PAMA public read-only activities calendar
  (`src/routes/movimento-associativo/[guid]/calendario-actividades/`, plus `atividades/+server.ts` for month paging)
- `/concursos-publicos/[guid]/concursos` — PTP public tender catalogue
  (`src/routes/concursos-publicos/[guid]/concursos/`)
- `/concursos-publicos/[guid]/concursos/[id]` — PTP tender detail + bid submission accordion
  (`src/routes/concursos-publicos/[guid]/concursos/[id]/`)
- `/erro` — shared error page (R-26)
- `/LandingPage` and `/LandingPage/LandingPage` — legacy 301 compatibility routes (R-01)

## Request flow

1. `src/hooks.server.ts` — preview gateway guard, reads config, creates a request-scoped `CreatioGateway`, sets security headers.
2. Page `load` — checks GUID format, resolves the organisation name from Creatio, loads species/breed/sex lookups (if lookup fails it returns the R-04 error sentence and hides pet details).
3. Form action — validates server-side (same rules/messages as the browser), verifies Turnstile, calls the
   gateway (`createPet` + vaccination upload for Canideos; `createAnnualPlan` + each plan attachment upload for
   PAMA annual plan; `createAdhocRequest` for the ad-hoc request); the calendar has no write action and reads
   accepted activities through the gateway on initial load and on month paging; the PTP catalogue is read-only and
   queries drafts-excluded tenders through the gateway; the PTP detail re-reads the tender/required documents on load
   and on bid submission, re-checks published status and deadline, then creates the response and forwards each file
   sequentially. Any Creatio error redirects to `/erro`.
4. `src/lib/server/config.ts` — `fixture` vs `live` mode; secrets stay server-side.

## Creatio gateway

`src/lib/server/creatio/` defines `CreatioGateway` with two implementations:

- `FixtureCreatioGateway` — local development/tests; one test organisation (`557bb62a-a037-4bc6-9f7f-5ac11a2f7094`), fixture lookups, test e-mail `pedro.isidoro@peaceful-evolution.com`; records pet and annual-plan submissions/uploads in memory.
- `LiveCreatioGateway` — OAuth client-credentials token mint/cache, OData reads (`UsrPetSpecies`, `UsrPetBreed`, `UsrPetSex` with `$select`/`$orderby`), processes (`UsrPetGetOrganizationName`, `UsrPetCreateWithLicence`, `UsrPAMAGetOrganizationName`, `UsrPAMACreateAnnualPlanAndActivities`, `UsrPAMACreateAdhocRequest`, `Usr_PTP_CreateTenderResponse`, `Usr_PTP_UpdateTenderSubmissionFile`) with one envelope interpreter, an `UsrAnnualPlanActivity` OData read for the calendar (filtered by organisation, accepted status GUID and overlapping window), `UsrPublicTenderProcurement` OData reads for the PTP catalogue (draft excluded in the filter, org filter, `$top`/`$skip`/`$count`, status/category expand, reference desc) and detail (ownership + draft rejection), `UsrTenderSubmissionRequiredFiles` for required documents, and `FileApiService/UploadFile` binary uploads (`UsrVaccinationRecordFile`, `UsrAnnualPlanFile`, `UsrTenderSubmissionFile`) with `Content-Range`/`Content-Disposition`; file imports return the generated file id used by the PTP link process.

Live Dev Creatio was validated for both pages (OAuth, OData lookups, process calls, binary file uploads). Real
Turnstile verification without bypass remains untested locally.

## Other modules

- `links.ts` — the route table, GUID format check and clean page-path builder.
- `legacy.ts` — maps the six legacy tokens to clean target paths.
- `turnstile.ts` — server-side Turnstile verification with server-side bypass flag.
- `validation.ts` / `../pet-rules.ts` — Canideos shared client/server validation messages and rules.
- `pama-validation.ts` / `../pama-rules.ts` — PAMA annual plan validation (header, activities, attachments),
  Portuguese messages, NIF/checksum and datetime helpers.
- `adhoc-validation.ts` / `../pama-adhoc-rules.ts` — PAMA ad-hoc request validation (required fields, NIF,
  e-mail, phone, start-after-today, end-order, positive amount) and payload mapping.
- `../calendar-utils.ts` — ADR-08 colour algorithm, calendar month window (1st - 7 days to 28th + 14 days),
  association list/filtering and pt-PT date formatting.
- `../components/AssociationFilter.svelte` — searchable multi-select association filter for the calendar.
- `../ptp-utils.ts` — PTP colour-code map parser/palette resolution, pt-PT deadline/money formatters, bid-open
  check (`statusId` + deadline), start-index parser and pagination helpers.
- `../ptp-bid-rules.ts` — PTP bid fields, Portuguese validation messages, NIF/e-mail/price checks and per-document
  upload validation shared client/server.
- `ptp-bid-validation.ts` — server-side PTP bid validation (fresh required-document checklist, files, bytes, MIME
  type, 5 MB limit).
- `error-page.ts` / `../components/ErrorPage.svelte` — shared Creatio error page: UUID reference validation,
  safe same-origin retry path from the Referer header, generic Portuguese message, no Creatio call on `/erro`.
