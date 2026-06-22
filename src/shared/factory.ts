import { createId, nowIso } from "./ids";
import { textToHtml } from "./text";
import type { Folder, Snippet, SnippetType } from "./types";

interface SnippetInput {
  name: string;
  shortcut: string;
  text: string;
  type?: SnippetType;
  html?: string;
}

interface FolderInput {
  name: string;
  info?: string;
  disabled?: boolean;
  snippets?: SnippetInput[];
}

export function createSnippet(input: SnippetInput): Snippet {
  const timestamp = nowIso();
  const type = input.type ?? "text";

  return {
    id: createId("snippet"),
    name: input.name,
    shortcut: input.shortcut,
    type,
    text: input.text,
    html: input.html ?? (type === "html" ? textToHtml(input.text) : input.text),
    createdAt: timestamp,
    updatedAt: timestamp
  };
}

export function createFolder(input: FolderInput): Folder {
  const timestamp = nowIso();

  return {
    id: createId("folder"),
    name: input.name,
    info: input.info ?? "",
    app: "TEXT",
    disabled: input.disabled ?? false,
    snippets: (input.snippets ?? []).map(createSnippet),
    createdAt: timestamp,
    updatedAt: timestamp
  };
}
