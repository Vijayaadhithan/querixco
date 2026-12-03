# Querix AI website

TanStack Start, React and TypeScript website on Cloudflare Workers. Public pages
introduce Intelligent Search and Interactive Commerce; private surfaces provide
shopping demos and company/internal analytics.

## Development and release

```sh
npm ci
npm run dev
npm run check
```

`check` runs TypeScript, lint/format checks, tests, unused-code detection and the
production build. Individual commands are in [package.json](package.json).
`npm run deploy` builds and publishes the existing `querixco` Worker; preserve its
private bindings. Frontend releases go to both `origin/main` (GitLab) and
`github/main` (GitHub). Documentation-only changes do not require a Worker rebuild.

Analytics defaults to `http://localhost:8010` locally and `https://api.querix.co`
elsewhere. Use `.env.local` for an intentional local origin override. API keys must
never be in browser-exposed `VITE_*` variables. Commerce uses separate Worker secrets.

## Routes and code map

| Surface                    | Routes                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------- |
| Product pages              | `/`, `/products/search`, `/use-cases/conversational-commerce`                                            |
| Demo enquiry               | `/request-demo` prepares a reviewable email draft; it does not send it                                   |
| Developer docs             | `/developers` and its integration, commerce, platform, architecture, data-pipeline and operations guides |
| Private shopping           | `/commerce/login`, `/demo/commerce`, `/clothing`, `/beauty`, `/footwear`, `/fashion`                     |
| Shopping account/admin     | `/commerce/account`, `/commerce/admin`                                                                   |
| Private analytics          | `/analytics/:company/*`, `/internal/analytics/*`                                                         |
| Public Search health proxy | `/api/ready`                                                                                             |

TanStack routes live in `src/routes`; `__root.tsx` is the root layout and must retain
`<Outlet />`. Use `$id` for dynamic segments and `$.tsx` for splats. Do not add Next.js
`pages`/`app` conventions or edit generated `src/routeTree.gen.ts` manually.

| Responsibility                       | Location                                                 |
| ------------------------------------ | -------------------------------------------------------- |
| Commerce gateway and client logic    | `src/features/commerce/`                                 |
| Storefront UI                        | `src/components/commerce/`                               |
| Public design system                 | `src/components/marketing/marketing.css` (`qx-*` styles) |
| Analytics transport, auth and types  | `src/features/analytics/{api,auth,model,lib}/`           |
| Company/internal/shared analytics UI | `src/components/analytics/`                              |
| Search liveness proxy                | `src/routes/api/ready.ts`                                |

`/api/ready` calls the separate Search origin's `/api/v1/live` with a bounded timeout,
safe response fields and no caching. It does not check Commerce inference.

## Authenticated commerce

Configure ignored `.dev.vars` locally, or encrypted Worker secrets in production:

- `COMMERCE_API_URL`: commerce backend origin.
- `COMMERCE_API_TOKEN`: service identity with **portal scope only**, used for login exchange.
- `COMMERCE_SESSION_SECRET`: random signing secret of at least 32 characters.

Provision the identity and initial administrator using the backend's maintained
[operations guide](https://github.com/Vijayaadhithan/conversational_commerce/blob/main/docs/operations.md#private-tester-accounts).
Keep existing unrelated bindings. Model keys belong on the backend. Restart Vite after
changing local bindings and use one hostname consistently for cookies.

`/demo/commerce` shows the signed-in user's category grants. Shopping, history and admin
calls use individual revocable sessions in secure HttpOnly cookies. Backend ownership
and category checks apply on every request; conversation cookies also bind the user
and storefront. Password changes/resets and disabling revoke sessions. Grant changes
refresh on focus or within 30 seconds. Marketing pages remain public.

The storefront browses catalog collections before creating a conversation. Search
opens an assistant beside the product grid or in a mobile sheet. Filters use the same
task-scoped commands as typed refinements. Product details/comparison can use browse
fields directly; “Ask about this” carries the selected product reference. Similarity
from a browse card starts a new search rather than inventing conversation history.

The shortlist lasts only for the current department-page visit. New chat preserves
saved history; explicit deletion removes the selected conversation and replay data.
Cross-department handoffs prefill a request for review without copying preferences.
Prices remain historical and incomplete listing facts stay unknown. No current stock,
checkout or persistent account wishlist is offered.

The gateway handles `/api/commerce/*` in `src/server.ts`, keeps secrets server-side,
checks mutation origins, and forwards durable retry keys. Pending operations are bound
to their original session. SSE exposes validated progress/products/replies; `done`
confirms persistence. Disconnecting does not prove cancellation: recover with the same
key. Avoid displaying raw provider errors or treating HTTP 200 alone as stream success.

For validation, run `npm run check`, then test authenticated browsing, refinements,
comparison, shortlist, history, refresh/retry, category permissions and mobile layout.
Backend live evaluations are documented in its development guide. Public sample previews
are illustrative and do not substitute fictional data into live catalog responses.

## Analytics contracts

Credentials use the API's HttpOnly cookie; browser bundles receive no analytics API key
and private data is not server-rendered. Company and internal audiences stay separate.
Date filters, drill-through timestamps and workspace-checked return paths must retain
exact scope. URLs can contain filter/search text, never credentials.

During refresh/failure, retained results identify their applied selection. Disable
pagination/drill-through until that selection is current; never reuse results across
companies/audiences. Snapshot reports disclose their generation/source timestamps and
unsupported activity filters. Private routes remain outside public navigation/sitemaps.

## Design assets and documentation

Use the existing navy/blue palette and original brand artwork. Storefronts use a light
treatment; account and analytics retain their scoped themes. Public preview autoplay
pauses when hidden or interacted with and supports reduced motion. The opening animation
must fail open without hydration. `public/og-discovery.svg` is the social image source.

Keep [photo sources and attribution](docs/commerce-preview-photos.md) with the locally
hosted preview assets. Sample products/prices are illustrative, not stock claims.
Maintain this README, attribution and [AGENTS.md](AGENTS.md); keep generated diagnostics
out of Git rather than adding duplicate plans or release walkthroughs.
