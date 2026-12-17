# Validation — Landing Pages (Canideos + PAMA annual plan + ad-hoc request)

| Check | Command | What it covers |
| --- | --- | --- |
| Types + Svelte | `pnpm check` | `wrangler types --check`, SvelteKit sync, svelte-check |
| Unit tests | `pnpm test` | Canideos validation and PAMA validation (annual plan + ad-hoc request: NIF, dates, start-after-today, amount, budgets, participants, attachments), clean URLs + legacy mapping, fixture gateway, live gateway wire contract for pets and annual plans |
| Browser tests | `pnpm test:e2e` | Canideos + PAMA annual plan + ad-hoc render, Portuguese client validation, wizard activity add/list, successful fixture submissions with `pedro.isidoro@peaceful-evolution.com`, legacy 301s to clean paths, unknown organisation → error page |
| Build | `pnpm build` | Cloudflare Worker build (adapter-cloudflare) |
| All of the above | `pnpm validate` | `check` + `test` + `build` |

## Live Dev Creatio verification (2026-12-17)

Validated manually against Dev Creatio using `pedro.isidoro@peaceful-evolution.com`:

- OAuth token mint and `UsrPAMAGetOrganizationName` resolving Câmara Municipal do Barreiro.
- Canideos: `UsrPetCreateWithLicence` and `FileApiService/UploadFile` (`UsrVaccinationRecordFile`).
- PAMA annual plan: `UsrPAMACreateAnnualPlanAndActivities` and `FileApiService/UploadFile`
  (`UsrAnnualPlanFile`); OData confirmed the created `UsrAnnualPlanActivity` row (participants 50, budget
  1500, logistic support, planned dates) and the uploaded `plano-teste.pdf` linked to the same plan id.
- PAMA ad-hoc request: `UsrPAMACreateAdhocRequest`; OData `UsrAdhocSupportRequest` confirmed the created
  request `REQ-00080` with subject, association, testing e-mail, phone, dates, logistic support and amount 1500
  for Câmara Municipal do Barreiro.
- Real Turnstile verification without bypass remains untested; local runs use `TURNSTILE_BYPASS=true`.
- Real e-mail delivery/acknowledgement remains Creatio-side and untested here.
- Note on Dev data: submitting from a live preview creates real records in Dev Creatio.

## Browser library note

`pnpm test:e2e` uses `scripts/e2e.sh`, which loads Chromium's shared libraries from `.cache/pwlibs/root` when
present (prepared once with the backoffice's `scripts/fetch-browser-libs.sh`). On a normal machine with system
libraries it falls back to plain Playwright.
