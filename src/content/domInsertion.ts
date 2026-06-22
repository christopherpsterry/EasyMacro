export interface RuntimeSnippet {
  shortcut: string;
  text: string;
}

export type TextControl = HTMLInputElement | HTMLTextAreaElement;

interface CodeMirrorPosition {
  line: number;
  ch: number;
}

interface CodeMirrorEditor {
  focus?: () => void;
  getCursor?: () => CodeMirrorPosition;
  getLine?: (line: number) => string;
  replaceRange?: (replacement: string, from: CodeMirrorPosition, to: CodeMirrorPosition) => void;
  replaceSelection?: (replacement: string) => void;
}

interface CodeMirrorElement extends HTMLElement {
  CodeMirror?: CodeMirrorEditor;
}

export function findExpansionMatch(textBeforeCursor: string, snippets: RuntimeSnippet[]): RuntimeSnippet | undefined {
  return snippets
    .filter((snippet) => snippet.shortcut.length > 0 && textBeforeCursor.endsWith(snippet.shortcut))
    .sort((a, b) => b.shortcut.length - a.shortcut.length)[0];
}

function dispatchReplacementInput(element: Element): void {
  const view = element.ownerDocument.defaultView;
  const event =
    typeof view?.InputEvent === "function"
      ? new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" })
      : new Event("input", { bubbles: true });
  element.dispatchEvent(event);
}

function getCodeMirrorFromElement(element: Element | null): { host: CodeMirrorElement; editor: CodeMirrorEditor } | null {
  const host = element?.closest<CodeMirrorElement>(".CodeMirror") ?? document.querySelector<CodeMirrorElement>(".CodeMirror-focused");
  const editor = host?.CodeMirror;
  return host && editor ? { host, editor } : null;
}

function isInsideCodeMirror(element: Element): boolean {
  return Boolean(element.closest(".CodeMirror"));
}

export function replaceShortcutInCodeMirror(element: Element, snippets: RuntimeSnippet[]): boolean {
  const codeMirror = getCodeMirrorFromElement(element);
  const cursor = codeMirror?.editor.getCursor?.();
  if (!codeMirror || !cursor) return false;

  const line = codeMirror.editor.getLine?.(cursor.line) ?? "";
  const beforeCursor = line.slice(0, cursor.ch);
  const match = findExpansionMatch(beforeCursor, snippets);
  if (!match || !codeMirror.editor.replaceRange) return false;

  codeMirror.editor.replaceRange(match.text, { line: cursor.line, ch: cursor.ch - match.shortcut.length }, cursor);
  codeMirror.editor.focus?.();
  dispatchReplacementInput(codeMirror.host);
  return true;
}

export function insertTextIntoCodeMirror(element: Element, text: string): boolean {
  const codeMirror = getCodeMirrorFromElement(element);
  if (!codeMirror?.editor.replaceSelection) return false;

  codeMirror.editor.focus?.();
  codeMirror.editor.replaceSelection(text);
  dispatchReplacementInput(codeMirror.host);
  return true;
}

export function replaceShortcutInTextControl(control: TextControl, snippets: RuntimeSnippet[]): boolean {
  if (replaceShortcutInCodeMirror(control, snippets)) return true;
  if (isInsideCodeMirror(control)) return false;

  const cursor = control.selectionStart;
  const selectionEnd = control.selectionEnd;
  if (cursor === null || selectionEnd === null || cursor !== selectionEnd) return false;

  const beforeCursor = control.value.slice(0, cursor);
  const match = findExpansionMatch(beforeCursor, snippets);
  if (!match) return false;

  control.setRangeText(match.text, cursor - match.shortcut.length, cursor, "end");
  dispatchReplacementInput(control);
  return true;
}

export function insertTextIntoTextControl(control: TextControl, text: string, selection?: { start: number; end: number }): boolean {
  if (insertTextIntoCodeMirror(control, text)) return true;
  if (isInsideCodeMirror(control)) return false;

  control.focus();

  if (selection) {
    control.setSelectionRange(selection.start, selection.end);
  }

  const start = control.selectionStart ?? control.value.length;
  const end = control.selectionEnd ?? start;
  control.setRangeText(text, start, end, "end");
  dispatchReplacementInput(control);
  return true;
}

function getSelectionForRoot(root: HTMLElement): Selection | null {
  const selection = root.ownerDocument.getSelection();
  if (!selection || selection.rangeCount === 0 || !selection.isCollapsed) return null;

  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;

  return selection;
}

function getTextBeforeCaret(root: HTMLElement, range: Range): string {
  const before = range.cloneRange();
  before.selectNodeContents(root);
  before.setEnd(range.endContainer, range.endOffset);
  return before.toString();
}

function findTextPosition(root: HTMLElement, characterOffset: number): { node: Node; offset: number } {
  if (characterOffset <= 0) return { node: root, offset: 0 };

  const view = root.ownerDocument.defaultView;
  const showText = view?.NodeFilter?.SHOW_TEXT ?? 4;
  const walker = root.ownerDocument.createTreeWalker(root, showText);
  let remaining = characterOffset;
  let current = walker.nextNode();

  while (current) {
    const length = current.textContent?.length ?? 0;
    if (remaining <= length) {
      return { node: current, offset: remaining };
    }
    remaining -= length;
    current = walker.nextNode();
  }

  return { node: root, offset: root.childNodes.length };
}

export function replaceShortcutInContentEditable(root: HTMLElement, snippets: RuntimeSnippet[]): boolean {
  const selection = getSelectionForRoot(root);
  if (!selection) return false;

  const range = selection.getRangeAt(0);
  const beforeCursor = getTextBeforeCaret(root, range);
  const match = findExpansionMatch(beforeCursor, snippets);
  if (!match) return false;

  const startOffset = beforeCursor.length - match.shortcut.length;
  const start = findTextPosition(root, startOffset);
  const replacementRange = range.cloneRange();
  replacementRange.setStart(start.node, start.offset);
  replacementRange.deleteContents();

  const inserted = root.ownerDocument.createTextNode(match.text);
  replacementRange.insertNode(inserted);
  replacementRange.setStartAfter(inserted);
  replacementRange.collapse(true);
  selection.removeAllRanges();
  selection.addRange(replacementRange);
  dispatchReplacementInput(root);
  return true;
}

export function insertTextIntoContentEditable(root: HTMLElement, text: string, savedRange?: Range | null): boolean {
  root.focus();

  const selection = root.ownerDocument.getSelection();
  if (!selection) return false;

  if (savedRange && root.contains(savedRange.commonAncestorContainer)) {
    selection.removeAllRanges();
    selection.addRange(savedRange);
  } else if (selection.rangeCount === 0 || !root.contains(selection.getRangeAt(0).commonAncestorContainer)) {
    const range = root.ownerDocument.createRange();
    range.selectNodeContents(root);
    range.collapse(false);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  const range = selection.getRangeAt(0);
  range.deleteContents();
  const inserted = root.ownerDocument.createTextNode(text);
  range.insertNode(inserted);
  range.setStartAfter(inserted);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
  dispatchReplacementInput(root);
  return true;
}
