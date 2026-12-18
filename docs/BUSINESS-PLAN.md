# Business Plan — Landing Pages (AGL / AppsGoLocal)

**Plan date:** 18 December 2026
**Product:** Landing Pages — one Cloudflare-hosted public front door for Portuguese municipalities and their
associations, citizens and suppliers.
**Prepared for:** AGL / AppsGoLocal leadership and the pilot municipality (Câmara Municipal do Barreiro).
**How to read this document:** it is the forward-looking plan from today. Existing and remaining work are
folded into the same scope; no “done vs to do” split is made here.

---

## 1. Executive summary

Landing Pages replaces the municipality-facing OutSystems `LandingPage` module with one lightweight,
stateless Cloudflare Worker serving six public pages in three vertical groups:

- **Licença Animal (Canideos)** — pet registration and licensing for citizens.
- **Movimento Associativo (PAMA)** — annual activity plan submission, extraordinary support requests and a
  public activities calendar for local associations.
- **Concursos Públicos (PTP)** — public tender catalogue, tender detail and bid submission for suppliers.

The commercial proposition is simple: **the municipality keeps Creatio as its system of record, while
AGL/AppsGoLocal provides a faster, lower-cost, mobile-first and accessible public interface that can be
deployed and changed independently of the OutSystems runtime.** The application stores nothing; it
validates and forwards submissions directly to Creatio, protecting every write with Cloudflare Turnstile.

The first reference customer is Câmara Municipal do Barreiro, with a Dev Creatio tenant already integrated
end-to-end for Canideos and PAMA. The first production release is the six-page scope, followed by a repeatable
per-municipality onboarding model and expansion within the existing AppsGoLocal/AGL customer base.

---

## 2. The problem and the opportunity

### Problem

The existing public pages run inside an OutSystems `LandingPage` application that:

- carries platform licensing and change-cost overhead for what is mostly public forms and reads;
- has scattered validation and some silent failure paths (Creatio errors can look like empty lists or
  success);
- is harder to evolve independently from the central platform;
- presents a fixed desktop-era interface language and inconsistent Portuguese/English messages;
- exposes an aging public integration surface (client-supplied tenant IDs, client-reachable bypass flags,
  no server-side deadline or status re-checks on some writes).

### Opportunity

- Municipalities need reliable, accessible, Portuguese-native digital services for citizens, associations
  and suppliers, without buying or maintaining another back office.
- Creatio already holds the data and business processes; the public layer only needs to be an excellent,
  secure **edge interface** to Creatio.
- A small stateless Worker with no database is cheap to run, quick to deploy, easy to audit and naturally
  multi-tenant through the organisation GUID.
- The same platform can serve every municipality with configuration only — no code forks — and can be
  extended vertical by vertical.
- The existing relationship with AppsGoLocal/AGL and Creatio implementations is the initial distribution
  channel; every current municipality becomes a qualified prospect.

---

## 3. Product and service scope

### 3.1 The six public pages

| Vertical | Route (clean static URL) | User | Core job | Primary outcome |
| --- | --- | --- | --- | --- |
| Licença Animal | `/licenca-animal/{guid}/pedido` | Citizen / pet owner | Register an animal and upload vaccination proof | Pet + licence + vaccination record created in Creatio |
| Movimento Associativo | `/movimento-associativo/{guid}/plano-anual` | Association | Submit an annual activity plan with activities and attachments | Annual plan + activities + files in Creatio |
| Movimento Associativo | `/movimento-associativo/{guid}/pedido-extraordinario` | Association | Request extraordinary support | Ad-hoc support request in Creatio |
| Movimento Associativo | `/movimento-associativo/{guid}/calendario-actividades` | Citizen / municipality / associations | Browse approved activities in a public calendar | Read-only visibility of accepted plans |
| Concursos Públicos | `/concursos-publicos/{guid}/concursos` | Supplier / citizen | Browse the municipality's tender catalogue | Paged tender catalogue excluding drafts |
| Concursos Públicos | `/concursos-publicos/{guid}/concursos/{id}` | Supplier | Read a tender and submit a bid with required documents | Tender detail + bid + documents in Creatio |

Shared public shell: `/erro` for unresolved organisations or Creatio failures, legacy `/LandingPage` URLs
301 to clean paths, Portuguese (pt-PT) copy and validation, WCAG 2.2 AA target, mobile support.

### 3.2 What is deliberately not in the product

- No accounts, login, registration or user sessions.
- No payments or payment gateway.
- No database, R2 bucket, outbox, retry queue or stored business data in the application.
- No operator/back-office surface; configuration is deployment-time (Cloudflare vars/secrets).
- No consent checkbox or privacy notice addition for MVP (existing page copy is preserved; legal review with
  each municipality remains a customer responsibility).
- No e-mail sending by the application; the existing “we will e-mail you” copy stays and **Creatio sends**
  the acknowledgements.

---

## 4. Customers and users

### Paying customer

**Municipalities (Câmaras Municipais)** — own the public service, the Creatio environment and the citizen
relationship. Buyer and contracting entity; typically already an AppsGoLocal/AGL/OutSystems/Creatio client.

### End users (free)

- **Citizens/pet owners** — register animals and track licensing.
- **Local associations** — submit plans and support requests; publish activities.
- **Suppliers** — discover tenders and submit proposals.

### Internal users

- AGL/AppsGoLocal operations: configures Cloudflare variables/secrets, monitors releases.
- Creatio administrators/implementers: configure organisation GUIDs, status GUIDs, process contracts and
  e-mail triggers.
- Support/account management: first-line contact for municipalities.

### Initial market and expansion

- **Beachhead:** Câmara Municipal do Barreiro and existing AppsGoLocal/AGL municipality accounts using
  Creatio/OutSystems for local public services.
- **Expansion:** other Portuguese municipalities (308 municipalities in Portugal), parish councils and
  municipal association networks; suppliers already using public tender portals.
- **Channel:** direct AGL/AppsGoLocal relationships, Creatio/OutSystems implementation partners, referral
  from the pilot, reference case study.

---

## 5. Value proposition and differentiation

- **Lower cost to serve:** Cloudflare Workers/edge with no database or bucket; no additional platform
  licence per form; infrastructure cost is effectively shared and near zero per municipality.
- **Creatio remains the source of truth:** no data migration, no dual-write, no new PII store; the
  municipality keeps its existing CRM investment and business rules.
- **Fast, safe change:** small SvelteKit codebase, automated unit/e2e tests, clean URLs, one-command
  validation, independent deployability per release.
- **Built for public service:** pt-PT-native messages, mobile-first layouts matching the existing visuals,
  accessible targets, clear error page with support reference, legacy links preserved via 301.
- **Secure by design:** server-side validation on every write, server-side Turnstile (bypass only via
  server configuration, never client input), organisation GUID verified against Creatio, no request data
  retained, secrets server-side only.
- **One platform, three verticals:** consistent look and operating model, while each vertical's write path
  and tests remain isolated.
- **PTP value-add:** the rebuild can fix known as-is gaps — enforce draft exclusion in the query, re-check
  Published status and deadline on the server, validate the bid server-side, and forward files directly
  with resolvable references rather than an OutSystems timer/outbox.

---

## 6. Business model and commercial approach

> Pricing and contract structure are to be confirmed with the PO; the principles and cost drivers below are
> the working baseline.

### Revenue streams

1. **Annual platform subscription per municipality** — covers hosting on Cloudflare, maintenance, security
   updates, minor configuration changes and access to the six landing pages. Optional per-vertical/add-on
   packaging can be tested with the pilot.
2. **One-time onboarding / migration fee** — discovery, Creatio configuration validation, status/colour
   mapping, UAT support, legacy URL communication.
3. **Optional support/SLA plan** — extended support hours, priority incident response, monitoring reports.
4. **Optional professional services** — custom Creatio process adaptation, additional pages or integrations.

End users (citizens, associations, suppliers) pay nothing.

### Pricing principles

- Anchor the annual fee below the combined OutSystems runtime/hosting and change-cost total the
  municipality would otherwise carry, while keeping a healthy engineering margin.
- Price per municipality, not per submission; avoid per-transaction friction on public services.
- Keep onboarding to a few days of configuration (not a custom project), so gross margin grows with the
  number of tenants.
- Confirm final figures with the pilot and first two prospects; do not publish a price list before the pilot
  proves support effort.

### Cost structure

| Cost | Nature | Notes |
| --- | --- | --- |
| Engineering (build + maintain) | Main cost | SvelteKit/Cloudflare development, tests, accessibility, security updates; agent-assisted delivery still needs human review |
| Cloudflare Worker + static assets | Very low / shared | Paid Workers plan, no D1/R2 required; one Worker serves all tenants |
| Cloudflare Turnstile | Free tier | Site/secret keys per environment |
| Creatio licensing/hosting | Customer-side / existing AGL agreement | Not resold by this product line; no new storage |
| Domain/DNS/TLS | Negligible | Managed at Cloudflare/AGL operations |
| Support and monitoring | Scales with tenants | Target ≤2 hours/month per municipality after onboarding |
| Security/a11y/QA | Periodic | Automated tests + scheduled audits |

### Illustrative unit economics (assumption — validate in pilot)

With no per-tenant database and a shared Worker, infrastructure cost per additional municipality is
effectively negligible; the marginal cost is onboarding and support time. A gross margin target of ≥70%
is realistic once onboarding is a repeatable configuration checklist and the application is maintained as
one product rather than per-customer forks. **All pricing, margin and support-hour figures are hypotheses
for validation with the PO and pilot municipality.**

### Go-to-market

1. **Pilot (Barreiro):** finish the six-page release, run UAT with the municipality and associations,
   validate Creatio e-mail/process behaviour, measure support effort.
2. **Proof assets:** anonymised case study, one-page service overview, short demo script with a configured
   GUID, UAT sign-off and availability/usage report.
3. **Land and expand:** offer the platform to existing AppsGoLocal/AGL municipalities; onboarding is:
   confirm Creatio environment, obtain organisation GUID, configure status/colour GUIDs, validate pages,
   communicate URL change (legacy redirects keep old links working).
4. **Partners:** Creatio/OutSystems implementation partners can bundle the landing pages into their
   municipality projects.
5. **Retention:** annual renewal based on uptime, support responsiveness, accessibility/security updates
   and easy change requests.

---

## 7. Operating model and governance

- **Product owner (AGL):** commercial priorities, pricing, acceptance sign-off, customer communication.
- **Technical lead / full-stack engineer:** architecture, feature delivery, code review, releases.
- **Creatio admin/implementer:** process contracts, status GUIDs, organisation setup, e-mail templates and
  production verification.
- **QA/accessibility reviewer (part-time):** UAT scripts, WCAG checks, regression on the six pages.
- **Operations:** Cloudflare account, domains/DNS, secrets/variables, monitoring, incident response.
- **Source control:** `AppsGoLocal/agl-landing-pages` (one repository for the app), `main` protected; every
  release validated with `pnpm validate` and e2e; no customer data in the repository.
- **No operator UI:** configuration changes are deployments, audited in Git/Cloudflare; this is a deliberate
  product constraint.
- **Decision log:** product decisions live in the plan and repository docs; scope changes go through the
  product owner before development.

---

## 8. Roadmap

Dates are indicative working weeks from plan start; the sequence is the commitment.

| Horizon | Focus | Outcomes |
| --- | --- | --- |
| **Weeks 1–3** | Complete PTP vertical (catalogue, detail, bid) on the existing platform; align Creatio config; contract + e2e tests | All six pages functionally complete against Dev Creatio; catalogue/detail/bid verified with test e-mail |
| **Weeks 3–4** | Platform verification and hardening: a11y WCAG 2.2 AA, performance, Turnstile real verification, server validation, error/security review, regression across all pages | `pnpm validate` + e2e green; accessibility/load baseline signed off; no critical security findings |
| **Week 5** | Release engineering and production setup: staging/production Cloudflare configuration, secrets, Turnstile keys, status GUIDs, domain, WAF/rate limits, observability, rollback plan | Production-ready Worker and tested rollback; deployment checklist signed |
| **Weeks 5–6** | UAT with Barreiro, pilot go-live, legacy redirect monitoring, Creatio e-mail verification, test-data cleanup | Municipality sign-off; production pilot live; incident/support runbook activated |
| **Weeks 7–12** | Onboard next 2–3 municipalities; pricing/packaging validation; support metrics review; roadmap intake | Repeatable onboarding playbook; first recurring revenue; measured infra/support economics |
| **Quarter 2+ (roadmap)** | Consent/privacy enhancement if approved, optional analytics, additional verticals, multi-language if required, SLA reporting | Product expansion driven by paying-customer demand |

---

## 9. Success metrics

### Delivery and quality

- All six routes live and accepted; every legacy `/LandingPage` token 301s to its clean path.
- Zero stored business data: no D1/R2/outbox bindings in the Worker.
- 100% of write actions covered by server-side validation and server-side Turnstile verification.
- WCAG 2.2 AA audit passed on all six pages; mobile and desktop layouts match the approved visual baseline.
- `pnpm validate` (types, unit, build) and e2e pass on `main`; production rollback tested.
- Error rate (users reaching `/erro`) below an agreed threshold (target <0.5% of page sessions).
- Performance baseline agreed (p95 server response under 1.5 s; calendar/catalogue first meaningful paint
  within target on 4G mobile).

### Business and operations

- UAT sign-off from the pilot municipality and at least one association/supplier user group.
- Production pilot stable for 30 days; Creatio acknowledgements/e-mails confirmed delivered.
- Onboarding time per new municipality ≤3 working days and no code fork.
- Support effort ≤2 h/month/municipality after stabilisation.
- At least 2 additional municipalities committed within 90 days of pilot go-live.
- Documented cost per tenant and gross margin tracked quarterly.

---

## 10. Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Creatio process/API contract gaps or tenant-specific status GUIDs | Submission failures or empty pages | Contract tests + live Dev smoke per vertical; configuration matrix per environment; confirm status GUIDs with Creatio admin in Phase 0; fail to `/erro` rather than pretending success |
| Creatio permissions hide verification data (e.g. some entities invisible to OData) | False “not saved” diagnosis | Agree a Creatio admin verification path per vertical (OData/UI) and document visibility limits; test with known test records |
| Production secrets/configuration handled incorrectly | Outage or data exposure | Cloudflare secrets only; `.dev.vars` ignored; config validation fails closed; deployment checklist; rotation runbook; no secrets in Git |
| Test data in Dev/UAT confused with production | Wrong records or privacy concerns | Dedicated Dev/UAT tenants; test e-mail `pedro.isidoro@peaceful-evolution.com`; cleanup list after each test cycle |
| Turnstile misconfiguration or outage | Writes blocked | Server-side fail-closed verification; explicit server-side bypass only for catastrophic incident/dev, default false; alerting; documented switch procedure |
| Accessibility or mobile regression | Public-service compliance/reputation | WCAG 2.2 AA checklist in every release; keyboard/mobile browser tests; periodic audit |
| Dependency on single Cloudflare/Creatio vendor or key person | Continuity risk | Documented gateway adapter; Infrastructure-as-config in Git; runbooks; standard open-source stack; cross-review |
| GDPR/consent expectations (no consent notice in MVP) | Legal challenge before production | Data minimisation/no storage in app; municipality/Creatio own data processing; DPO review with each municipality before launch; roadmap option to add notice/consent if required |
| Scope creep (extra pages/back office/payments) | Delivery delay | Written “not in scope” list above; product owner approval for any addition; roadmap intake |
| Support load above model | Margin erosion | Self-service onboarding checklist, clear error references, FAQ/runbook, measured support hours from pilot |
| Legacy links/bookmarks | Broken user journeys | 301 map for all six tokens; post-launch monitoring of legacy hits; communication kit for municipalities |

---

## 11. Immediate commercial actions (next 10 working days)

1. Confirm pilot scope, acceptance criteria and pricing envelope with the PO.
2. Confirm Creatio environments, credentials and per-environment GUID matrix with the Creatio administrator.
3. Complete the PTP release and run UAT with Câmara Municipal do Barreiro.
4. Agree the production launch window, support/SLA terms and data-protection checkpoint with the municipality.
5. Prepare the pilot case-study outline and a one-page offer for the next two municipality prospects.
6. Start the onboarding checklist as a reusable asset; time the first onboarding against it.
