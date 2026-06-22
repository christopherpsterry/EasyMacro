import { describe, expect, it } from "vitest";
import {
  exportToPortableSnippetJson,
  parseAndImportPortableSnippetJson,
  parsePortableSnippetJson
} from "../src/shared/serialization";

const compatibleExport = {
  version: 7,
  folders: [
    {
      name: "Imported",
      info: "Imported snippets",
      app: "TEXT",
      snippets: [
        {
          name: "Plain",
          shortcut: "/plain",
          type: "text",
          text: "Plain text",
          html: "Plain text"
        },
        {
          name: "Unsupported command stays literal",
          shortcut: "/form",
          type: "html",
          text: "Hi {formtext: name=customer}, total is ${=price * quantity}.",
          html: "<p>Hi {formtext: name=customer}, total is ${=price * quantity}.</p>"
        }
      ]
    }
  ]
};

describe("portable snippet serialization", () => {
  it("imports folders and preserves unsupported commands as literal text", () => {
    const data = parseAndImportPortableSnippetJson(JSON.stringify(compatibleExport));

    expect(data.folders).toHaveLength(1);
    expect(data.folders[0].name).toBe("Imported");
    expect(data.folders[0].snippets[1].text).toContain("{formtext: name=customer}");
    expect(data.folders[0].snippets[1].html).toContain("${=price * quantity}");
  });

  it("exports only the compatible public shape", () => {
    const data = parseAndImportPortableSnippetJson(JSON.stringify(compatibleExport));
    const exported = exportToPortableSnippetJson(data);

    expect(exported.version).toBe(7);
    expect(exported.folders[0]).toEqual({
      name: "Imported",
      info: "Imported snippets",
      app: "TEXT",
      snippets: compatibleExport.folders[0].snippets
    });
    expect(JSON.stringify(exported)).not.toContain("schemaVersion");
    expect(JSON.stringify(exported)).not.toContain("createdAt");
  });

  it("rejects JSON without a folders array", () => {
    expect(() => parsePortableSnippetJson("{\"version\":7}")).toThrow("folders array");
  });
});
