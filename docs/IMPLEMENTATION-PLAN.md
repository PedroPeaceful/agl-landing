# Implementation Plan — Landing Pages on Cloudflare

**Plan date:** 18 December 2026
**Repository:** `AppsGoLocal/agl-landing-pages` → app `apps/landing-pages`
**Worker:** `agl-landing` (one Cloudflare Worker, static assets + SSR)
**Scope:** the complete six-page public platform and its production release. Existing and remaining work are
not separated; every deliverable and acceptance criterion is part of one delivery plan starting today.

---

## 1. Objectives and definition of success

Deliver one stateless Cloudflare-hosted public layer for municipalities with six pages across three
verticals, backed by the existing Creatio tenant:

1. All six pages live on clean static URLs and verified against Creatio.
2. No application database, R2 bucket, outbox or retained personal data.
3. Server-side validation and Turnstile protection on every write; failures go to `/erro` with a reference.
4. Legacy `/LandingPage` URLs 301 to the clean routes for all six tokens.
5. Portuguese (pt-PT) user experience, approved visual parity and WCAG 2.2 AA.
6. Repeatable configuration-only onboarding per municipality and a documented production release/rollback.

The plan is complete when the production release is signed off by the product owner and the pilot
municipality, with a tested rollback and an operational runbook.

---

## 2. Architecture baseline

### 2.1 Stack and repository layout

- SvelteKit 3 + Svelte 5 runes, TypeScript, Cloudflare adapter; Worker `agl-landing`.
- One Worker / one solution; route groups under `src/routes/`:
  - `licenca-animal/[guid]/pedido/` — Canideos
  - `movimento-associativo/[guid]/plano-anual/` — PAMA annual plan
  - `movimento-associativo/[guid]/pedido-extraordinario/` — PAMA ad-hoc request
  - `movimento-associativo/[guid]/calendario-actividades/` (+ `atividades/+server.ts`) — PAMA calendar
  - `concursos-publicos/[guid]/concursos/` and `concursos/[id]/` — PTP catalogue, detail and bid
  - `erro/`, `+error.svelte`, `LandingPage/` legacy redirect handlers
- Shared server modules: `src/lib/server/creatio/` (typed gateway, fixture + live), `config.ts`, `links.ts`,
  `legacy.ts`, `errors.ts`, `turnstile.ts`, `validation.ts`, `pama-validation.ts`, `adhoc-validation.ts`;
  shared rules: `pet-rules.ts`, `pama-rules.ts`, `pama-adhoc-rules.ts`, `calendar-utils.ts`.
- Client: Svelte pages/components, `TurnstileWidget`, `AssociationFilter`, FullCalendar Standard 6.1.13
  (`@fullcalendar/core`, `daygrid`, `timegrid`).
- Tooling: pnpm 11.25.0, Node 24+, Wrangler 4.170.0, Vitest, Playwright, Svelte check; scripts `setup`,
  `dev`, `dev:hosted`, `check`, `test`, `test:e2e`, `build`, `validate`, `gen`.

### 2.2 Invariants (non-negotiable)

| # | Invariant | How it is enforced |
| --- | --- | --- |
| I1 | Creatio is the system of record; the app has no business database | No D1/R2 bindings; `wrangler.jsonc` has no storage; stateless request services |
| I2 | Writes go directly to Creatio in the request | Gateway methods called inside actions; no outbox/queue; failure → `/erro` |
| I3 | Public URLs are clean static paths `/{group}/{guid}/{page}` | No signature/session params; GUID format check + Creatio resolution |
| I4 | All write validation is enforced server-side as well as in the browser | Shared rule modules + server validators; tests per write action |
| I5 | Turnstile is verified server-side only; bypass is configuration only | `turnstile.ts`; bypass default `false`; client token is the only inbound value |
| I6 | Files are forwarded as binary directly to Creatio | `FileApiService/UploadFile` with `Content-Range`/`Content-Disposition`; no local staging |
| I7 | Portuguese copy and validation, pt-PT formatting | Shared messages, `pt-PT` date/money formatters, FullCalendar pt locale |
| I8 | Every failure has a safe user outcome | `/erro?ref=…`, structured server logging, reference on screen, no internal detail |
| I9 | Configuration is deployment-time only | Cloudflare vars/secrets; no operator UI; `.dev.vars` gitignored |
| I10 | One product, many municipalities | Organisation GUID is the tenant key; onboarding is configuration only |

### 2.3 Creatio gateway contract and configuration

The gateway (`src/lib/server/creatio/`) owns OAuth client-credentials token mint/cache, OData reads,
`RunProcess` calls with one envelope interpreter, and binary file imports.

| Capability | Creatio object/process | Config dependency |
| --- | --- | --- |
| Organisation resolution (Canideos) | `UsrPetGetOrganizationName` (`UsrOrganizationId` → `UsrName`) | — |
| Organisation resolution (PAMA/PTP) | `UsrPAMAGetOrganizationName` | — |
| Canideos lookups | OData `UsrPetSpecies`, `UsrPetBreed`, `UsrPetSex` | — |
| Canideos create | `UsrPetCreateWithLicence` → pet/licence/vaccination ids | — |
| Canideos certificate | `UsrVaccinationRecordFile` upload | — |
| PAMA annual plan | `UsrPAMACreateAnnualPlanAndActivities` (`UsrPlanInfo` JSON → `UsrCreatedAnnualPlan`) | — |
| PAMA annual attachments | `UsrAnnualPlanFile` upload | — |
| PAMA ad-hoc | `UsrPAMACreateAdhocRequest` (`UsrAdHocRequest` JSON → `UsrCreatedAdHocRequest`) | — |
| PAMA calendar | OData `UsrAnnualPlanActivity` expanded to `UsrParentPlan`, filtered by org, status, overlap | `PAMA_ACCEPTED_STATUS_GUID` (per environment; Dev = Revisto) |
| PTP catalogue | OData `UsrPublicTenderProcurement` with `$top/$skip/$count`, status/category expand, draft exclusion, ref desc | `PTP_DRAFT_STATUS_GUID` |
| PTP detail | OData `UsrPublicTenderProcurement` by Id + `UsrTenderSubmissionRequiredFiles` by tender | — |
| PTP published check | Published status GUID for server guard | `PTP_PUBLISHED_STATUS_GUID` |
| PTP badge colours | Status/category GUID → colour map from site properties | `PTP_STATUS_COLOR_CODES`, `PTP_CATEGORY_COLOR_CODES` |
| PTP bid create | `Usr_PTP_CreateTenderResponse` (`UsrOrganizationId`, `UsrTenderResponseRecord` JSON → `UsrCreatedResponseId`) | — |
| PTP bid files | `UsrTenderSubmissionFile` upload with parent `UsrTenderSubmission`, then `Usr_PTP_UpdateTenderSubmissionFile` per required document | — |

Environment variables (non-secret): `APP_ENV`, `CREATIO_MODE`, `CREATIO_DATA_URL`, `CREATIO_AUTH_URL`,
`CREATIO_TOKEN_PATH`, `TURNSTILE_SITE_KEY`, `TURNSTILE_BYPASS` (false in production),
`PAMA_ACCEPTED_STATUS_GUID`, `PTP_DRAFT_STATUS_GUID`, `PTP_PUBLISHED_STATUS_GUID`,
`PTP_STATUS_COLOR_CODES`, `PTP_CATEGORY_COLOR_CODES`.

Worker secrets: `CREATIO_CLIENT_ID`, `CREATIO_CLIENT_SECRET`, `TURNSTILE_SECRET_KEY`.

Local development: `.dev.vars` (gitignored, mode 600), fixture mode by default or live Dev when credentials
are present. Test requester e-mail across verification, fixtures and tests:
`pedro.isidoro@peaceful-evolution.com`.

---

## 3. Deliverable map and acceptance criteria

### 3.1 Shared platform deliverables

| Deliverable | Acceptance criteria |
| --- | --- |
| App shell, visual tokens and fonts | Shared header/card/form styles across all six pages; self-hosted fonts; responsive desktop/mobile; no external font request |
| Clean route table + legacy compatibility | Six legacy tokens (`CANIDEOS_PETCREATE`, `PAMA_ACTIVITIES`, `PAMA_ADHOCREQUEST`, `PAMA_CALENDARVIEW`, `PTP_TENDERS`, `PTP_TENDER`) resolve with 301 to clean paths; unknown token goes to error; tender list carries `?start=` |
| Error page `/erro` | Same shell as pages; generic Portuguese message; reference shown; retry action; no Creatio call from the error page |
| Organisation verification | Invalid GUID format or unknown organisation → `/erro`; GUID resolved against Creatio using the vertical's process; no local allow-list |
| Server-side validation | Every write rejects missing/invalid/forged fields independently of the browser; client and server share message constants |
| Turnstile | Every write action verifies token server-side; config failure blocks; bypass only from server config default false; missing/rejected token shows Portuguese error |
| File forwarding | Binary upload with `Content-Range`/`Content-Disposition`; filenames sanitised; failures → `/erro`; no local bytes retained |
| Observability and security headers | Structured JSON logs with reference; no secrets/PII in logs; `X-Content-Type-Options`, `Referrer-Policy`, frame policy, `Cache-Control: no-store`; hosted-preview guard |
| Configuration validation | Startup fails clearly when live mode lacks Creatio settings; GUID vars validated; status/color config validated at use |
| Test harness | `pnpm validate` (wrangler types check, svelte-check, Vitest, build) and `pnpm test:e2e`; fixtures + mocked-fetch gateway contract tests; live Dev smoke checklist |

### 3.2 Licença Animal — Canideos

**Route:** `/licenca-animal/{guid}/pedido`

- Header “Registo de Animal”, organisation name, “Preencha os dados do proprietário e do animal.”
- Sections: Detalhes do proprietário, Detalhes do animal, Vacinação; 18 fields incl. live species/breed/sex
  lookups, photo preview (JPG/PNG max 5 MB), vaccination certificate (PDF/JPG/PNG max 5 MB, required).
- Server validation PT messages (`Campo obrigatório`, `Email inválido`, `Telefone inválido`, `Data inválida`,
  `Valor decimal inválido`, `Texto inválido`, photo too large, certificate required).
- One submission → `UsrPetCreateWithLicence` + `UsrVaccinationRecordFile` binary upload; success panel
  “Submissão concluída!”; error → `/erro`.
- **Acceptance:** live Dev submission with the test e-mail succeeds; lookup failure shows the R-04 message
  and hides pet fields; duplicate/empty/invalid submissions rejected server-side; Playwright coverage green.

### 3.3 Movimento Associativo — PAMA annual plan

**Route:** `/movimento-associativo/{guid}/plano-anual`

- Two-step wizard with step indicator; Step 1 plan info, requester details, up to 5 attachments (5 MB each,
  PDF/PNG/JPG/DOCX); Step 2 activity editor (add/edit/cancel), activity list, edit/delete, submission.
- PT validation including Portuguese NIF checksum, date order, negative budget, participants >0, attachment
  count/size/type; server validation mirrors all rules.
- `UsrPAMACreateAnnualPlanAndActivities` + `UsrAnnualPlanFile` uploads; success panel “Submissão Concluída”.
- **Acceptance:** live Dev plan created and OData confirms activity row and attachment; edit/delete and
  validation messages verified; Turnstile verified server-side.

### 3.4 Movimento Associativo — PAMA ad-hoc request

**Route:** `/movimento-associativo/{guid}/pedido-extraordinario`

- One-step form with four sections and eleven fields; description optional; start date strictly after today;
  end ≥ start; amount > 0; PT validation messages; NIF/email/phone checks.
- `UsrPAMACreateAdhocRequest`; created-ID check so failure cannot look like success; success panel
  “Submissão Concluída”.
- **Acceptance:** live Dev request visible in OData (`UsrAdhocSupportRequest`) with test e-mail; validation
  tests and e2e green.

### 3.5 Movimento Associativo — PAMA public calendar

**Route:** `/movimento-associativo/{guid}/calendario-actividades`

- Read-only FullCalendar Standard 6.1.13 (`dayGridMonth`, pt-PT locale), banner, org heading in capitals,
  label “Consulte o planeamento estratégico das associações locais.”.
- OData `UsrAnnualPlanActivity` expanded to `UsrParentPlan`, filtered by org, accepted status GUID and
  overlap window (1st−7d to 28th+14d); month paging through `atividades` endpoint; searchable
  multi-association filter “Todas as Associações”; ADR-08 FNV-1a/WCAG colours; detail popup with association,
  title, pt-PT formatted dates, location, description, icons and close.
- **Acceptance:** live Dev calendar returns accepted activities (e.g. Mercado de Natal) with matching colour
  and popup; prev/next fetches new window; filter narrows events; phone and desktop usable.

### 3.6 Concursos Públicos — PTP catalogue

**Route:** `/concursos-publicos/{guid}/concursos`

- Header and shell per PTP visual identity (R-17); seven columns: Ref. Number, Status, Category, Title,
  Deadline, Description, action button; mobile card variant with “See Tender”; pagination previous/next with
  `?start=`; empty state text; status/category badges coloured from configured maps.
- OData query excludes drafts **in the filter**, filters by organisation, orders reference descending,
  applies `$top`/`$skip`/`$count`, expands status/category names. Gateway error → `/erro`, never empty list.
- Copy decision: confirm with PO any retained English labels from as-is (R-16); default approach is pt-PT for
  page chrome/messages and explicit preservation only where contractually required.
- **Acceptance:** draft tenders never appear even with manipulated query params; ordering/count/pagination
  verified against Dev OData; empty state only for a genuinely empty result; legacy `PTP_TENDERS` 301 carries
  `Params.StartIndex` to `?start=`.

### 3.7 Concursos Públicos — PTP tender detail

**Route:** `/concursos-publicos/{guid}/concursos/{id}`

- Hero with reference, status tag, title, “Data limite”, category, “Orçamento Estimado”; sections
  **Descrição**, **Critérios de Selecção**, **Documentos Necessários** (name + description per row); icons
  per R-10; bid form rendered only while **published** and **before deadline**.
- Server re-checks tender existence, organisation ownership, published status and deadline on page load and
  submission (never rely on client hiding).
- Unknown/invalid tender or Creatio error → `/erro`; legacy `PTP_TENDER` 301 to nested path.
- **Acceptance:** unpublished/expired tenders do not show the bid form and reject direct POSTs; detail and
  documents match Dev OData; mobile/desktop layouts verified.

### 3.8 Concursos Públicos — PTP bid submission

**Route:** same detail route, under “Submeter Proposta” accordion.

- Fields: Nome da Empresa, NIF da Empresa (PT NIF), Nome do Contacto, Email de Contacto, Bid Price (€) /
  preço (confirm PT copy), Proposta Técnica; **Anexos e Documentação**: one upload per required document.
- Validation (client + server): all six fields required; PT NIF; price > 0; trimmed text non-empty; every
  required document has a valid file; error “Por favor, anexe os documentos necessários.” when missing;
  file limits/size defined in implementation (per required document, overall cap per as-is widget, up to 10
  files per R-20); Turnstile server-side.
- Write path: validate published/ownership/deadline/tender; call `Usr_PTP_CreateTenderResponse` with
  `UsrOrganizationId` + `UsrTenderResponseRecord` JSON; require `UsrCreatedResponseId`; upload each required
  document as binary to `UsrTenderSubmissionFile` (parent `UsrTenderSubmission`) and link it to its
  `UsrTenderSubmissionRequiredFile` row via `Usr_PTP_UpdateTenderSubmissionFile`; any failure → `/erro` with
  reference. No timer/outbox; files forwarded directly; a resolvable file reference exists for each document
  (fixing PAMA/PTP D11).
- Success panel R-11 with check-circle; acceptance test against Dev using the test e-mail.

---

## 4. Work plan

Estimates are indicative (one senior full-stack engineer plus part-time QA/accessibility and Creatio admin).
They cover the full plan from today; critical path is four to six calendar weeks including UAT.

### Phase 0 — Mobilise and confirm (Days 1–2, ~8 h)

| Task | Output |
| --- | --- |
| Confirm scope, acceptance criteria, copy/localisation decisions (incl. PTP retained-English strings) and pricing/comms owner | Signed-off plan and decision log |
| Collect/confirm Dev, UAT and Production Creatio hosts, token path, client credentials (secret channel), PAMA accepted status GUID, PTP draft/published GUIDs, PTP status/category colour maps | Environment configuration matrix |
| Confirm Turnstile site/secret keys per environment; confirm bypass false outside local Dev | Key ownership and rotation notes |
| Confirm repository/CI access, branch protection and preview/UAT publishing path | Working repo + preview origin |
| Clean Dev test records from previous verification cycles; agree test-data naming and cleanup list | Clean test baseline |

**Gate G0:** configuration matrix complete; no blocking unknowns for PTP gateway work.

### Phase 1 — Concursos Públicos (PTP) vertical (Days 2–12, ~56–72 h)

| Workstream | Tasks | Gate |
| --- | --- | --- |
| 1A Gateway | Add config (`PTP_DRAFT_STATUS_GUID`, `PTP_PUBLISHED_STATUS_GUID`, colour maps); OData methods for catalogue, detail, required documents; process `Usr_PTP_CreateTenderResponse`; binary file upload to `UsrTenderSubmissionFile`; link process `Usr_PTP_UpdateTenderSubmissionFile`; envelope/error handling; fixtures + mocked-fetch contract tests | Contract tests green including error envelopes |
| 1B Catalogue (R-09) | Route, shell/header, table columns, mobile cards, pagination, empty state, badges/colour map, draft exclusion in OData query, ref-desc order; legacy `PTP_TENDERS` start mapping | Draft manipulation tests fail closed; Dev OData parity |
| 1C Detail (R-10) | Hero, sections, documents, published/deadline/organisation server checks, bid form visibility, icons/styles, error handling | Server blocks expired/unpublished/foreign tender |
| 1D Bid (R-11) | Fields + per-document uploads, PT validation, Turnstile, gateway create + per-file upload/link, success panel; e2e + live Dev smoke with test e-mail | Bid with required docs lands in Dev; missing doc rejected; direct POST bypass rejected |
| 1E Tests | Unit validators/payloads, gateway contract, legacy redirect, e2e catalogue/detail/bid; docs update | PTP tests green in `pnpm validate` and `pnpm test:e2e` |

**Gate G1:** PTP complete in Dev with test e-mail; no P0/P1 defects; all tests green.

### Phase 2 — Platform verification and hardening (Days 8–15, ~20–28 h)

- Regression pass on all six pages with fixture and live Dev data.
- Server-side validation review: attempt direct POSTs with missing/invalid/forged fields for every write;
  confirm Turnstile bypass cannot be triggered from client input and missing config fails closed.
- Security review: headers, secrets not exposed, no PII/secret logs, error references, dependency audit,
  no D1/R2/outbox bindings, WAF/rate-limit plan for public writes.
- Accessibility audit WCAG 2.2 AA on all six pages (keyboard, screen reader/labels, focus, contrast,
  calendar popup/filter, forms, error page) and fixes.
- Performance/load baseline: catalogue pagination and calendar month paging; Worker CPU/latency checks;
  mobile viewport checks; image/asset sizing.
- Documentation refresh: README, architecture, validation, deployment, business/implementation plans, runbook.

**Gate G2:** zero critical/high findings; accessibility and performance baseline signed off.

### Phase 3 — Release engineering and production readiness (Days 14–17, ~16–24 h)

- Cloudflare production setup (by authorised operations): Worker `agl-landing`, custom domain/DNS,
  environment vars/secrets, Turnstile production keys, PTP/PAMA status GUIDs, `TURNSTILE_BYPASS=false`.
- Rate limiting/WAF rules for public endpoints; observability/log retention/alerts on `request.failure` and
  gateway errors; uptime check.
- CI/versioning: protected `main`, tagged release, reproducible `pnpm validate` + e2e; deployment
  procedure and rollback steps; secret rotation procedure.
- Staging/UAT verification using the production-like configuration.

**Gate G3:** production candidate deployed to non-public/staging target; rollback tested; ops checklist
signed.

### Phase 4 — UAT, pilot go-live and cutover (Days 17–24, ~16–24 h)

- UAT scripts per user group (citizen/pet owner, association, supplier, municipality admin); record results.
- Confirm Creatio process outputs and e-mail acknowledgements are delivered by Creatio (no app e-mail).
- Verify legacy `/LandingPage` redirects from representative old links; prepare municipality communication.
- Go-live: switch production traffic/domain; monitor errors, latency, submissions and legacy hits for first
  48 hours; cleanup Dev/UAT test records; hypercare window.

**Gate G4:** UAT and pilot sign-off; production healthy; support runbook active.

### Phase 5 — Onboarding, operations and improvement (ongoing)

- Municipality onboarding playbook: confirm Creatio org GUID, status GUIDs, colour maps, accepted status,
  UAT credentials, communication assets; target ≤3 working days.
- Monthly operations: cost/usage review, error trend review, dependency/security updates, accessibility spot
  checks, backup/config export of Cloudflare settings.
- Roadmap intake: consent/privacy enhancement if approved, analytics, extra verticals, additional languages,
  SLA reporting, performance tuning.

---

## 5. Sequence and dependencies

```
Phase 0 (config, access, test baseline)
   ├── Phase 1A Gateway (PTP contract + fixtures)
   │      ├── 1B Catalogue ──┐
   │      ├── 1C Detail ─────┼── 1D Bid (needs detail context + files) ── 1E Tests
   │      └──────────────────┘
   ├── Phase 2 Verification/hardening (starts after 1A; finishes after PTP tests)
   └── Phase 3 Release engineering (after G2)
                 └── Phase 4 UAT/pilot/go-live (after G3)
                              └── Phase 5 Onboarding/operations
```

PTP gateway work starts first because it is the only remaining external contract. UI pages depend on it.
Verification and release prep can run in parallel once the contract is fixed.

---

## 6. Effort, timeline and capacity

| Phase | Effort (indicative) | Calendar |
| --- | --- | --- |
| 0 — Mobilise & confirm | 8 h | Days 1–2 |
| 1 — PTP vertical | 56–72 h | Days 2–12 |
| 2 — Platform verification/hardening | 20–28 h | Days 8–15 |
| 3 — Release engineering | 16–24 h | Days 14–17 |
| 4 — UAT/pilot/go-live | 16–24 h | Days 17–24 |
| **Total to production** | **~116–156 h** | **4–6 working weeks** (adjust for holidays) |
| 5 — Scale/operations | recurring ~4–8 h/month | Ongoing |

Assumptions: one senior full-stack engineer with agent assistance; part-time QA/accessibility reviewer;
Creatio admin available within one working day for contract/GUID/e-mail confirmation; Cloudflare production
permissions granted for Phase 3; UAT stakeholders available in Days 17–24.

---

## 7. Testing and quality strategy

- **Static/type checks:** `pnpm check` (wrangler types sync check + SvelteKit sync + svelte-check).
- **Unit tests (Vitest):** shared validation rules for Canideos/PAMA/PTP, calendar colours (ADR-08 fixtures),
  month window/filter/date formatting, config validation, links/legacy mapping.
- **Gateway contract tests:** mocked fetch per method: OAuth token mint/cache, OData URL/select/filter/expand,
  process payload names and envelope handling, upload query/headers, error envelope → typed error.
- **Browser e2e (Playwright):** fixture mode; all six pages render, client validation messages in pt-PT,
  wizard/activity/filters/popup, successful submissions with `pedro.isidoro@peaceful-evolution.com`, legacy
  301s, unknown organisation → `/erro`.
- **Live Dev smoke (before each release):** per page with test e-mail; verify created records/attachments via
  OData or Creatio admin; verify calendar event colour/popup; cleanup test records.
- **Accessibility:** WCAG 2.2 AA checklist + automated axe pass on all six pages and error page; keyboard
  flows for filters, calendar popup, forms, accordions; target zero critical defects.
- **Security:** server validation bypass attempts, Turnstile bypass rejection, secrets/log review, headers,
  dependency audit, no storage bindings, rate-limit rules.
- **Performance:** catalogue and calendar load budget on desktop/4G mobile; month paging latency; asset
  weights; no external font requests.
- **Regression matrix:** Chrome/Edge/Firefox/Safari latest desktop + iOS/Android viewport; all six routes and
  error paths.

---

## 8. Configuration and release checklist

### 8.1 Per environment

- [ ] `CREATIO_MODE=live` (production/UAT) or `fixture` (local only)
- [ ] `CREATIO_DATA_URL`, `CREATIO_AUTH_URL`, `CREATIO_TOKEN_PATH` exact from REST definition
- [ ] Secrets: `CREATIO_CLIENT_ID`, `CREATIO_CLIENT_SECRET`
- [ ] `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `TURNSTILE_BYPASS=false` (true only local Dev)
- [ ] `PAMA_ACCEPTED_STATUS_GUID` per environment (plan default “Aprovado”
      `8e2962c8-a919-46cf-a7fd-0c29c5e531c7`; current Dev uses “Revisto”
      `9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3`)
- [ ] `PTP_DRAFT_STATUS_GUID`, `PTP_PUBLISHED_STATUS_GUID`
- [ ] `PTP_STATUS_COLOR_CODES`, `PTP_CATEGORY_COLOR_CODES`
- [ ] Custom domain/DNS and certificate; preview/UAT URLs registered
- [ ] WAF/rate-limit rules enabled; observability/alerts configured
- [ ] `.dev.vars` never committed; secrets stored only in Cloudflare/GitHub as appropriate
- [ ] Test records cleaned; test e-mail `pedro.isidoro@peaceful-evolution.com` documented for UAT

### 8.2 Release gate

- [ ] `pnpm install --frozen-lockfile` and `pnpm validate` pass on a clean checkout
- [ ] `pnpm test:e2e` passes in fixture mode
- [ ] Live Dev smoke pass recorded per page
- [ ] No P0/P1 defects; a11y/security checks signed off
- [ ] Rollback procedure and owner confirmed
- [ ] Product owner + municipality UAT sign-off recorded

---

## 9. Risks and mitigations (implementation view)

| Risk | Mitigation |
| --- | --- |
| PTP process/OData contract differs from harvested docs | Probe live Dev with a throwaway test record before UI work; contract tests against captured fixtures; keep gateway adapter isolated |
| PTP copy still partly English in as-is | Phase 0 copies PO decision; centralise strings; test all labels; default pt-PT for new validation messages |
| Status/colour GUIDs differ by environment | Config vars per environment validated in Phase 0; fail closed on invalid/missing where required; document in deployment runbook |
| Test data or real submissions during tests | Use test e-mail/naming; fixture mode for automated e2e; Dev-only live smoke; cleanup checklist; never point test automation at production |
| Turnstile verification not exercised without bypass | Dedicated staging/live Dev Turnstile keys test before production; server logs show bypass state; fail-closed tests |
| Cloudflare permissions/provisioning blocked | Operations owner named in Phase 0; prepare config and domain in advance; schedule Phase 3 window |
| Host/agent workspace resource limits during browser tests | Run e2e on clean host/CI; retry isolated; no reliance on local transient environment |
| Scope expansion beyond six pages | Written non-goals; change control via product owner; backlog rather than mid-sprint scope |
| Accessibility/mobile regressions | Checklist and automated audit each release; visual baseline screenshots; manual keyboard/mobile pass |

---

## 10. Immediate next actions (first 5 working days)

1. **Day 1:** Phase 0 workshop — confirm scope/copy decisions, environment matrix, owners, access and test
   credentials channel; clean Dev test records.
2. **Day 1–2:** Capture/probe PTP OData and process contracts in Dev; record fixtures and confirm
   draft/published status GUIDs, colour maps and expected payload envelope; add config vars.
3. **Day 2–5:** Implement PTP gateway methods + contract tests; start catalogue page against fixtures.
4. **Day 4–5:** Implement PTP detail and bid validation/UI; schedule QA/accessibility review.
5. **End of Week 1:** Demo PTP catalogue/detail to product owner; confirm localisation of retained English
   labels and file limits; agree UAT date and production window.
