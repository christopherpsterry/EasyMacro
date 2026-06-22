import { flattenSnippets } from "./library";
import type { FlatSnippet, StoredData } from "./types";

function scoreSnippet(item: FlatSnippet, query: string): number {
  const normalized = query.toLowerCase();
  const name = item.snippet.name.toLowerCase();
  const shortcut = item.snippet.shortcut.toLowerCase();

  if (!normalized) return 20;
  if (shortcut === normalized) return 100;
  if (shortcut.startsWith(normalized)) return 90;
  if (name.startsWith(normalized)) return 80;
  if (name.includes(normalized)) return 60;
  if (item.snippet.text.toLowerCase().includes(normalized)) return 40;
  return 0;
}

export function searchSnippets(data: StoredData, query: string): FlatSnippet[] {
  const normalized = query.trim().toLowerCase();

  return flattenSnippets(data)
    .map((item) => ({ item, score: scoreSnippet(item, normalized) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.item.snippet.name.localeCompare(b.item.snippet.name))
    .map(({ item }) => item);
}
