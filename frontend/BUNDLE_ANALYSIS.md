# Bundle Size & Performance Analysis (Day 16)

This document covers the Webpack (via Create React App) production build configuration, `source-map-explorer` setup, dependency audit, optimization applied, and a template for recording final bundle size and performance metrics once built locally or in GitHub Actions.

---

## 1. Webpack (CRA) Production Build Configuration

Create React App (`react-scripts` 5.0.1) wraps Webpack 5 with production optimizations (minification via Terser, tree-shaking, CSS extraction, and content-hashed filenames).

Added [`frontend/.env.production`](./.env.production):

```env
GENERATE_SOURCEMAP=true
INLINE_RUNTIME_CHUNK=false
REACT_APP_API_URL=/api
```

- `GENERATE_SOURCEMAP=true` keeps `.js.map` files emitted during `npm run build` so `source-map-explorer` can map minified bytes back to source modules and dependencies.
- `INLINE_RUNTIME_CHUNK=false` emits the Webpack runtime as a separate cacheable chunk.

---

## 2. `source-map-explorer` Scripts

Added `source-map-explorer` (`^2.5.3`) to `devDependencies` in [`frontend/package.json`](./package.json) along with the following npm scripts:

| Script | Command | Purpose |
| --- | --- | --- |
| `npm run build` | `react-scripts build` | Creates the production bundle in `build/` with source maps |
| `npm run analyze` | `source-map-explorer "build/static/js/*.js"` | Opens the interactive treemap breakdown |
| `npm run analyze:html` | `source-map-explorer "build/static/js/*.js" --html build/bundle-report.html` | Exports a standalone HTML bundle report |
| `npm run analyze:json` | `source-map-explorer "build/static/js/*.js" --json build/bundle-report.json` | Exports raw JSON size data for tracking/CI |
| `npm run build:analyze` | `npm run build && npm run analyze:html` | Builds and generates the HTML report in one command |

### Running Locally

```powershell
cd frontend
npm install
npm run build:analyze
```

Then open `frontend/build/bundle-report.html` in a browser.

> **Security note:** If you serve `frontend/build/` publicly, strip `build/static/js/*.map` after running `source-map-explorer` (or keep `GENERATE_SOURCEMAP=false` in the final container build stage).

---

## 3. Dependency Audit & Optimization

Before optimization, `frontend/package.json` had the following runtime dependencies:

| Package | Version | Role | Action Taken |
| --- | --- | --- | --- |
| `react` | `^18.3.1` | Core UI runtime | Kept (required) |
| `react-dom` | `^18.3.1` | DOM renderer | Kept (required) |
| `react-scripts` | `5.0.1` | CRA / Webpack build toolchain (build-time) | Kept (required) |
| `axios` | `^1.7.9` | HTTP client used only in `src/services/todoApi.js` | **Removed — replaced with native `fetch` wrapper** |

### Why `axios` Was Replaced

- `axios` was only imported in one file (`frontend/src/services/todoApi.js`) for simple JSON `GET`, `POST`, and `DELETE` requests with a JWT `Authorization` header and 401 handling.
- Replaced with a lightweight native `fetch` client in [`src/services/todoApi.js`](./src/services/todoApi.js) that preserves:
  - `Authorization: Bearer <token>` injection
  - 10-second request timeout via `AbortController`
  - 401 auto-logout via `setUnauthorizedHandler`
  - Compatible error shape (`error.response = { status, data }`, `error.config = { url }`) so `App.js` and `todoUtils.js` required no changes.

---

## 4. Final Bundle Size & Performance Metrics

> **Pending measurement:** Dependencies were intentionally **not** installed locally in this GitHub-ready workspace. Run `npm install && npm run build:analyze` locally — or inspect the `bundle-analysis-report` artifact produced by [`.github/workflows/bundle-analysis.yml`](../.github/workflows/bundle-analysis.yml) — and fill in the exact values below.

### Bundle Size Comparison

| Asset | Before (with `axios`) | After (native `fetch`) | Delta |
| --- | --- | --- | --- |
| `main.<hash>.js` (gzip) | _TBD (from `npm run build`)_ | _TBD (from `npm run build`)_ | _TBD_ |
| `main.<hash>.css` (gzip) | _TBD (from `npm run build`)_ | _TBD (from `npm run build`)_ | _TBD_ |
| Total JS (parsed / unminified) | _TBD (from `source-map-explorer`)_ | _TBD (from `source-map-explorer`)_ | _TBD_ |
| `axios` share in bundle | _TBD (from `source-map-explorer`)_ | `0 B` (removed) | _100% removed_ |

### Lighthouse / Web Vitals Targets

| Metric | Target | Measured |
| --- | --- | --- |
| First Contentful Paint (FCP) | `< 1.8 s` | _TBD_ |
| Largest Contentful Paint (LCP) | `< 2.5 s` | _TBD_ |
| Total Blocking Time (TBT) | `< 200 ms` | _TBD_ |
| Cumulative Layout Shift (CLS) | `< 0.1` | _TBD_ |
