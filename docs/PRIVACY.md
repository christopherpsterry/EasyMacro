# Privacy

EasyMacro is designed as a local-first Chrome extension.

## Data Stored

EasyMacro stores the following in Chrome local storage:

- Folders.
- Snippet labels.
- Snippet shortcuts.
- Snippet text.
- Preserved `html` fields from imported/exported snippet files.
- Current dashboard selection state.

The background service worker may also keep temporary per-tab focus metadata in Chrome session storage so popup insertion can target the last focused editor. This metadata is not meaningful outside the local browser session.

## Data Transmission

EasyMacro does not send snippet data, browsing data, or usage data to external servers. There is no analytics, telemetry, account system, or remote sync in this MVP.

## Permissions

EasyMacro requests:

- `storage` to save snippet data locally.
- `tabs` and `activeTab` to identify the active page for popup insertion.
- `scripting` to support insertion into pages and editor libraries when content scripts cannot directly access page-owned editor objects.
- `<all_urls>` so shortcut expansion can work across normal websites that allow extension content scripts.

## User Control

Users can export their snippets from the dashboard, import a compatible JSON file, or remove the extension to delete extension-managed local data from Chrome.
