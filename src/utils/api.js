const TOKEN_KEY = 'nexus_ops_jwt_token';

// Vercel hosts the React app; Flask runs separately on Render.
// Configure VITE_API_BASE_URL in Vercel to override this deployment URL.
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'https://agent-1-emga.onrender.com')
  .trim()
  .replace(/\/+$/, '');

function resolveApiUrl(input) {
  if (typeof input !== 'string' || !input.startsWith('/api/')) return input;
  return `${API_BASE_URL}${input}`;
}

export function getStoredToken() {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) {
      window.localStorage.setItem(TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export async function authFetch(input, init = {}) {
  const headers = new Headers(init.headers || {});
  const token = getStoredToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(resolveApiUrl(input), { ...init, headers });
}
