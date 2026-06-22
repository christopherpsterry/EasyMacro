import { ChevronRight, ClipboardPaste, Folder as FolderIcon, LayoutList, Pencil, PlusCircle, Search, Sparkles, Star, X } from "lucide-react";
import { KeyboardEvent, useEffect, useMemo, useState } from "react";
import { flattenSnippets } from "../shared/library";
import { searchSnippets } from "../shared/search";
import { getStoredData, saveStoredData, subscribeToStoredData } from "../shared/storage";
import type { FlatSnippet, StoredData } from "../shared/types";

const INSERT_MESSAGE = "EASYMACRO_INSERT_TEXT";
const RELAY_INSERT_MESSAGE = "EASYMACRO_RELAY_INSERT_TEXT";
const CAN_INSERT_MESSAGE = "EASYMACRO_CAN_INSERT";

type ViewMode = "top" | "folders";

async function getTargetTabId(): Promise<number | undefined> {
  const params = new URLSearchParams(window.location.search);
  const explicitTabId = Number(params.get("targetTabId"));
  if (Number.isInteger(explicitTabId) && explicitTabId > 0) return explicitTabId;

  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs[0]?.id;
}

async function insertIntoActiveTab(text: string): Promise<boolean> {
  const tabId = await getTargetTabId();
  if (!tabId) return false;

  const response = await chrome.runtime
    .sendMessage({ type: RELAY_INSERT_MESSAGE, tabId, text })
    .catch(async () => chrome.tabs.sendMessage(tabId, { type: INSERT_MESSAGE, text }).catch(() => undefined));
  return Boolean((response as { ok?: boolean } | undefined)?.ok);
}

async function canInsertIntoActiveTab(): Promise<boolean> {
  const tabId = await getTargetTabId();
  if (!tabId) return false;

  const response = await chrome.runtime.sendMessage({ type: CAN_INSERT_MESSAGE, tabId }).catch(() => undefined);
  return Boolean((response as { canInsert?: boolean } | undefined)?.canInsert);
}

async function openDashboard(): Promise<void> {
  if (chrome.runtime.openOptionsPage) {
    await chrome.runtime.openOptionsPage();
  } else {
    await chrome.tabs.create({ url: chrome.runtime.getURL("dashboard.html") });
  }
}

function ShortcutPill({ shortcut }: { shortcut: string }) {
  return <span className="popup-shortcut">{shortcut}</span>;
}

export function Popup() {
  const [data, setData] = useState<StoredData | null>(null);
  const [query, setQuery] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("top");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedSnippetId, setSelectedSnippetId] = useState<string | undefined>();
  const [canInsert, setCanInsert] = useState(false);
  const [checkingInsertTarget, setCheckingInsertTarget] = useState(true);
  const [status, setStatus] = useState("");

  useEffect(() => {
    let alive = true;
    void getStoredData().then((stored) => {
      if (!alive) return;
      setData(stored);
      setSelectedSnippetId((current) => current ?? stored.selectedSnippetId ?? flattenSnippets(stored)[0]?.snippet.id);
    });

    const unsubscribe = subscribeToStoredData((stored) => {
      setData(stored);
      setSelectedSnippetId((current) => {
        const snippets = flattenSnippets(stored);
        if (current && snippets.some(({ snippet }) => snippet.id === current)) return current;
        return stored.selectedSnippetId ?? snippets[0]?.snippet.id;
      });
    });
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const flatSnippets = useMemo(() => (data ? flattenSnippets(data) : []), [data]);
  const results = useMemo(() => {
    if (!data) return [];
    return query.trim() ? searchSnippets(data, query) : flatSnippets;
  }, [data, flatSnippets, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, viewMode]);

  const previewItem = useMemo(() => {
    if (viewMode === "top" || query.trim()) return results[selectedIndex] ?? results[0];
    return flatSnippets.find(({ snippet }) => snippet.id === selectedSnippetId) ?? flatSnippets[0];
  }, [flatSnippets, query, results, selectedIndex, selectedSnippetId, viewMode]);

  useEffect(() => {
    let alive = true;
    setCheckingInsertTarget(true);

    void canInsertIntoActiveTab()
      .then((nextCanInsert) => {
        if (!alive) return;
        setCanInsert(nextCanInsert);
      })
      .finally(() => {
        if (alive) setCheckingInsertTarget(false);
      });

    return () => {
      alive = false;
    };
  }, [previewItem?.snippet.id]);

  async function insertSnippet(item: FlatSnippet): Promise<void> {
    if (!canInsert) {
      setStatus("Focus a page field to enable insertion.");
      return;
    }

    const ok = await insertIntoActiveTab(item.snippet.text);
    if (ok) {
      window.close();
      return;
    }
    setStatus("Place your cursor in a page field and try again.");
  }

  async function editSnippetInDashboard(item: FlatSnippet): Promise<void> {
    if (!data) return;
    const nextData = {
      ...data,
      selectedFolderId: item.folder.id,
      selectedSnippetId: item.snippet.id
    };
    setData(nextData);
    await saveStoredData(nextData);
    await openDashboard();
  }

  function selectPreview(item: FlatSnippet, index?: number): void {
    if (typeof index === "number") setSelectedIndex(index);
    setSelectedSnippetId(item.snippet.id);
    setStatus("");
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setSelectedIndex((current) => Math.min(current + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setSelectedIndex((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter" && previewItem) {
      event.preventDefault();
      void insertSnippet(previewItem);
    }
  }

  if (!data) {
    return (
      <main className="popup-shell loading">
        <Sparkles size={24} />
        Loading EasyMacro...
      </main>
    );
  }

  return (
    <main className="popup-shell">
      <header className="popup-topbar">
        <label className="popup-search">
          <Search size={24} />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search snippets..."
          />
        </label>
        <button type="button" onClick={() => void openDashboard()}>
          <PlusCircle size={20} />
          New snippet
        </button>
        <button type="button" onClick={() => void openDashboard()}>
          Go to Dashboard
          <ChevronRight size={19} />
        </button>
      </header>

      <section className="popup-content">
        <section className="popup-library" aria-label="EasyMacro snippets">
          <div className="popup-section-header">
            <span>{viewMode === "top" ? "Top snippets" : "Your folders"}</span>
            <div className="popup-toggle" role="tablist" aria-label="Popup view">
              <button className={viewMode === "top" ? "active" : ""} type="button" onClick={() => setViewMode("top")}>
                <Star size={20} />
              </button>
              <button className={viewMode === "folders" ? "active" : ""} type="button" onClick={() => setViewMode("folders")}>
                <LayoutList size={20} />
              </button>
            </div>
          </div>

          {viewMode === "top" || query.trim() ? (
            <div className="popup-list" role="listbox">
              {results.length ? (
                results.map((item, index) => (
                  <button
                    className={`popup-snippet-row ${index === selectedIndex ? "selected" : ""}`}
                    key={item.snippet.id}
                    type="button"
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => selectPreview(item, index)}
                    onDoubleClick={() => void insertSnippet(item)}
                  >
                    <span>{item.snippet.name || "Untitled Snippet"}</span>
                    <ShortcutPill shortcut={item.snippet.shortcut} />
                  </button>
                ))
              ) : (
                <div className="empty-list">No snippets found.</div>
              )}
            </div>
          ) : (
            <div className="popup-folder-list">
              {data.folders
                .filter((folder) => !folder.disabled)
                .map((folder) => (
                  <section className="popup-folder" key={folder.id}>
                    <div className="popup-folder-row">
                      <FolderIcon size={22} />
                      <span>{folder.name}</span>
                      <ChevronRight size={18} />
                    </div>
                    {folder.snippets.map((snippet) => (
                      <button
                        className={`popup-snippet-row nested ${selectedSnippetId === snippet.id ? "selected" : ""}`}
                        key={snippet.id}
                        type="button"
                        onClick={() => selectPreview({ folder, snippet })}
                        onDoubleClick={() => void insertSnippet({ folder, snippet })}
                      >
                        <span>{snippet.name || "Untitled Snippet"}</span>
                        <ShortcutPill shortcut={snippet.shortcut} />
                      </button>
                    ))}
                  </section>
                ))}
            </div>
          )}
        </section>

        <aside className="preview-card" aria-label="Snippet preview">
          {previewItem ? (
            <>
              <div className="preview-actions">
                <button className="preview-edit-button" type="button" onClick={() => void editSnippetInDashboard(previewItem)}>
                  <Pencil size={18} />
                  Edit in dashboard
                </button>
                <button
                  className="preview-insert-button"
                  type="button"
                  disabled={checkingInsertTarget || !canInsert}
                  title={canInsert ? "Insert snippet" : "Focus a page field to enable insertion"}
                  onClick={() => void insertSnippet(previewItem)}
                >
                  <ClipboardPaste size={18} />
                  Insert snippet
                </button>
              </div>
              <div className="preview-body">
                <div className="preview-meta">
                  <h1>{previewItem.snippet.name || "Untitled Snippet"}</h1>
                  <ShortcutPill shortcut={previewItem.snippet.shortcut} />
                </div>
                <pre>{previewItem.snippet.text || "Empty snippet"}</pre>
              </div>
              <span className="preview-badge">Preview</span>
            </>
          ) : (
            <div className="empty-preview-card">
              <Sparkles size={23} />
              <span>Select a snippet to preview it.</span>
            </div>
          )}
        </aside>
      </section>

      <footer className="popup-footer">
        <span>
          {status ||
            (!checkingInsertTarget && !canInsert
              ? "Focus a page field to enable insertion."
              : "Tip: Use Ctrl+Shift+Space to open EasyMacro.")}
        </span>
        {status ? (
          <button type="button" onClick={() => setStatus("")} aria-label="Clear status">
            <X size={15} />
          </button>
        ) : null}
      </footer>
    </main>
  );
}
