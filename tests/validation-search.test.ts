import { describe, expect, it } from "vitest";
import { createFolder } from "../src/shared/factory";
import { getDefaultData } from "../src/shared/seed";
import { searchSnippets } from "../src/shared/search";
import type { StoredData } from "../src/shared/types";
import { validateLibrary } from "../src/shared/validation";

describe("search and validation", () => {
  it("finds snippets by shortcut and label", () => {
    const data = getDefaultData();

    expect(searchSnippets(data, "/test")[0].snippet.name).toBe("Test Snippet");
    expect(searchSnippets(data, "quick")[0].snippet.shortcut).toBe("/reply");
  });

  it("reports duplicate shortcuts and prefix conflicts", () => {
    const folder = createFolder({
      name: "Conflicts",
      snippets: [
        { name: "One", shortcut: "/case", text: "One" },
        { name: "Two", shortcut: "/case", text: "Two" },
        { name: "Three", shortcut: "/cases", text: "Three" }
      ]
    });
    const data: StoredData = {
      schemaVersion: 1,
      folders: [folder],
      selectedFolderId: folder.id,
      selectedSnippetId: folder.snippets[0].id
    };

    const validation = validateLibrary(data);

    expect(validation.errorsBySnippetId[folder.snippets[0].id]).toContain('Shortcut duplicates "Two".');
    expect(validation.warningsBySnippetId[folder.snippets[0].id]).toContain('Shortcut may conflict with "Three".');
  });
});
