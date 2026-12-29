# Contributing to Isobar Weather (`weather-oss`)

Thank you for your interest in contributing. Bug fixes, documentation improvements, test coverage, and focused feature pull requests are welcome.

## Development Setup

### Prerequisites

- **Node.js 22+** (required for `node server.ts` native TypeScript stripping and `node:test`)
- **npm 10+** (or compatible package manager; `bun.lock` is also tracked if you prefer Bun)

### Local Installation

```bash
git clone https://github.com/mksreej-ctrl/weather-oss.git
cd weather-oss
cp .env.example .env
npm install
npm run dev
```

The application works without API keys using Open-Meteo live NWP data, the Windy v41 map embed fallback, and RainViewer radar tiles. See [README.md](README.md#configuration) for optional Windy API key configuration.

## Verification Before Opening a Pull Request

Run the full check suite locally before submitting a PR:

```bash
npm run check
```

This runs:
1. `npm run lint` — TypeScript type checking (`tsc --noEmit`)
2. `npm test` — unit tests for meteorological math and parsers (`src/utils/weatherMath.test.ts`)
3. `npm run test:integration` — offline Express API integration tests (`server.test.ts`)
4. `npm run build` — Vite production bundle check

## Pull Request Guidelines

- Keep pull requests focused on a single bug fix, feature, or documentation change.
- Follow existing code conventions: TypeScript strict typing, React functional components with hooks, Tailwind CSS utilities (avoid separate CSS files), and explicit `.ts` extensions for server-side imports in `server.ts`.
- Never commit `.env` files, API keys, tokens, or personal credentials.
- Add or update unit/integration tests when modifying `src/utils/weatherMath.ts` or `server.ts` routes.
- Never fabricate live weather readings, fallback mock values, or test output.

## Reporting Bugs and Requesting Features

- Use the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) template for defects and include steps to reproduce, active forecast provider/model, and browser/OS details.
- Use the [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml) template for enhancements.
- For security vulnerabilities, do **not** open a public issue—follow [SECURITY.md](SECURITY.md).

## Commit Style

Clear, imperative commit messages work best (Conventional Commits such as `fix:`, `feat:`, `docs:`, `test:`, `chore:` are encouraged so the changelog stays easy to maintain).

## Code of Conduct

All participation is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
