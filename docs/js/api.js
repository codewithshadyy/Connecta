const API_BASE = "http://localhost:8000/api";

const TokenStore = {
  getAccess: () => localStorage.getItem("pulse_access"),
  getRefresh: () => localStorage.getItem("pulse_refresh"),
  set: (access, refresh) => {
    localStorage.setItem("pulse_access", access);
    if (refresh) localStorage.setItem("pulse_refresh", refresh);
  },
  clear: () => {
    localStorage.removeItem("pulse_access");
    localStorage.removeItem("pulse_refresh");
  },
};

let refreshInFlight = null;

async function tryRefreshToken() {
  // Coalesce concurrent 401s into a single refresh call rather than
  // firing one refresh request per failed request simultaneously.
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/token/refresh/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh: TokenStore.getRefresh() }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      TokenStore.set(data.access, TokenStore.getRefresh());
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

async function apiFetch(path, options = {}) {
  const access = TokenStore.getAccess();
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (access) headers["Authorization"] = `Bearer ${access}`;

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  if (res.status === 401 && TokenStore.getRefresh()) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      headers["Authorization"] = `Bearer ${TokenStore.getAccess()}`;
      res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    } else {
      TokenStore.clear();
      window.location.href = "/pages/login.html";
    }
  }

  return res;
}

/*
  Endpoint map - matches the REAL backend built in this project.
  Anything from the original design brief with NO backend support
  (messages, bookmarks, reposts, polls) is intentionally left out here;
  those UI elements exist as visual-only per the brief's own instruction
  ("Poll (UI)", "GIF button (UI)") and are marked as such in the HTML/JS.
*/
const Api = {
  login: (handle, password) =>
    fetch(`${API_BASE}/auth/token/`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle, password }),
    }),

  register: (payload) =>
    fetch(`${API_BASE}/auth/register/`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  logout: () => apiFetch("/auth/logout/", { method: "POST", body: JSON.stringify({ refresh: TokenStore.getRefresh() }) }),

  requestPasswordReset: (handle) =>
    fetch(`${API_BASE}/auth/password-reset/`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle }),
    }),

  confirmPasswordReset: (uid, token, new_password) =>
    fetch(`${API_BASE}/auth/password-reset/confirm/`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uid, token, new_password }),
    }),

  getFeed: (mode, cursor) => {
    const path = mode === "push" ? "/posts/feed/push/" : "/posts/feed/";
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return apiFetch(`${path}${query}`);
  },

  createPost: (content) => apiFetch("/posts/create/", { method: "POST", body: JSON.stringify({ content }) }),

  toggleLike: (postId, currentlyLiked) =>
    apiFetch(`/posts/${postId}/like/`, { method: currentlyLiked ? "DELETE" : "POST" }),

  getComments: (postId) => apiFetch(`/posts/${postId}/comments/`),
  postComment: (postId, content) =>
    apiFetch(`/posts/${postId}/comments/`, { method: "POST", body: JSON.stringify({ content }) }),

  getNotifications: () => apiFetch("/posts/notifications/"),
  markNotificationRead: (id) => apiFetch(`/posts/notifications/${id}/read/`, { method: "POST" }),

  searchUsers: (query) => apiFetch(`/profiles/search/?q=${encodeURIComponent(query)}`),
  getProfile: (handle) => apiFetch(`/profiles/${encodeURIComponent(handle)}/`),
  getUserPosts: (handle, cursor) => {
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return apiFetch(`/profiles/${encodeURIComponent(handle)}/posts/${query}`);
  },
  updateProfile: (handle, payload) =>
    apiFetch(`/profiles/${encodeURIComponent(handle)}/`, { method: "PATCH", body: JSON.stringify(payload) }),

  toggleFollow: (userId, currentlyFollowing) =>
    apiFetch(`/social/${userId}/follow/`, { method: currentlyFollowing ? "DELETE" : "POST" }),
};