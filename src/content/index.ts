import {
  insertTextIntoCodeMirror,
  insertTextIntoContentEditable,
  insertTextIntoTextControl,
  replaceShortcutInCodeMirror,
  replaceShortcutInContentEditable,
  replaceShortcutInTextControl,
  type RuntimeSnippet,
  type TextControl
} from "./domInsertion";

const STORAGE_KEY = "easyMacroData";
const INSERT_MESSAGE = "EASYMACRO_INSERT_TEXT";
const EDITABLE_FOCUSED_MESSAGE = "EASYMACRO_EDITABLE_FOCUSED";

interface StoredSnippet {
  shortcut?: string;
  text?: string;
}

interface StoredFolder {
  disabled?: boolean;
  snippets?: StoredSnippet[];
}

interface StoredDataLite {
  folders?: StoredFolder[];
}

type EditableTarget = TextControl | HTMLElement;

let snippets: RuntimeSnippet[] = [];
let lastEditable: EditableTarget | null = null;
let lastTextSelection: { start: number; end: number } | undefined;
let lastContentEditableRange: Range | null = null;
let isReplacing = false;
let lastFocusNotificationAt = 0;

function isTextControl(element: Element | null): element is TextControl {
  if (element instanceof HTMLTextAreaElement) return !element.disabled && !element.readOnly;
  if (!(element instanceof HTMLInputElement)) return false;

  const editableTypes = new Set(["", "email", "number", "password", "search", "tel", "text", "url"]);
  return editableTypes.has(element.type) && !element.disabled && !element.readOnly;
}

function getContentEditableRoot(element: Element | null): HTMLElement | null {
  if (!(element instanceof HTMLElement)) return null;
  const root = element.isContentEditable ? element : element.closest<HTMLElement>("[contenteditable=''], [contenteditable='true']");
  return root && root.isContentEditable ? root : null;
}

function getEditableTarget(target: EventTarget | null): EditableTarget | null {
  if (!(target instanceof Element)) return null;
  if (isTextControl(target)) return target;
  return getContentEditableRoot(target);
}

function getFallbackEditableTarget(): EditableTarget | null {
  const codeMirror = document.querySelector<HTMLElement>(".CodeMirror-focused");
  if (codeMirror) return codeMirror;

  const candidates = document.querySelectorAll("textarea, input, [contenteditable=''], [contenteditable='true']");
  for (const candidate of candidates) {
    const editable = getEditableTarget(candidate);
    if (editable) return editable;
  }
  return null;
}

function notifyEditableFocused(): void {
  const now = Date.now();
  if (now - lastFocusNotificationAt < 250) return;
  lastFocusNotificationAt = now;
  void chrome.runtime?.sendMessage({ type: EDITABLE_FOCUSED_MESSAGE }).catch(() => undefined);
}

function rememberSelection(editable: EditableTarget | null): void {
  if (!editable) return;
  lastEditable = editable;
  notifyEditableFocused();

  if (isTextControl(editable)) {
    lastTextSelection =
      editable.selectionStart !== null && editable.selectionEnd !== null
        ? { start: editable.selectionStart, end: editable.selectionEnd }
        : undefined;
    return;
  }

  const selection = editable.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  if (editable.contains(range.commonAncestorContainer)) {
    lastContentEditableRange = range.cloneRange();
  }
}

function flattenSnippets(data: StoredDataLite | undefined): RuntimeSnippet[] {
  return (data?.folders ?? [])
    .filter((folder) => !folder.disabled)
    .flatMap((folder) => folder.snippets ?? [])
    .filter((snippet): snippet is Required<Pick<StoredSnippet, "shortcut" | "text">> => {
      return typeof snippet.shortcut === "string" && snippet.shortcut.length > 0 && typeof snippet.text === "string";
    })
    .map((snippet) => ({
      shortcut: snippet.shortcut,
      text: snippet.text
    }));
}

async function loadSnippetCache(): Promise<void> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return;
  const result = await chrome.storage.local.get(STORAGE_KEY);
  snippets = flattenSnippets(result[STORAGE_KEY] as StoredDataLite | undefined);
}

function handleInput(event: Event): void {
  if (isReplacing) return;

  const editable = getEditableTarget(event.target);
  if (!editable) return;

  rememberSelection(editable);
  isReplacing = true;
  try {
    if (replaceShortcutInCodeMirror(editable, snippets)) {
      return;
    }

    if (isTextControl(editable)) {
      replaceShortcutInTextControl(editable, snippets);
    } else {
      replaceShortcutInContentEditable(editable, snippets);
    }
  } finally {
    isReplacing = false;
    rememberSelection(editable);
  }
}

function insertText(text: string): boolean {
  const editable = lastEditable ?? getEditableTarget(document.activeElement) ?? getFallbackEditableTarget();
  if (!editable) return false;

  isReplacing = true;
  try {
    if (insertTextIntoCodeMirror(editable, text)) {
      return true;
    }

    if (isTextControl(editable)) {
      return insertTextIntoTextControl(editable, text, lastTextSelection);
    }
    return insertTextIntoContentEditable(editable, text, lastContentEditableRange);
  } finally {
    isReplacing = false;
    rememberSelection(editable);
  }
}

void loadSnippetCache();

document.addEventListener("focusin", (event) => rememberSelection(getEditableTarget(event.target)), true);
document.addEventListener("keyup", (event) => rememberSelection(getEditableTarget(event.target)), true);
document.addEventListener("mouseup", (event) => rememberSelection(getEditableTarget(event.target)), true);
document.addEventListener("selectionchange", () => rememberSelection(getEditableTarget(document.activeElement)), true);
document.addEventListener("input", handleInput, true);
rememberSelection(getEditableTarget(document.activeElement));

chrome.storage?.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return;
  if (changes[STORAGE_KEY]) {
    snippets = flattenSnippets(changes[STORAGE_KEY].newValue as StoredDataLite | undefined);
  }
});

chrome.runtime?.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  const record = message !== null && typeof message === "object" ? (message as Record<string, unknown>) : {};
  if (record.type !== INSERT_MESSAGE || typeof record.text !== "string") return false;

  const ok = insertText(record.text);
  sendResponse({ ok });
  return false;
});
