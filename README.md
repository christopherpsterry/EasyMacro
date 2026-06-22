# EasyMacro

EasyMacro is a local-first Chrome extension for managing text snippets and expanding shortcuts such as `/test` into reusable text. It includes a dashboard, folders, popup search/preview, plain-text insertion, and import/export support for a portable snippet JSON shape.

## Features

- Manifest V3 Chrome extension built with React, TypeScript, and Vite.
- Local snippet storage with `chrome.storage.local`.
- Dashboard for folders, snippets, labels, shortcuts, preview, duplicate/move/delete, and import/export.
- Popup search and folder browsing with snippet preview and explicit insertion.
- Shortcut expansion in inputs, textareas, contenteditable fields, iframes, and common CodeMirror-style editors.
- Import/export JSON format for a simple folder/snippet structure.
- Seed data is EasyMacro-original.

## Current Scope

EasyMacro intentionally supports plain-text insertion only. Imported `html` fields are preserved for export compatibility, but rich HTML insertion, forms, formulas, dynamic commands, and snippet scripting are out of scope for this MVP.

## Requirements

- Node.js 22 or newer.
- Chrome or Chromium for loading the unpacked extension.
- Playwright Chromium for e2e tests.

## Setup

```bash
npm install
npx playwright install chromium
```

## Development

```bash
npm run dev
```

The Vite dev server is useful for UI iteration, but Chrome extension APIs only work when the built extension is loaded in Chrome.

## Build And Load In Chrome

```bash
npm run build
```

Then load the generated `dist/` folder:

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click Load unpacked.
4. Select the `dist/` folder.

After manifest or content-script changes, reload the extension from `chrome://extensions`. If testing on a tab that was open before the reload, refresh that page or use the popup insertion fallback.

## Test Commands

```bash
npm run build
npm test
npm run e2e
npm audit
```

`npm run e2e` loads the built extension from `dist/`, so run `npm run build` first.

## Import And Export

Exports use this public shape:

```json
{
  "version": 7,
  "folders": [
    {
      "name": "Folder",
      "info": "",
      "app": "TEXT",
      "snippets": [
        {
          "name": "Snippet",
          "shortcut": "/shortcut",
          "type": "text",
          "text": "Inserted text",
          "html": "Inserted text"
        }
      ]
    }
  ]
}
```

Import replaces the current local library after confirmation. Unsupported dynamic commands are kept as literal text.

## Privacy

EasyMacro stores snippets locally in Chrome storage. It does not include analytics, external services, telemetry, or network calls. See [PRIVACY.md](./docs/PRIVACY.md).

## Repository Notes

Local reference assets used during development are intentionally ignored and should not be committed to the public repository.

## License

MIT. See [LICENSE](./LICENSE).
