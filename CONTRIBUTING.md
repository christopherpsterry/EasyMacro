# Contributing

## Local Setup

```bash
npm install
npx playwright install chromium
```

## Development Loop

```bash
npm run build
npm test
npm run e2e
npm audit
```

Load `dist/` as an unpacked extension from `chrome://extensions` for manual testing.

## Pull Request Checklist

- Keep changes scoped to the feature or fix.
- Update tests for behavior changes.
- Run `npm run build`, `npm test`, `npm run e2e`, and `npm audit`.
- Do not commit generated folders such as `dist/`, `node_modules/`, `test-results/`, or local reference assets.
- Do not commit real customer snippets, personal data, API keys, screenshots from private systems, or exported snippet libraries containing sensitive content.

## Code Style

- Prefer TypeScript types over ad hoc object shapes when the data crosses modules.
- Keep extension message names explicit and stable.
- Keep snippet insertion plain-text unless a future feature explicitly adds rich HTML handling.
- Preserve the portable import/export shape while keeping EasyMacro's internal schema separate.
