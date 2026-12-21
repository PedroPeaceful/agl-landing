# Validation — Landing Pages (Canideos + PAMA + PTP + error page)

| Check | Command | What it covers |
| --- | --- | --- |
| Types + Svelte | `pnpm check` | `wrangler types --check`, SvelteKit sync, svelte-check |
| Unit tests | `pnpm test` | Canideos/PAMA/PTP validation rules, calendar colour fixtures/window/filter, PTP colour maps/deadlines/money/paging/bid rules/server file validation, clean URLs + legacy mapping, fixture gateway, live gateway wire contracts (mocked fetch) |
| Browser tests | `pnpm test:e2e` | Canideos + PAMA + PTP catalogue/detail render, Portuguese client validation, wizard activity add/list, calendar events/popup/filter, PTP table/mobile cards/pagination/draft exclusion, tender detail/bid form with files, expired/non-published guard and direct-POST rejection, successful fixture submissions with `pedro.isidoro@peaceful-evolution.com`, legacy 301s to clean paths, unknown organisation → error page |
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
- PTP tender detail: live Dev detail for Barreiro tender `Ref_Num_00033` (expired Published, two required
  documents) rendered the hero, sections and documents with no bid accordion; a direct POST to that URL returned
  **409** with “Este concurso já não aceita propostas.” and created no record.
- PTP bid submission: live Dev open Published tender `Ref_Num_00055` (“Modernização”, organisation
  `2ceba468-fde7-444d-b301-8603273aba5b`, deadline 2027-04-14) submitted from the Cloudflare page with
  `pedro.isidoro@peaceful-evolution.com`; success panel showed “Submissão Concluída / A proposta para o concurso
  Ref_Num_00055 foi submetida com sucesso.” OData `UsrTenderSubmission` confirmed record
  `859261dc-25bd-44b8-9a71-9b43e5b45651` (created 2026-12-21T13:31:06Z) with company “Empresa de Teste Lda”, VAT
  `509442013`, contact “Pedro Isidoro”, test e-mail, price `1234.56` and the submitted technical proposal.
  That open live tender has **no required documents**; the full attachment upload/link path is covered by the
  fixture e2e tests with two files and with a 10-file bid (R-20), and by live-gateway contract tests.
  Live upload was additionally verified against Dev: a PDF uploaded to test response `859261dc-…` with file id
  `f98cecad-c1a9-400b-bacd-b109d3d06986` produced `UsrTenderSubmissionFile` record `f98cecad-…` (same id) with
  `UsrTenderSubmissionId = 859261dc-…`; `UsrTenderSubmissionRequiredFileId` is zero because the tender has no
  required documents, so the link process (`Usr_PTP_UpdateTenderSubmissionFile`) is exercised only in fixture e2e
  and unit contract tests, not against live Dev.
  The earlier deployed-page submission (`16ee97ce-0db0-4aa3-b214-6a96876bd85b`) was also created with the same
  test e-mail for comparison. Live test data created in Dev: two bid responses with the testing e-mail plus one
  test attachment `teste-anexo-cloudflare.pdf` on response `859261dc-…`.
- PTP date/money presentation: live detail formats deadlines in pt-PT / Europe/Lisbon (e.g. `14/04/2027 13:00`
  for `2027-04-14T12:00:00Z`; old page printed raw UTC `12:00`) and budgets in pt-PT (`185 000,00 €`; old page
  `185,000.00 €`), per ADR-11.
- Shared Creatio error page: live Dev check with an unknown organisation GUID redirected to
  `/erro?ref=e671e106-0026-4c9f-a8a0-76634443f6b4`; the page rendered “Ocorreu um erro”, the generic message,
  the UUID reference, the support hint and “Tentar novamente”, with no stack trace or internal detail. Direct
  `/erro` renders without a reference; malformed `?ref=bad-value` is ignored (no reference or hint); a PTP invalid
  tender id redirected to `/erro?ref=5c0deb4a-be44-4695-9c35-2e5a6aa1a332`; mobile retry button fills the card width
  (324px). The error page makes no Creatio call; `/erro` load only parses the reference and Referer header.
- Real Turnstile verification without bypass remains untested; local runs use `TURNSTILE_BYPASS=true`.
- Real e-mail delivery/acknowledgement remains Creatio-side and untested here.
- Note on Dev data: submitting from a live preview creates real records in Dev Creatio.

## Browser library note

`pnpm test:e2e` uses `scripts/e2e.sh`, which loads Chromium's shared libraries from `.cache/pwlibs/root` when
present (prepared once with the backoffice's `scripts/fetch-browser-libs.sh`). On a normal machine with system
libraries it falls back to plain Playwright.
