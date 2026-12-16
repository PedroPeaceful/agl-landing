# Architecture — Landing Pages

## Scope of this slice

One SvelteKit app on one Cloudflare Worker (`agl-landing`) with three vertical groups. The implemented route is
Canideos (`licenca-animal` group):

- `/licenca-animal/[guid]/pedido` — page load + form action (`src/routes/licenca-animal/[guid]/pedido/`)
- `/erro` — shared error page (R-26)
- `/LandingPage` and `/LandingPage/LandingPage` — legacy 301 compatibility routes (R-01)

Planned (not implemented yet): `movimento-associativo` (3 pages) and `concursos-publicos` (2 pages).

## Request flow

1. `src/hooks.server.ts` — preview gateway guard, reads config, creates a request-scoped `CreatioGateway`, sets security headers.
2. Page `load` — checks GUID format, resolves the organisation name from Creatio, loads species/breed/sex lookups (if lookup fails it returns the R-04 error sentence and hides pet details).
3. Form action — validates server-side (same rules/messages as the browser), verifies Turnstile, calls `createPet`, then uploads the vaccination file; any Creatio error redirects to `/erro`.
4. `src/lib/server/config.ts` — `fixture` vs `live` mode; secrets stay server-side.

## Creatio gateway

`src/lib/server/creatio/` defines `CreatioGateway` with two implementations:

- `FixtureCreatioGateway` — local development/tests; one test organisation (`557bb62a-a037-4bc6-9f7f-5ac11a2f7094`), fixture lookups, test e-mail `pedro.isidoro@peaceful-evolution.com`.
- `LiveCreatioGateway` — OAuth client-credentials token mint/cache, OData reads (`UsrPetSpecies`, `UsrPetBreed`, `UsrPetSex` with `$select`/`$orderby`), processes (`UsrPetGetOrganizationName`, `UsrPetCreateWithLicence`) with one envelope interpreter, and `FileApiService/UploadFile` binary upload with `Content-Range`/`Content-Disposition`.

Wire details still to confirm with live Dev access: exact token endpoint path (redacted in harvest) and recorded fixtures.

## Other modules

- `links.ts` — the route table, GUID format check and clean page-path builder.
- `legacy.ts` — maps the six legacy tokens to signed target paths.
- `turnstile.ts` — server-side Turnstile verification with server-side bypass flag.
- `validation.ts` / `../pet-rules.ts` — shared client/server validation messages and rules.
