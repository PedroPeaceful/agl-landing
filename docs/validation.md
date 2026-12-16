# Validation — Landing Pages Canideos slice

| Check | Command | What it covers |
| --- | --- | --- |
| Types + Svelte | `pnpm check` | `wrangler types --check`, SvelteKit sync, svelte-check |
| Unit tests | `pnpm test` | Form validation messages (required/email/phone/date/decimal/certificate/photo), clean URLs + legacy mapping, fixture gateway, live gateway wire contract against mocked fetch |
| Browser tests | `pnpm test:e2e` | Canideos page render, client validation, successful fixture submission with `pedro.isidoro@peaceful-evolution.com`, legacy 301 to clean path, unknown organisation → error page |
| Build | `pnpm build` | Cloudflare Worker build (adapter-cloudflare) |
| All of the above | `pnpm validate` | `check` + `test` + `build` |

## Not yet proven (needs live Dev Creatio access)

- Live OAuth token request against the actual token endpoint path.
- Live OData reads and process calls (`UsrPetGetOrganizationName`, `UsrPetCreateWithLicence`) and the envelope
  shape returned by the current Creatio tenant.
- Live `FileApiService/UploadFile` acceptance and the resulting attachment on `UsrVaccinationRecord`.
- Real Turnstile verification without bypass; local runs use `TURNSTILE_BYPASS=true` (logged server-side).
- Real e-mail acknowledgement (sent by Creatio, not this app).

## Browser library note

`pnpm test:e2e` uses `scripts/e2e.sh`, which loads Chromium's shared libraries from `.cache/pwlibs/root` when
present (prepared once with the backoffice's `scripts/fetch-browser-libs.sh`). On a normal machine with system
libraries it falls back to plain Playwright.
