/* api.js — Fetch wrapper with JWT access token + auto-refresh */

const API = (() => {
  let _accessToken = null;

  function setToken(t) { _accessToken = t; }
  function getToken()  { return _accessToken; }
  function clearToken(){ _accessToken = null; }

  async function request(method, path, body = null, retry = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (_accessToken) headers['Authorization'] = `Bearer ${_accessToken}`;

    const opts = { method, headers, credentials: 'include' };
    if (body) opts.body = JSON.stringify(body);

    let res = await fetch(path, opts);

    // Auto-refresh on 401
    if (res.status === 401 && retry) {
      const refreshed = await _refresh();
      if (refreshed) {
        headers['Authorization'] = `Bearer ${_accessToken}`;
        opts.headers = headers;
        res = await fetch(path, opts);
      } else {
        // Token refresh failed — force logout
        window.dispatchEvent(new CustomEvent('auth:expired'));
        return null;
      }
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(err.error || `HTTP ${res.status}`);
    }

    const ct = res.headers.get('content-type') || '';
    if (ct.includes('application/json')) return res.json();
    return null;
  }

  async function _refresh() {
    try {
      const data = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      if (!data.ok) return false;
      const json = await data.json();
      _accessToken = json.accessToken;
      return true;
    } catch { return false; }
  }

  return {
    setToken, getToken, clearToken,
    get:    (path)        => request('GET',    path),
    post:   (path, body)  => request('POST',   path, body),
    put:    (path, body)  => request('PUT',    path, body),
    patch:  (path, body)  => request('PATCH',  path, body),
    delete: (path)        => request('DELETE', path),
  };
})();
