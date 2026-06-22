import { createFolder, createSnippet } from "./factory";
import type { Folder, PortableFolder, PortableSnippet, PortableSnippetExport, Snippet, SnippetType, StoredData } from "./types";

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function asSnippetType(value: unknown): SnippetType {
  return value === "html" ? "html" : "text";
}

export function exportToPortableSnippetJson(data: StoredData): PortableSnippetExport {
  return {
    version: 7,
    folders: data.folders.map((folder): PortableFolder => ({
      name: folder.name,
      info: folder.info,
      app: "TEXT",
      snippets: folder.snippets.map((snippet): PortableSnippet => ({
        name: snippet.name,
        shortcut: snippet.shortcut,
        type: snippet.type,
        text: snippet.text,
        html: snippet.html
      }))
    }))
  };
}

export function stringifyPortableSnippetExport(data: StoredData): string {
  return `${JSON.stringify(exportToPortableSnippetJson(data), null, 2)}\n`;
}

export function parsePortableSnippetJson(json: string): PortableSnippetExport {
  let parsed: unknown;

  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("Import file is not valid JSON.");
  }

  const root = asRecord(parsed);
  if (!Array.isArray(root.folders)) {
    throw new Error("Import file must contain a folders array.");
  }

  return {
    version: 7,
    folders: root.folders.map((folderValue): PortableFolder => {
      const folder = asRecord(folderValue);
      const snippets = Array.isArray(folder.snippets) ? folder.snippets : [];

      return {
        name: asString(folder.name) || "Imported Folder",
        info: asString(folder.info),
        app: "TEXT",
        snippets: snippets.map((snippetValue): PortableSnippet => {
          const snippet = asRecord(snippetValue);
          const text = asString(snippet.text);

          return {
            name: asString(snippet.name) || "Imported Snippet",
            shortcut: asString(snippet.shortcut),
            type: asSnippetType(snippet.type),
            text,
            html: asString(snippet.html) || text
          };
        })
      };
    })
  };
}

export function importPortableSnippetExport(exportData: PortableSnippetExport): StoredData {
  const folders: Folder[] = exportData.folders.map((folder) => {
    const created = createFolder({
      name: folder.name,
      info: folder.info,
      snippets: []
    });

    const snippets: Snippet[] = folder.snippets.map((snippet) =>
      createSnippet({
        name: snippet.name,
        shortcut: snippet.shortcut,
        type: snippet.type,
        text: snippet.text,
        html: snippet.html
      })
    );

    return {
      ...created,
      app: "TEXT",
      snippets
    };
  });

  return {
    schemaVersion: 1,
    folders,
    selectedFolderId: folders[0]?.id,
    selectedSnippetId: folders[0]?.snippets[0]?.id
  };
}

export function parseAndImportPortableSnippetJson(json: string): StoredData {
  return importPortableSnippetExport(parsePortableSnippetJson(json));
}
