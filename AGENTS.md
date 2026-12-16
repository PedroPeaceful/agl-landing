# Working in the Landing Pages app

- Read `README.md`, `docs/architecture.md` and the target plan in `../../docs/target/landing-page/` before changing conventions.
- Use pnpm and Node 24+. Keep the lockfile and direct dependency versions pinned.
- Svelte 5 runes only; SvelteKit loads/actions; `use:enhance` for form submissions; keep client validation messages identical to the as-is page.
- This app is stateless by decision: **no D1, no R2, no outbox, no stored personal data**. Configuration lives in Cloudflare vars/secrets; request-scoped services live in `src/hooks.server.ts`.
- Public URLs are clean static paths (`/licenca-animal/{guid}/pedido`); verify the organisation GUID against Creatio on every request and action before any Creatio call. Legacy `/LandingPage` URLs 301 to the clean path.
- Turnstile is verified server-side on write actions; `TURNSTILE_BYPASS` is a server-side local/emergency backdoor only, default `false`.
- The typed Creatio gateway (`src/lib/server/creatio/`) owns every external call; no route or component calls Creatio directly.
- Creatio failures redirect to `/erro` with a reference; never show a blank page or an empty list.
- Local development runs in `CREATIO_MODE=fixture`; the test requester e-mail is `pedro.isidoro@peaceful-evolution.com` (fixtures and tests).
- Keep generated binding types synchronized with Wrangler configuration (`pnpm gen`); do not hand-edit `worker-configuration.d.ts`.
- Run `pnpm check`, `pnpm test`, `pnpm test:e2e` and `pnpm build` for changes; record live-service validation gaps accurately.
- Never deploy or provision Cloudflare resources without explicit authorisation for this app.
