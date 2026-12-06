export function buildWebSocketUrl(token: string): string {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
  const apiOrigin = new URL(apiUrl, window.location.href);
  const secure = apiOrigin.protocol === "https:" || window.location.protocol === "https:";
  const protocol = secure ? "wss:" : "ws:";
  return `${protocol}//${apiOrigin.host}/api/v1/ws/${encodeURIComponent(token)}`;
}
