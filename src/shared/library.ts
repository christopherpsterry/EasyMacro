import type { FlatSnippet, Folder, Snippet, StoredData } from "./types";

export function flattenSnippets(data: StoredData, options: { includeDisabled?: boolean } = {}): FlatSnippet[] {
  return data.folders.flatMap((folder) => {
    if (folder.disabled && !options.includeDisabled) return [];
    return folder.snippets.map((snippet) => ({ folder, snippet }));
  });
}

export function findFolder(data: StoredData, folderId: string | undefined): Folder | undefined {
  if (!folderId) return undefined;
  return data.folders.find((folder) => folder.id === folderId);
}

export function findSnippet(data: StoredData, snippetId: string | undefined): FlatSnippet | undefined {
  if (!snippetId) return undefined;

  for (const folder of data.folders) {
    const snippet = folder.snippets.find((candidate) => candidate.id === snippetId);
    if (snippet) return { folder, snippet };
  }

  return undefined;
}

export function getFirstSnippet(data: StoredData): FlatSnippet | undefined {
  return flattenSnippets(data, { includeDisabled: true })[0];
}

export function getSelectedSnippet(data: StoredData): FlatSnippet | undefined {
  return findSnippet(data, data.selectedSnippetId) ?? getFirstSnippet(data);
}

export function updateSnippet(data: StoredData, snippetId: string, updater: (snippet: Snippet) => Snippet): StoredData {
  return {
    ...data,
    folders: data.folders.map((folder) => ({
      ...folder,
      snippets: folder.snippets.map((snippet) => (snippet.id === snippetId ? updater(snippet) : snippet))
    }))
  };
}
