import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileText,
  Folder as FolderIcon,
  FolderPlus,
  Import,
  LayoutGrid,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createFolder, createSnippet } from "../shared/factory";
import { nowIso } from "../shared/ids";
import { findFolder, flattenSnippets, getSelectedSnippet, updateSnippet } from "../shared/library";
import { parseAndImportPortableSnippetJson, stringifyPortableSnippetExport } from "../shared/serialization";
import { getStoredData, saveStoredData, subscribeToStoredData } from "../shared/storage";
import { normalizeShortcut } from "../shared/text";
import type { Folder, Snippet, StoredData } from "../shared/types";
import { validateLibrary } from "../shared/validation";

type EditorMode = "edit" | "preview";

function chooseFirstSelection(folders: Folder[]): Pick<StoredData, "selectedFolderId" | "selectedSnippetId"> {
  const firstFolder = folders[0];
  return {
    selectedFolderId: firstFolder?.id,
    selectedSnippetId: firstFolder?.snippets[0]?.id
  };
}

function nextShortcut(data: StoredData, baseShortcut: string): string {
  const used = new Set(flattenSnippets(data, { includeDisabled: true }).map(({ snippet }) => snippet.shortcut));
  if (!used.has(baseShortcut)) return baseShortcut;

  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${baseShortcut}${index}`;
    if (!used.has(candidate)) return candidate;
  }

  return `${baseShortcut}${Date.now()}`;
}

function buildExportFileName(): string {
  const date = new Date().toISOString().slice(0, 10);
  return `EasyMacro Export ${date}.json`;
}

function downloadJson(data: StoredData): void {
  const blob = new Blob([stringifyPortableSnippetExport(data)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = buildExportFileName();
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function Dashboard() {
  const [data, setData] = useState<StoredData | null>(null);
  const [query, setQuery] = useState("");
  const [collapsedFolders, setCollapsedFolders] = useState<Set<string>>(new Set());
  const [editorMode, setEditorMode] = useState<EditorMode>("edit");
  const [importMessage, setImportMessage] = useState<string>("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let alive = true;
    void getStoredData().then((stored) => {
      if (alive) setData(stored);
    });

    const unsubscribe = subscribeToStoredData((stored) => setData(stored));
    return () => {
      alive = false;
      unsubscribe();
    };
  }, []);

  const validation = useMemo(() => (data ? validateLibrary(data) : null), [data]);
  const selected = data ? getSelectedSnippet(data) : undefined;
  const selectedFolder = data ? findFolder(data, data.selectedFolderId) ?? selected?.folder : undefined;
  const queryLower = query.trim().toLowerCase();

  function persist(updater: (current: StoredData) => StoredData): void {
    setData((current) => {
      if (!current) return current;
      const next = updater(current);
      void saveStoredData(next);
      return next;
    });
  }

  function selectFolder(folderId: string): void {
    persist((current) => ({
      ...current,
      selectedFolderId: folderId,
      selectedSnippetId: findFolder(current, folderId)?.snippets[0]?.id
    }));
  }

  function selectSnippet(folderId: string, snippetId: string): void {
    persist((current) => ({
      ...current,
      selectedFolderId: folderId,
      selectedSnippetId: snippetId
    }));
  }

  function toggleFolder(folderId: string): void {
    setCollapsedFolders((current) => {
      const next = new Set(current);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }

  function addFolder(): void {
    persist((current) => {
      const folder = createFolder({ name: "New Folder", info: "", snippets: [] });
      return {
        ...current,
        folders: [...current.folders, folder],
        selectedFolderId: folder.id,
        selectedSnippetId: undefined
      };
    });
  }

  function addSnippet(folderId?: string): void {
    persist((current) => {
      const targetFolderId = folderId ?? current.selectedFolderId ?? current.folders[0]?.id;
      let folders = current.folders;
      let resolvedFolderId = targetFolderId;

      if (!resolvedFolderId) {
        const folder = createFolder({ name: "Starter", info: "", snippets: [] });
        folders = [folder];
        resolvedFolderId = folder.id;
      }

      const snippet = createSnippet({
        name: "Untitled Snippet",
        shortcut: nextShortcut({ ...current, folders }, "/snippet"),
        text: ""
      });

      return {
        ...current,
        folders: folders.map((folder) =>
          folder.id === resolvedFolderId
            ? { ...folder, snippets: [...folder.snippets, snippet], updatedAt: nowIso() }
            : folder
        ),
        selectedFolderId: resolvedFolderId,
        selectedSnippetId: snippet.id
      };
    });
  }

  function renameFolder(folder: Folder): void {
    const name = window.prompt("Folder name", folder.name);
    if (name === null || !name.trim()) return;

    persist((current) => ({
      ...current,
      folders: current.folders.map((candidate) =>
        candidate.id === folder.id ? { ...candidate, name: name.trim(), updatedAt: nowIso() } : candidate
      )
    }));
  }

  function deleteFolder(folder: Folder): void {
    if (!window.confirm(`Delete "${folder.name}" and its snippets?`)) return;

    persist((current) => {
      let folders = current.folders.filter((candidate) => candidate.id !== folder.id);
      if (folders.length === 0) {
        folders = [createFolder({ name: "Starter", info: "", snippets: [] })];
      }

      return {
        ...current,
        folders,
        ...chooseFirstSelection(folders)
      };
    });
  }

  function updateFolderInfo(folderId: string, info: string): void {
    persist((current) => ({
      ...current,
      folders: current.folders.map((folder) =>
        folder.id === folderId ? { ...folder, info, updatedAt: nowIso() } : folder
      )
    }));
  }

  function toggleFolderDisabled(folder: Folder): void {
    persist((current) => ({
      ...current,
      folders: current.folders.map((candidate) =>
        candidate.id === folder.id ? { ...candidate, disabled: !candidate.disabled, updatedAt: nowIso() } : candidate
      )
    }));
  }

  function duplicateSnippet(folder: Folder, snippet: Snippet): void {
    persist((current) => {
      const copy = createSnippet({
        name: `${snippet.name} Copy`,
        shortcut: nextShortcut(current, snippet.shortcut),
        type: snippet.type,
        text: snippet.text,
        html: snippet.html
      });

      return {
        ...current,
        folders: current.folders.map((candidate) =>
          candidate.id === folder.id ? { ...candidate, snippets: [...candidate.snippets, copy], updatedAt: nowIso() } : candidate
        ),
        selectedFolderId: folder.id,
        selectedSnippetId: copy.id
      };
    });
  }

  function deleteSnippet(snippet: Snippet): void {
    if (!window.confirm(`Delete "${snippet.name}"?`)) return;

    persist((current) => {
      const folders = current.folders.map((folder) => ({
        ...folder,
        snippets: folder.snippets.filter((candidate) => candidate.id !== snippet.id)
      }));
      const selection = chooseFirstSelection(folders);

      return {
        ...current,
        folders,
        selectedFolderId: selection.selectedFolderId,
        selectedSnippetId: selection.selectedSnippetId
      };
    });
  }

  function moveSnippet(snippet: Snippet, targetFolderId: string): void {
    if (!selected || selected.folder.id === targetFolderId) return;

    persist((current) => {
      let moving: Snippet | undefined;
      const foldersWithoutSnippet = current.folders.map((folder) => {
        const nextSnippets = folder.snippets.filter((candidate) => {
          if (candidate.id === snippet.id) {
            moving = candidate;
            return false;
          }
          return true;
        });
        return { ...folder, snippets: nextSnippets };
      });

      if (!moving) return current;

      return {
        ...current,
        folders: foldersWithoutSnippet.map((folder) =>
          folder.id === targetFolderId ? { ...folder, snippets: [...folder.snippets, moving as Snippet], updatedAt: nowIso() } : folder
        ),
        selectedFolderId: targetFolderId,
        selectedSnippetId: snippet.id
      };
    });
  }

  function updateSelectedSnippet(patch: Partial<Pick<Snippet, "name" | "shortcut" | "text">>): void {
    if (!selected) return;

    persist((current) =>
      updateSnippet(current, selected.snippet.id, (snippet) => {
        const nextText = patch.text ?? snippet.text;
        return {
          ...snippet,
          ...patch,
          html: patch.text !== undefined && snippet.type === "text" ? nextText : snippet.html,
          updatedAt: nowIso()
        };
      })
    );
  }

  async function importFile(file: File): Promise<void> {
    try {
      const text = await file.text();
      const imported = parseAndImportPortableSnippetJson(text);
      if (!window.confirm("Importing will replace your current EasyMacro library. Continue?")) return;
      await saveStoredData(imported);
      setData(imported);
      setImportMessage(`Imported ${imported.folders.length} folder${imported.folders.length === 1 ? "" : "s"}.`);
    } catch (error) {
      setImportMessage(error instanceof Error ? error.message : "Import failed.");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  if (!data) {
    return (
      <main className="dashboard-loading">
        <LayoutGrid size={26} />
        <span>Loading EasyMacro...</span>
      </main>
    );
  }

  const selectedErrors = selected ? validation?.errorsBySnippetId[selected.snippet.id] ?? [] : [];
  const selectedWarnings = selected ? validation?.warningsBySnippetId[selected.snippet.id] ?? [] : [];

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <div className="brand">
          <button className="brand-plus" type="button" onClick={() => addSnippet()} aria-label="New snippet">
            <Plus size={30} />
          </button>
          <span>EasyMacro</span>
        </div>
        <nav className="topbar-actions" aria-label="Dashboard actions">
          <label className="topbar-search">
            <Search size={20} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search snippets..." />
          </label>
          <button type="button" onClick={addFolder}>
            <FolderPlus size={18} />
            New folder
          </button>
          <button type="button" onClick={() => addSnippet()}>
            <Plus size={18} />
            New snippet
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()}>
            <Import size={18} />
            Import
          </button>
          <button type="button" onClick={() => downloadJson(data)}>
            <Download size={18} />
            Export
          </button>
        </nav>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void importFile(file);
          }}
        />
      </header>

      <section className="dashboard-body">
        <aside className="sidebar" aria-label="Folders and snippets">
          <div className="sidebar-heading">
            <span>Library</span>
            <button type="button" onClick={addFolder} aria-label="New folder">
              <FolderPlus size={18} />
            </button>
          </div>
          {importMessage ? <div className="import-message">{importMessage}</div> : null}

          <div className="folder-list">
            {data.folders.map((folder) => {
              const folderMatches = folder.name.toLowerCase().includes(queryLower);
              const visibleSnippets = folder.snippets.filter((snippet) => {
                if (!queryLower) return true;
                return (
                  folderMatches ||
                  snippet.name.toLowerCase().includes(queryLower) ||
                  snippet.shortcut.toLowerCase().includes(queryLower) ||
                  snippet.text.toLowerCase().includes(queryLower)
                );
              });
              if (queryLower && visibleSnippets.length === 0 && !folderMatches) return null;

              const collapsed = collapsedFolders.has(folder.id) && !queryLower;
              const isSelectedFolder = selectedFolder?.id === folder.id;

              return (
                <section className="folder-block" key={folder.id}>
                  <div className={`folder-row ${isSelectedFolder ? "selected" : ""}`}>
                    <button className="folder-main" type="button" onClick={() => selectFolder(folder.id)}>
                      <FolderIcon size={22} className={folder.disabled ? "muted-icon" : ""} />
                      <span>{folder.name}</span>
                    </button>
                    <button type="button" onClick={() => addSnippet(folder.id)} aria-label={`New snippet in ${folder.name}`}>
                      <Plus size={16} />
                    </button>
                    <button type="button" onClick={() => renameFolder(folder)} aria-label={`Rename ${folder.name}`}>
                      <Pencil size={16} />
                    </button>
                    <button type="button" onClick={() => deleteFolder(folder)} aria-label={`Delete ${folder.name}`}>
                      <Trash2 size={16} />
                    </button>
                    <button type="button" onClick={() => toggleFolder(folder.id)} aria-label="Toggle folder">
                      {collapsed ? <ChevronRight size={18} /> : <ChevronDown size={18} />}
                    </button>
                  </div>

                  {!collapsed
                    ? visibleSnippets.map((snippet) => {
                        const isSelected = selected?.snippet.id === snippet.id;
                        return (
                          <button
                            className={`snippet-row ${isSelected ? "selected" : ""}`}
                            key={snippet.id}
                            type="button"
                            onClick={() => selectSnippet(folder.id, snippet.id)}
                          >
                            <span>{snippet.name || "Untitled Snippet"}</span>
                            <span className="shortcut-pill">{snippet.shortcut || "/"}</span>
                          </button>
                        );
                      })
                    : null}
                </section>
              );
            })}
          </div>
        </aside>

        <section className="editor-surface">
          {selected ? (
            <>
              <section className="metadata-row" aria-label="Snippet metadata">
                <label className="field-card">
                  <span>Label</span>
                  <div>
                    <FileText size={22} />
                    <input
                      value={selected.snippet.name}
                      onChange={(event) => updateSelectedSnippet({ name: event.target.value })}
                      placeholder="Snippet label"
                    />
                  </div>
                </label>
                <label className={`field-card ${selectedErrors.length ? "has-error" : ""}`}>
                  <span>Shortcut</span>
                  <div>
                    <Save size={22} />
                    <input
                      value={selected.snippet.shortcut}
                      onBlur={(event) => updateSelectedSnippet({ shortcut: normalizeShortcut(event.target.value) })}
                      onChange={(event) => updateSelectedSnippet({ shortcut: event.target.value })}
                      placeholder="/shortcut"
                    />
                  </div>
                </label>
                <div className="mode-switch" role="tablist" aria-label="Editor mode">
                  <button
                    className={editorMode === "edit" ? "active" : ""}
                    type="button"
                    onClick={() => setEditorMode("edit")}
                  >
                    <Pencil size={19} />
                    Edit
                  </button>
                  <button
                    className={editorMode === "preview" ? "active" : ""}
                    type="button"
                    onClick={() => setEditorMode("preview")}
                  >
                    <Eye size={19} />
                    Preview
                  </button>
                </div>
              </section>

              {selectedErrors.length || selectedWarnings.length ? (
                <div className="validation-panel">
                  {selectedErrors.map((message) => (
                    <span className="error-text" key={message}>
                      {message}
                    </span>
                  ))}
                  {selectedWarnings.map((message) => (
                    <span className="warning-text" key={message}>
                      {message}
                    </span>
                  ))}
                </div>
              ) : null}

              <section className="editor-grid">
                <div className="snippet-editor">
                  {editorMode === "edit" ? (
                    <textarea
                      value={selected.snippet.text}
                      onChange={(event) => updateSelectedSnippet({ text: event.target.value })}
                      placeholder="Type the text this shortcut should insert..."
                    />
                  ) : (
                    <div className="snippet-preview" aria-label="Snippet preview">
                      {selected.snippet.text || <span className="empty-preview">Empty snippet</span>}
                    </div>
                  )}
                </div>

                <aside className="options-panel" aria-label="Snippet options">
                  <h2>Snippet options</h2>
                  <label>
                    Folder
                    <select value={selected.folder.id} onChange={(event) => moveSnippet(selected.snippet, event.target.value)}>
                      {data.folders.map((folder) => (
                        <option value={folder.id} key={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Folder description
                    <textarea
                      value={selected.folder.info}
                      onChange={(event) => updateFolderInfo(selected.folder.id, event.target.value)}
                      placeholder="Add a folder note..."
                    />
                  </label>
                  <button type="button" onClick={() => duplicateSnippet(selected.folder, selected.snippet)}>
                    <Copy size={18} />
                    Duplicate snippet
                  </button>
                  <button type="button" onClick={() => toggleFolderDisabled(selected.folder)}>
                    <FolderIcon size={18} />
                    {selected.folder.disabled ? "Enable folder" : "Disable folder"}
                  </button>
                  <button className="danger-button" type="button" onClick={() => deleteSnippet(selected.snippet)}>
                    <Trash2 size={18} />
                    Delete snippet
                  </button>
                </aside>
              </section>
            </>
          ) : (
            <section className="empty-editor">
              <FolderIcon size={42} />
              <h1>{selectedFolder?.name ?? "No snippet selected"}</h1>
              <p>{selectedFolder?.info || "Create a snippet to start expanding shortcuts."}</p>
              <button type="button" onClick={() => addSnippet(selectedFolder?.id)}>
                <Plus size={18} />
                New snippet
              </button>
            </section>
          )}
        </section>
      </section>
    </main>
  );
}
