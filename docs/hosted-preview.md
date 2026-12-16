# Hosted workspace preview

Run `pnpm install --frozen-lockfile` and `pnpm setup`. For a stable origin, reserve one with the host's preview
service (for example `frontend`) and run `DASH_PREVIEW_ORIGIN=<returned-origin> pnpm dev:hosted`; then publish the
launcher's ready port with `preview_server`. Keep the service running while using its preview.

The host provides `DSH_EVO_PREVIEW_ACCOUNT`, `DSH_EVO_PREVIEW_HOST`, `DSH_EVO_PREVIEW_PARENT_ORIGIN` and
`DSH_EVO_PREVIEW_UPSTREAM_KEY`. The last value is a private workspace gateway credential: never print it, put it
in a URL, copy it into Wrangler vars, or return it to browser code. No GitHub or Cloudflare credentials are
needed for this workflow.

The launcher binds a loopback port and sets the exact HTTPS app origin. Its HTTP and WebSocket entry points
require the matching public host and `x-dsh-preview-key` before reaching Vite. The gateway strips incoming
`x-dsh-*` headers, authenticates the browser, verifies the live socket's workspace ownership, and injects the
workspace credential plus the original public host in `x-dsh-preview-host`.

`src/hooks.server.ts` independently enforces the same boundary (403 without the reserved host/key, exact Origin
required for mutating requests, parent-origin frame policy). SvelteKit uses the exact preview origin.

The preview remains a local Vite process: `.dev.vars` holds fixture configuration (`CREATIO_MODE=fixture`,
`TURNSTILE_BYPASS=true`) and no production credentials or real customer data should be used. The clean page path works directly under the preview origin.
