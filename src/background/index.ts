import { ensureStoredData } from "../shared/storage";

const EDITABLE_FOCUSED_MESSAGE = "EASYMACRO_EDITABLE_FOCUSED";
const INSERT_MESSAGE = "EASYMACRO_INSERT_TEXT";
const RELAY_INSERT_MESSAGE = "EASYMACRO_RELAY_INSERT_TEXT";
const CAN_INSERT_MESSAGE = "EASYMACRO_CAN_INSERT";
const FOCUSED_FRAMES_STORAGE_KEY = "easyMacroFocusedFrames";

interface FocusState {
  lastFrameId?: number;
  frames: number[];
}

const focusedFramesByTab = new Map<number, FocusState>();

function getFocusState(tabId: number): FocusState {
  const existing = focusedFramesByTab.get(tabId);
  if (existing) return existing;

  const next = { frames: [] };
  focusedFramesByTab.set(tabId, next);
  return next;
}

async function readStoredFocusStates(): Promise<Record<string, FocusState>> {
  if (!chrome.storage?.session) return {};
  const stored = await chrome.storage.session.get(FOCUSED_FRAMES_STORAGE_KEY);
  const value = stored[FOCUSED_FRAMES_STORAGE_KEY];
  return value && typeof value === "object" ? (value as Record<string, FocusState>) : {};
}

async function persistFocusState(tabId: number, state: FocusState): Promise<void> {
  if (!chrome.storage?.session) return;
  const states = await readStoredFocusStates();
  await chrome.storage.session.set({
    [FOCUSED_FRAMES_STORAGE_KEY]: {
      ...states,
      [tabId]: state
    }
  });
}

async function rememberFocusedFrame(sender: chrome.runtime.MessageSender): Promise<void> {
  const tabId = sender.tab?.id;
  const frameId = sender.frameId;
  if (typeof tabId !== "number" || typeof frameId !== "number") return;

  const state = getFocusState(tabId);
  state.lastFrameId = frameId;
  state.frames = [frameId, ...state.frames.filter((candidate) => candidate !== frameId)];
  await persistFocusState(tabId, state);
}

async function getRememberedFocusState(tabId: number): Promise<FocusState | undefined> {
  const inMemory = focusedFramesByTab.get(tabId);
  if (inMemory) return inMemory;

  const states = await readStoredFocusStates();
  const stored = states[String(tabId)];
  if (!stored) return undefined;

  focusedFramesByTab.set(tabId, {
    lastFrameId: stored.lastFrameId,
    frames: Array.isArray(stored.frames) ? stored.frames : []
  });
  return focusedFramesByTab.get(tabId);
}

async function sendInsertToFrame(tabId: number, frameId: number, text: string): Promise<boolean> {
  const response = await chrome.tabs
    .sendMessage(tabId, { type: INSERT_MESSAGE, text }, { frameId })
    .catch(() => undefined);
  return Boolean((response as { ok?: boolean } | undefined)?.ok);
}

function insertTextIntoPage(text: string, allowFallback: boolean): boolean {
  type TextControl = HTMLInputElement | HTMLTextAreaElement;
  type CodeMirrorPosition = { line: number; ch: number };
  type CodeMirrorEditor = {
    focus?: () => void;
    getCursor?: () => CodeMirrorPosition;
    getLine?: (line: number) => string;
    replaceSelection?: (replacement: string) => void;
  };
  type CodeMirrorElement = HTMLElement & { CodeMirror?: CodeMirrorEditor };

  const editableInputTypes = new Set(["", "email", "number", "password", "search", "tel", "text", "url"]);

  function dispatchInput(element: Element): void {
    const view = element.ownerDocument.defaultView;
    const event =
      typeof view?.InputEvent === "function"
        ? new InputEvent("input", { bubbles: true, inputType: "insertReplacementText" })
        : new Event("input", { bubbles: true });
    element.dispatchEvent(event);
  }

  function isTextControl(element: Element | null): element is TextControl {
    if (element instanceof HTMLTextAreaElement) return !element.disabled && !element.readOnly;
    if (!(element instanceof HTMLInputElement)) return false;
    return editableInputTypes.has(element.type) && !element.disabled && !element.readOnly;
  }

  function getContentEditableRoot(element: Element | null): HTMLElement | null {
    if (!(element instanceof HTMLElement)) return null;
    const root = element.isContentEditable ? element : element.closest<HTMLElement>("[contenteditable=''], [contenteditable='true']");
    return root && root.isContentEditable ? root : null;
  }

  function insertIntoCodeMirror(element: Element | null): boolean {
    const host =
      element?.closest<CodeMirrorElement>(".CodeMirror") ?? document.querySelector<CodeMirrorElement>(".CodeMirror-focused");
    const editor = host?.CodeMirror;
    if (!host || !editor?.replaceSelection) return false;

    editor.focus?.();
    editor.replaceSelection(text);
    dispatchInput(host);
    return true;
  }

  function insertIntoTextControl(control: TextControl): boolean {
    control.focus();
    const start = control.selectionStart ?? control.value.length;
    const end = control.selectionEnd ?? start;
    control.setRangeText(text, start, end, "end");
    dispatchInput(control);
    return true;
  }

  function insertIntoContentEditable(root: HTMLElement): boolean {
    root.focus();
    const selection = root.ownerDocument.getSelection();
    if (!selection) return false;

    if (selection.rangeCount === 0 || !root.contains(selection.getRangeAt(0).commonAncestorContainer)) {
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
    dispatchInput(root);
    return true;
  }

  function insertIntoElement(element: Element | null): boolean {
    if (insertIntoCodeMirror(element)) return true;
    if (isTextControl(element)) return insertIntoTextControl(element);

    const contentEditable = getContentEditableRoot(element);
    if (contentEditable) return insertIntoContentEditable(contentEditable);

    return false;
  }

  if (insertIntoElement(document.activeElement)) return true;
  if (!allowFallback) return false;

  const fallback =
    document.querySelector<CodeMirrorElement>(".CodeMirror-focused") ??
    document.querySelector<HTMLElement>(".cm-editor.cm-focused .cm-content[contenteditable='true']") ??
    Array.from(document.querySelectorAll("textarea, input, [contenteditable=''], [contenteditable='true']")).find((candidate) =>
      insertIntoElement(candidate)
    );

  return Boolean(fallback);
}

function canInsertIntoPage(allowFallback: boolean): boolean {
  type TextControl = HTMLInputElement | HTMLTextAreaElement;
  type CodeMirrorEditor = {
    replaceSelection?: (replacement: string) => void;
  };
  type CodeMirrorElement = HTMLElement & { CodeMirror?: CodeMirrorEditor };

  const editableInputTypes = new Set(["", "email", "number", "password", "search", "tel", "text", "url"]);

  function isVisible(element: Element): boolean {
    const rect = element.getBoundingClientRect();
    const style = element.ownerDocument.defaultView?.getComputedStyle(element);
    return rect.width > 0 && rect.height > 0 && style?.visibility !== "hidden" && style?.display !== "none";
  }

  function isTextControl(element: Element | null): element is TextControl {
    if (element instanceof HTMLTextAreaElement) return !element.disabled && !element.readOnly && isVisible(element);
    if (!(element instanceof HTMLInputElement)) return false;
    return editableInputTypes.has(element.type) && !element.disabled && !element.readOnly && isVisible(element);
  }

  function getContentEditableRoot(element: Element | null): HTMLElement | null {
    if (!(element instanceof HTMLElement)) return null;
    const root = element.isContentEditable ? element : element.closest<HTMLElement>("[contenteditable=''], [contenteditable='true']");
    return root && root.isContentEditable && isVisible(root) ? root : null;
  }

  function hasCodeMirrorTarget(element: Element | null): boolean {
    const host =
      element?.closest<CodeMirrorElement>(".CodeMirror") ?? document.querySelector<CodeMirrorElement>(".CodeMirror-focused");
    return Boolean(host?.CodeMirror?.replaceSelection && isVisible(host));
  }

  function canInsertIntoElement(element: Element | null): boolean {
    return hasCodeMirrorTarget(element) || isTextControl(element) || Boolean(getContentEditableRoot(element));
  }

  if (canInsertIntoElement(document.activeElement)) return true;
  if (!allowFallback) return false;

  if (document.querySelector<CodeMirrorElement>(".CodeMirror-focused")?.CodeMirror?.replaceSelection) return true;
  if (document.querySelector<HTMLElement>(".cm-editor.cm-focused .cm-content[contenteditable='true']")) return true;

  return Array.from(document.querySelectorAll("textarea, input, [contenteditable=''], [contenteditable='true']")).some((candidate) =>
    canInsertIntoElement(candidate)
  );
}

async function executeInsertScript(tabId: number, frameId: number | undefined, text: string, allowFallback: boolean): Promise<boolean> {
  const target: chrome.scripting.InjectionTarget =
    typeof frameId === "number" ? { tabId, frameIds: [frameId] } : { tabId, allFrames: true };
  const results = await chrome.scripting
    .executeScript({ target, world: "MAIN", func: insertTextIntoPage, args: [text, allowFallback] })
    .catch(() => []);
  return results.some((result) => result.result === true);
}

async function executeCanInsertScript(tabId: number, frameId: number | undefined, allowFallback: boolean): Promise<boolean> {
  const target: chrome.scripting.InjectionTarget =
    typeof frameId === "number" ? { tabId, frameIds: [frameId] } : { tabId, allFrames: true };
  const results = await chrome.scripting
    .executeScript({ target, world: "MAIN", func: canInsertIntoPage, args: [allowFallback] })
    .catch(() => []);
  return results.some((result) => result.result === true);
}

async function getTargetFrameIds(tabId: number): Promise<number[]> {
  const state = await getRememberedFocusState(tabId);
  return [
    ...(typeof state?.lastFrameId === "number" ? [state.lastFrameId] : []),
    ...(state?.frames ?? []),
    0
  ].filter((frameId, index, list) => list.indexOf(frameId) === index);
}

async function relayInsert(tabId: number, text: string): Promise<{ ok: boolean }> {
  const frameIds = await getTargetFrameIds(tabId);

  for (const frameId of frameIds) {
    if (await sendInsertToFrame(tabId, frameId, text)) {
      return { ok: true };
    }

    if (await executeInsertScript(tabId, frameId, text, true)) {
      return { ok: true };
    }
  }

  if (await executeInsertScript(tabId, undefined, text, false)) {
    return { ok: true };
  }

  return { ok: false };
}

async function canInsert(tabId: number): Promise<{ canInsert: boolean }> {
  const frameIds = await getTargetFrameIds(tabId);

  for (const frameId of frameIds) {
    if (await executeCanInsertScript(tabId, frameId, true)) {
      return { canInsert: true };
    }
  }

  if (await executeCanInsertScript(tabId, undefined, false)) {
    return { canInsert: true };
  }

  return { canInsert: false };
}

chrome.runtime.onInstalled.addListener(() => {
  void ensureStoredData();
});

chrome.runtime.onStartup.addListener(() => {
  void ensureStoredData();
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  const record = message !== null && typeof message === "object" ? (message as Record<string, unknown>) : {};

  if (record.type === EDITABLE_FOCUSED_MESSAGE) {
    void rememberFocusedFrame(sender).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (record.type === RELAY_INSERT_MESSAGE && typeof record.tabId === "number" && typeof record.text === "string") {
    void relayInsert(record.tabId, record.text).then(sendResponse);
    return true;
  }

  if (record.type === CAN_INSERT_MESSAGE && typeof record.tabId === "number") {
    void canInsert(record.tabId).then(sendResponse);
    return true;
  }

  return false;
});

chrome.tabs.onRemoved.addListener((tabId) => {
  focusedFramesByTab.delete(tabId);
});
