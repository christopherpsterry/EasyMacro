import { flattenSnippets } from "./library";
import type { StoredData } from "./types";

export interface ValidationResult {
  errorsBySnippetId: Record<string, string[]>;
  warningsBySnippetId: Record<string, string[]>;
}

function addMessage(target: Record<string, string[]>, id: string, message: string): void {
  target[id] = [...(target[id] ?? []), message];
}

export function validateLibrary(data: StoredData): ValidationResult {
  const result: ValidationResult = {
    errorsBySnippetId: {},
    warningsBySnippetId: {}
  };
  const snippets = flattenSnippets(data, { includeDisabled: true });

  for (const { snippet } of snippets) {
    if (!snippet.name.trim()) {
      addMessage(result.errorsBySnippetId, snippet.id, "Label is required.");
    }

    if (!snippet.shortcut.trim()) {
      addMessage(result.errorsBySnippetId, snippet.id, "Shortcut is required.");
    } else if (!snippet.shortcut.startsWith("/")) {
      addMessage(result.errorsBySnippetId, snippet.id, "Shortcut should start with /.");
    }
  }

  for (let index = 0; index < snippets.length; index += 1) {
    const current = snippets[index].snippet;
    const currentShortcut = current.shortcut.trim();
    if (!currentShortcut) continue;

    for (let nextIndex = index + 1; nextIndex < snippets.length; nextIndex += 1) {
      const next = snippets[nextIndex].snippet;
      const nextShortcut = next.shortcut.trim();
      if (!nextShortcut) continue;

      if (currentShortcut === nextShortcut) {
        const message = `Shortcut duplicates "${next.name}".`;
        addMessage(result.errorsBySnippetId, current.id, message);
        addMessage(result.errorsBySnippetId, next.id, `Shortcut duplicates "${current.name}".`);
      } else if (currentShortcut.startsWith(nextShortcut) || nextShortcut.startsWith(currentShortcut)) {
        const message = `Shortcut may conflict with "${next.name}".`;
        addMessage(result.warningsBySnippetId, current.id, message);
        addMessage(result.warningsBySnippetId, next.id, `Shortcut may conflict with "${current.name}".`);
      }
    }
  }

  return result;
}
