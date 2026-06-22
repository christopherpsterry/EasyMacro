import { getDefaultData } from "./seed";
import type { StoredData } from "./types";

export const STORAGE_KEY = "easyMacroData";

function hasChromeStorage(): boolean {
  return typeof chrome !== "undefined" && Boolean(chrome.storage?.local);
}

function isStoredData(value: unknown): value is StoredData {
  if (value === null || typeof value !== "object") return false;
  const candidate = value as Partial<StoredData>;
  return candidate.schemaVersion === 1 && Array.isArray(candidate.folders);
}

export async function getStoredData(): Promise<StoredData> {
  if (!hasChromeStorage()) {
    return getDefaultData();
  }

  const result = await chrome.storage.local.get(STORAGE_KEY);
  const stored = result[STORAGE_KEY];
  if (isStoredData(stored)) return stored;

  const seeded = getDefaultData();
  await saveStoredData(seeded);
  return seeded;
}

export async function saveStoredData(data: StoredData): Promise<void> {
  if (!hasChromeStorage()) return;
  await chrome.storage.local.set({ [STORAGE_KEY]: data });
}

export async function ensureStoredData(): Promise<void> {
  await getStoredData();
}

export function subscribeToStoredData(listener: (data: StoredData) => void): () => void {
  if (!hasChromeStorage()) return () => undefined;

  const handler = (changes: Record<string, chrome.storage.StorageChange>, areaName: string) => {
    if (areaName !== "local") return;
    const next = changes[STORAGE_KEY]?.newValue;
    if (isStoredData(next)) listener(next);
  };

  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
