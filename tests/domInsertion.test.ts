import { describe, expect, it } from "vitest";
import {
  findExpansionMatch,
  insertTextIntoCodeMirror,
  insertTextIntoContentEditable,
  insertTextIntoTextControl,
  replaceShortcutInCodeMirror,
  replaceShortcutInContentEditable,
  replaceShortcutInTextControl
} from "../src/content/domInsertion";

const snippets = [
  { shortcut: "/test", text: "Test Snippet" },
  { shortcut: "/testing", text: "Longer Snippet" }
];

describe("DOM insertion", () => {
  it("uses the longest matching shortcut", () => {
    expect(findExpansionMatch("Hello /testing", snippets)?.text).toBe("Longer Snippet");
  });

  it("replaces shortcuts in inputs", () => {
    const input = document.createElement("input");
    document.body.append(input);
    input.value = "Hello /test";
    input.setSelectionRange(input.value.length, input.value.length);

    expect(replaceShortcutInTextControl(input, snippets)).toBe(true);
    expect(input.value).toBe("Hello Test Snippet");
  });

  it("inserts selected text in textareas", () => {
    const textarea = document.createElement("textarea");
    document.body.append(textarea);
    textarea.value = "Hello world";
    textarea.setSelectionRange(6, 11);

    expect(insertTextIntoTextControl(textarea, "there")).toBe(true);
    expect(textarea.value).toBe("Hello there");
  });

  it("replaces shortcuts in contenteditable elements", () => {
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    editable.textContent = "Hello /test";
    document.body.append(editable);

    const textNode = editable.firstChild as Text;
    const range = document.createRange();
    range.setStart(textNode, textNode.textContent?.length ?? 0);
    range.collapse(true);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);

    expect(replaceShortcutInContentEditable(editable, snippets)).toBe(true);
    expect(editable.textContent).toBe("Hello Test Snippet");
  });

  it("inserts text into contenteditable elements", () => {
    const editable = document.createElement("div");
    editable.contentEditable = "true";
    editable.textContent = "Hello ";
    document.body.append(editable);

    const textNode = editable.firstChild as Text;
    const range = document.createRange();
    range.setStart(textNode, textNode.textContent?.length ?? 0);
    range.collapse(true);
    document.getSelection()?.removeAllRanges();
    document.getSelection()?.addRange(range);

    expect(insertTextIntoContentEditable(editable, "there")).toBe(true);
    expect(editable.textContent).toBe("Hello there");
  });

  it("inserts and expands snippets through CodeMirror-style editor APIs", () => {
    const host = document.createElement("div") as HTMLDivElement & {
      CodeMirror: {
        focus: () => void;
        getCursor: () => { line: number; ch: number };
        getLine: () => string;
        replaceRange: (replacement: string, from: { line: number; ch: number }, to: { line: number; ch: number }) => void;
        replaceSelection: (replacement: string) => void;
      };
    };
    const textarea = document.createElement("textarea");
    let value = "Hello /test";
    let focused = false;

    host.className = "CodeMirror CodeMirror-focused";
    host.CodeMirror = {
      focus: () => {
        focused = true;
      },
      getCursor: () => ({ line: 0, ch: value.length }),
      getLine: () => value,
      replaceRange: (replacement, from, to) => {
        value = `${value.slice(0, from.ch)}${replacement}${value.slice(to.ch)}`;
      },
      replaceSelection: (replacement) => {
        value += replacement;
      }
    };
    host.append(textarea);
    document.body.append(host);

    expect(replaceShortcutInCodeMirror(textarea, snippets)).toBe(true);
    expect(value).toBe("Hello Test Snippet");
    expect(insertTextIntoCodeMirror(textarea, "!")).toBe(true);
    expect(value).toBe("Hello Test Snippet!");
    expect(insertTextIntoTextControl(textarea, "?")).toBe(true);
    expect(value).toBe("Hello Test Snippet!?");
    expect(focused).toBe(true);
  });
});
