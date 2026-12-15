// Session API token & authenticated fetch/URL helpers

const _tokenMeta = document.querySelector('meta[name="dusk-token"]');
export const API_TOKEN = _tokenMeta ? (_tokenMeta.getAttribute('content') || '').trim() : '';

export function getApiToken() {
  return API_TOKEN;
}

/**
 * Append ?token=... (or &token=...) to local /api/* URLs used in <audio>, <img>, etc.
 */
export function withToken(url) {
  if (!url || !API_TOKEN) return url;
  const s = String(url);
  let isLocalApi = s.startsWith('/api/');
  if (!isLocalApi && (s.startsWith('http://') || s.startsWith('https://'))) {
    try {
      const parsed = new URL(s);
      if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/')) {
        isLocalApi = true;
      }
    } catch {
      return url;
    }
  }
  if (!isLocalApi) return url;
  if (/[?&]token=/.test(s)) return s;
  const sep = s.includes('?') ? '&' : '?';
  return `${s}${sep}token=${encodeURIComponent(API_TOKEN)}`;
}

let _fetchPatched = false;

/**
 * Wrap window.fetch so every same-origin /api/* request automatically carries X-Dusk-Token.
 */
export function installFetchInterceptor() {
  if (_fetchPatched || !API_TOKEN) return;
  _fetchPatched = true;
  const origFetch = window.fetch.bind(window);
  window.fetch = (input, init = undefined) => {
    try {
      const rawUrl = typeof input === 'string'
        ? input
        : (input instanceof URL ? input.href : (input && input.url) || '');
      let isSameOriginApi = rawUrl.startsWith('/api/');
      if (!isSameOriginApi && rawUrl && (rawUrl.startsWith('http://') || rawUrl.startsWith('https://'))) {
        const parsed = new URL(rawUrl, window.location.origin);
        isSameOriginApi = parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/');
      }
      if (isSameOriginApi) {
        const nextInit = init ? { ...init } : {};
        const headers = new Headers(
          nextInit.headers || (typeof Request !== 'undefined' && input instanceof Request ? input.headers : undefined)
        );
        if (!headers.has('X-Dusk-Token')) {
          headers.set('X-Dusk-Token', API_TOKEN);
        }
        nextInit.headers = headers;
        return origFetch(input, nextInit);
      }
    } catch {
      // Fall back to original fetch
    }
    return origFetch(input, init);
  };
}

export async function uploadPlaylistCover(blob) {
  const res = await fetch('/api/playlists/cover', {
    method: 'POST',
    headers: { 'Content-Type': blob.type || 'image/jpeg' },
    body: blob,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.detail || `HTTP ${res.status}`);
  }
  const data = await res.json();
  return data.url;
}

export async function deletePlaylistCoverByUrl(url) {
  if (!url || typeof url !== 'string') return;
  const m = url.match(/^\/api\/playlists\/cover\/([^/?#]+)/);
  if (!m) return;
  await fetch(`/api/playlists/cover/${encodeURIComponent(m[1])}`, { method: 'DELETE' }).catch(() => {});
}

let _lastErrLogMsg = '';
let _lastErrLogTs = 0;

export function reportClientError(source, detail) {
  const msg = String(detail || '').trim().slice(0, 600);
  if (!msg) return;
  const now = Date.now();
  if (msg === _lastErrLogMsg && now - _lastErrLogTs < 8000) return;
  _lastErrLogMsg = msg;
  _lastErrLogTs = now;
  fetch('/api/system/log_error', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source, message: msg }),
  }).catch(() => {});
}
