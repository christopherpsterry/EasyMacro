import { describe, expect, it } from "vitest";
import { flattenSnippets } from "../src/shared/library";
import { getDefaultData } from "../src/shared/seed";

describe("default seed data", () => {
  it("seeds a usable /test snippet", () => {
    const data = getDefaultData();
    const testSnippet = flattenSnippets(data, { includeDisabled: true }).find(({ snippet }) => snippet.shortcut === "/test");

    expect(testSnippet?.snippet.name).toBe("Test Snippet");
    expect(testSnippet?.snippet.text).toBe("Test Snippet");
  });

  it("uses original EasyMacro sample content", () => {
    const serialized = JSON.stringify(getDefaultData());

    expect(serialized).toContain("EasyMacro");
    expect(serialized).not.toMatch(/https?:\/\//i);
  });
});
