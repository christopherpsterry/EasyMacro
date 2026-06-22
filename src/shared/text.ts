const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;"
};

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPE_MAP[character]);
}

export function textToHtml(value: string): string {
  return escapeHtml(value).replace(/\n/g, "<br>");
}

export function normalizeShortcut(value: string): string {
  const trimmed = value.trim();
  return trimmed.startsWith("/") || trimmed.length === 0 ? trimmed : `/${trimmed}`;
}
