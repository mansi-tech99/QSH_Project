# QSH Store — Full-Stack Test Report

- **Run date:** 19 December 2026
- **Environment:** Local Windows workstation
**Overall result:** Core automated checks and local runtime smoke tests passed, with the coverage limits below.

This report records checks actually run against the current workspace and locally running services. It is not a production certification or a formal acceptance sign-off against every line of the original SRS.

## Summary

| Area | Result |
| --- | --- |
| Workspace unit tests | Pass: 33 tests; web test command discovered 0 tests |
| API end-to-end tests | Pass: 3 tests |
| TypeScript typechecks | Pass: shared, API, and web |
| Lint | Pass: 0 errors, 5 non-blocking image optimization warnings |
| Web production build | Pass |
| Prisma schema validation | Pass |
| Web page route smoke test | Pass: 44 of 44 routes returned 2xx |
| Live API and MongoDB health | Pass: API healthy; MongoDB reported live and configured |
| Full API production build | Not run; the existing API process was left running |

## Automated checks

### Tests

- `npm test` — **Pass**.
  - Shared package: 5 tests passed.
  - API unit suite: 28 tests passed across 8 suites.
  - Web suite: command exited successfully but discovered **0 tests**.
- `npm run test:e2e -w @qsh/api` — **Pass**, 3 API HTTP/security/pipeline tests passed. These tests use a mocked Prisma provider and do not replace the live database health check.

### Static checks

- `npm run typecheck` — **Pass** for shared, API, and web workspaces.
- `npm run lint` — **Pass**, with 0 errors and 5 warnings about `<img>` elements that could use optimized image components.
- `npm run prisma:validate -w @qsh/api` — **Pass**; `schema.prisma` is valid. Prisma emits a non-blocking deprecation warning for the existing `package.json#prisma` configuration.

The web lint command initially had no ESLint 9 flat configuration. A Next.js flat config was added. Two API lint errors found during the same check were corrected: an unused validator import was removed and the sandbox HMAC helper now uses a static Node crypto import.

### Production web build

- `npm run build -w @qsh/web` — **Pass**.
- Next.js compiled the production bundle, completed type validation, and generated all 43 static-generation tasks. The build reported the same 5 non-blocking `<img>` optimization warnings as lint.

The full root `npm run build` and a fresh API build were not run because the existing API server was left active; the API build writes to the directory used by that process. The web production build was run separately with no competing Next.js server.

## Local runtime checks

The existing API was available on port 4000. Its public health endpoint returned HTTP 200 and reported:

- API service: `qsh-store-api`
- MongoDB: `live`, configured

The following read-only API endpoints returned HTTP 200:

- `GET /api/v1/categories`
- `GET /api/v1/products`
- `GET /api/v1/products/homepage-sections`
- `GET /api/v1/settings/storefront`

The web production server was started temporarily after the build. **All 44 page routes** found under `apps/web/src/app` returned a 2xx response, including storefront and admin pages. Dynamic routes were checked with placeholder slugs or IDs. The temporary server was stopped after verification.

## Coverage limits and follow-up

- Route checks verify that pages resolve and render an HTTP response; they do not prove every client-side interaction or authenticated admin workflow.
- The web workspace currently has no automated test files matching its configured test command. Add browser-based tests for sign-in, catalog/cart interactions, checkout, and admin workflows.
- No real payment, refund, email, SMS, shipping, or media-provider transactions were triggered. These require sandbox/live provider credentials and can have external side effects.
- No database writes or seed operations were performed during this test run. MongoDB connectivity was verified through the API health check.
- A fresh API production build was not performed; API typecheck, unit tests, e2e tests, and live health/catalog endpoint checks passed.
- The 5 image optimization warnings and Prisma configuration deprecation warning remain non-blocking follow-up items.

## Conclusion

The local storefront production build, all 44 page-route smoke checks, API health/catalog checks, Prisma validation, typechecks, lint, and available automated tests passed. The verified environment is functioning for these checks, but a complete production-readiness claim requires web interaction tests, a fresh API build, and sandbox testing of external integrations.

For the system architecture and setup instructions, see the [project overview](./PROJECT_OVERVIEW.md).
