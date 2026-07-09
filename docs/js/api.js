const API_BASE = "http://localhost:8000/api";

const TokenStore = {

  getAccess: () => localStorage.getItem("pulse_access"),
  getRefresh: () => localStorage.getItem("pulse_refresh"),
  set: (access, refresh) => {
    localStorage.setItem("pulse_access", access);
    localStorage.setItem("pulse_refresh", refresh);
  },
  clear: () => {
    localStorage.removeItem("pulse_access");
    localStorage.removeItem("pulse_refresh");
  },
};

async function apiFetch(path, options = {}) {
  const access = TokenStore.getAccess();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (access) headers["Authorization"] = `Bearer ${access}`;

  let res = await fetch(`${API_BASE}${path}`, { ...options, headers });


  if (res.status === 401 && TokenStore.getRefresh()) {
    const refreshed = await tryRefreshToken();
    if (refreshed) {
      headers["Authorization"] = `Bearer ${TokenStore.getAccess()}`;
      res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    }
  }

  return res;
}

async function tryRefreshToken() {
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
  }
}

const Api = {
  login: (handle, password) =>
    fetch(`${API_BASE}/auth/token/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle, password }),
    }),

  register: (payload) =>
    fetch(`${API_BASE}/auth/register/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }),

  logout: () =>
    apiFetch("/auth/logout/", {
      method: "POST",
      body: JSON.stringify({ refresh: TokenStore.getRefresh() }),
    }),

  getFeed: (mode, cursor) => {
    const path = mode === "push" ? "/posts/feed/push/" : "/posts/feed/";
    const query = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return apiFetch(`${path}${query}`);
  },

  toggleLike: (postId, currentlyLiked) =>
    apiFetch(`/posts/${postId}/like/`, { method: currentlyLiked ? "DELETE" : "POST" }),

  getComments: (postId) => apiFetch(`/posts/${postId}/comments/`),

  postComment: (postId, content) =>
    apiFetch(`/posts/${postId}/comments/`, {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  createPost: (content) =>
    apiFetch("/posts/create/", {
      method: "POST",
      body: JSON.stringify({ content }),
    }),

  getNotifications: () => apiFetch("/posts/notifications/"),
};