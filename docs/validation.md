# Validation — Landing Pages (Canideos + PAMA + PTP catalogue)

| Check | Command | What it covers |
| --- | --- | --- |
| Types + Svelte | `pnpm check` | `wrangler types --check`, SvelteKit sync, svelte-check |
| Unit tests | `pnpm test` | Canideos/PAMA/PTP validation rules, calendar colour fixtures/window/filter, PTP colour maps/deadlines/paging, clean URLs + legacy mapping, fixture gateway, live gateway wire contracts (mocked fetch) |
| Browser tests | `pnpm test:e2e` | Canideos + PAMA + PTP catalogue render, Portuguese client validation, wizard activity add/list, calendar events/popup/filter, PTP table/mobile cards/pagination/draft exclusion, successful fixture submissions with `pedro.isidoro@peaceful-evolution.com`, legacy 301s to clean paths, unknown organisation → error page |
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
- PAMA public calendar: live Dev OData read for Câmara Municipal do Barreiro returned the accepted
  `Mercado de Natal` activities (accepted status `9fbbf2a6-b082-4c2a-b11f-a0e97a9688a3` = "Revisto" in Dev). The
  event colour matched the as-is fixture (`#5F86CE` background) and the popup dates are formatted in pt-PT.
  Month paging and the association filter were verified in the browser against live data.
- PTP tender catalogue: live Dev OData read for Câmara Municipal do Barreiro returned 20 non-draft tenders
  (reference desc, 10 per page); status/category badge colours matched the deployed page
  (`Em Análise` yellow, `Construção` orange, `Publicado` blue, `Fornecedores` violet, `Adjudicado` teal);
  pagination page 2 (`?start=10`, `11 a 20 de 20 itens`) and mobile cards (10 cards, Portuguese labels,
  `Ver concurso`) were verified in the browser.
- Real Turnstile verification without bypass remains untested; local runs use `TURNSTILE_BYPASS=true`.
- Real e-mail delivery/acknowledgement remains Creatio-side and untested here.
- Note on Dev data: submitting from a live preview creates real records in Dev Creatio.

## Browser library note

`pnpm test:e2e` uses `scripts/e2e.sh`, which loads Chromium's shared libraries from `.cache/pwlibs/root` when
present (prepared once with the backoffice's `scripts/fetch-browser-libs.sh`). On a normal machine with system
libraries it falls back to plain Playwright.
