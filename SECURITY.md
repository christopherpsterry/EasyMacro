# Security Policy

## Supported Versions

This project is pre-1.0. Security fixes are expected to land on the default branch.

## Reporting A Vulnerability

Do not open a public issue for suspected security vulnerabilities. Instead, contact the maintainers privately through the repository owner's preferred security contact.

Please include:

- A short description of the issue.
- Reproduction steps.
- Affected browser/version, if relevant.
- Any proof-of-concept code or test page needed to reproduce the issue.

## Security Model

EasyMacro is a local-first browser extension:

- Snippets are stored in `chrome.storage.local`.
- The extension does not send snippet data to external services.
- Content scripts run on web pages so shortcuts and popup insertion can work in editable fields.
- Popup insertion may execute a small page-context script to support editor libraries such as CodeMirror.

Review permission changes carefully before release.
