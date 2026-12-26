const SESSION_STORAGE_KEY = 'nls_ai_session_id';
let memoryFallbackSessionId: string | null = null;

export function getOrCreateSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const created =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    return created;
  } catch {
    if (!memoryFallbackSessionId) {
      memoryFallbackSessionId =
        typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
    }
    return memoryFallbackSessionId;
  }
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const sessionId = getOrCreateSessionId();
  const headers = new Headers(init.headers);
  headers.set('x-session-id', sessionId);
  return fetch(input, { ...init, headers });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
