export type SnippetType = "text" | "html";

export interface Snippet {
  id: string;
  name: string;
  shortcut: string;
  type: SnippetType;
  text: string;
  html: string;
  createdAt: string;
  updatedAt: string;
}

export interface Folder {
  id: string;
  name: string;
  info: string;
  app: "TEXT";
  disabled: boolean;
  snippets: Snippet[];
  createdAt: string;
  updatedAt: string;
}

export interface StoredData {
  schemaVersion: 1;
  folders: Folder[];
  selectedFolderId?: string;
  selectedSnippetId?: string;
}

export interface PortableSnippet {
  name: string;
  shortcut: string;
  type: SnippetType;
  text: string;
  html: string;
}

export interface PortableFolder {
  name: string;
  info: string;
  app: "TEXT";
  snippets: PortableSnippet[];
}

export interface PortableSnippetExport {
  version: 7;
  folders: PortableFolder[];
}

export interface FlatSnippet {
  folder: Folder;
  snippet: Snippet;
}
