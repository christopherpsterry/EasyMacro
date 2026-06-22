# Release Checklist

1. Run verification:

   ```bash
   npm run build
   npm test
   npm run e2e
   npm audit
   ```

2. Load `dist/` in Chrome and manually check:

   - Shortcut expansion in a normal input.
   - Popup preview and insertion.
   - Disabled insert state on a page without editable fields.
   - Dashboard create/edit/delete flows.
   - Import and export.

3. Confirm `public/manifest.json` has the intended version and permissions.
4. Confirm no private reference files or exported snippet data are staged.
5. Create the release archive from `dist/` only.
