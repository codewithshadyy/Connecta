let currentMode = "pull";
let nextCursor = null;
let currentUserHandle = null;

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function initials(handle) {
  return (handle || "?").slice(0, 2).toUpperCase();
}

function timeAgo(isoString) {
  const diff = (Date.now() - new Date(isoString)) / 1000;
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  return `${Math.floor(diff / 86400)}d`;
}

function renderPost(post) {
  const barType = post.media_items && post.media_items.length ? post.media_items[0].media_type : "text";
  const mediaHtml = (post.media_items || []).map(m => {
   if (m.media_type === "image") return `<div class="post-media"><img src="${m.url}" alt=""></div>`;
   if (m.media_type === "video") return `<div class="post-media"><video controls src="${m.url}"></video></div>`;
    return "";
  }).join("");

  return `
    <div class="post-card" data-post-id="${post.id}">
      <div class="signal-bar ${barType}"></div>
      <div class="post-avatar">${initials(post.author_handle)}</div>
      <div class="post-body">
        <div class="post-meta">
          <span class="post-handle">${escapeHtml(post.author_handle)}</span>
          <span class="post-time">${timeAgo(post.created_at)}</span>
        </div>
        <p class="post-content">${escapeHtml(post.content)}</p>
        ${mediaHtml}
        <div class="post-actions">
          <button class="like-btn" data-liked="false">♦ <span class="like-count">${post.like_count}</span></button>
          <button class="comment-btn">◆ <span class="comment-count">${post.comment_count}</span></button>
        </div>
      </div>
    </div>
  `;
}

async function loadFeed(reset = true) {
  const container = document.getElementById("feed-container");
  if (reset) { container.innerHTML = `<div class="loading-state">Tuning in…</div>`; nextCursor = null; }

  const res = await Api.getFeed(currentMode, nextCursor);
  if (!res.ok) {
    container.innerHTML = `<div class="empty-state">Signal lost. Check your connection and try again.</div>`;
    return;
  }

  const data = await res.json();
  const posts = Array.isArray(data) ? data : data.results;
  nextCursor = Array.isArray(data) ? null : extractCursor(data.next);

  if (reset) container.innerHTML = "";
  if (posts.length === 0 && reset) {
    container.innerHTML = `<div class="empty-state">Nothing here yet. Follow someone to fill this channel.</div>`;
    return;
  }

  container.insertAdjacentHTML("beforeend", posts.map(renderPost).join(""));
  const existingBtn = document.querySelector(".load-more");
  if (existingBtn) existingBtn.remove();

  if (nextCursor) {
    const btn = document.createElement("button");
    btn.className = "load-more";
    btn.textContent = "Load older signal";
    btn.onclick = () => loadFeed(false);
    container.appendChild(btn);
  }
}

function extractCursor(nextUrl) {
  if (!nextUrl) return null;
  return new URL(nextUrl).searchParams.get("cursor");
}

// ---------- Feed interactions ----------

document.getElementById("feed-container").addEventListener("click", async (e) => {
  const likeBtn = e.target.closest(".like-btn");
  if (likeBtn) {
    const card = likeBtn.closest(".post-card");
    const postId = card.dataset.postId;
    const isLiked = likeBtn.dataset.liked === "true";
    const countSpan = likeBtn.querySelector(".like-count");

    likeBtn.classList.toggle("liked");
    likeBtn.dataset.liked = (!isLiked).toString();
    countSpan.textContent = parseInt(countSpan.textContent) + (isLiked ? -1 : 1);

    const res = await Api.toggleLike(postId, isLiked);
    if (!res.ok) {
      likeBtn.classList.toggle("liked");
      likeBtn.dataset.liked = isLiked.toString();
      countSpan.textContent = parseInt(countSpan.textContent) + (isLiked ? 1 : -1);
    } else {
      const data = await res.json();
      countSpan.textContent = data.like_count;
    }
  }
});

// ---------- Tabs (feed mode) ----------

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentMode = tab.dataset.mode;

    const modeLabel = document.getElementById("mode-label");
    const engineLabel = document.getElementById("engine-label");
    const explainer = document.getElementById("mode-explainer");
    if (currentMode === "push") {
      modeLabel.textContent = "Live";
      engineLabel.textContent = "Push + Redis";
      explainer.textContent = "Live is precomputed the instant someone you follow posts, read straight from a Redis sorted set.";
    } else {
      modeLabel.textContent = "Following";
      engineLabel.textContent = "Pull + Cache";
      explainer.textContent = "Following reads your feed live from the database, cached briefly in Redis.";
    }
    loadFeed(true);
  });
});

// ---------- Composer ----------

const composerInput = document.getElementById("composer-input");
const composerSubmit = document.getElementById("composer-submit");

composerInput.addEventListener("input", () => {
  composerSubmit.disabled = composerInput.value.trim().length === 0;
  composerInput.style.height = "auto";
  composerInput.style.height = composerInput.scrollHeight + "px";
});

composerSubmit.addEventListener("click", async () => {
  const content = composerInput.value.trim();
  if (!content) return;
  composerSubmit.disabled = true;

  const res = await Api.createPost(content);
  if (res.ok) {
    composerInput.value = "";
    composerInput.style.height = "auto";
    loadFeed(true);
  } else if (res.status === 429) {
    alert("You're posting too fast. Wait a bit and try again.");
  }
  composerSubmit.disabled = composerInput.value.trim().length === 0;
});

// ---------- Notifications ----------

async function loadNotifBadge() {
  const res = await Api.getNotifications();
  if (!res.ok) return;
  const data = await res.json();
  const unread = data.results.filter(n => !n.is_read).length;
  const badge = document.getElementById("notif-badge");
  if (unread > 0) {
    badge.textContent = unread;
    badge.style.display = "flex";
  } else {
    badge.style.display = "none";
  }
}

// ---------- Auth ----------

document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const handle = document.getElementById("login-handle").value;
  const password = document.getElementById("login-password").value;
  const errorBanner = document.getElementById("auth-error");
  errorBanner.classList.remove("visible");

  const res = await Api.login(handle, password);
  if (!res.ok) {
    errorBanner.textContent = res.status === 429 ? "Too many attempts. Wait a moment and try again." : "Handle or password is incorrect.";
    errorBanner.classList.add("visible");
    return;
  }

  const data = await res.json();
  TokenStore.set(data.access, data.refresh);
  currentUserHandle = handle;
  showApp();
});

document.getElementById("logout-btn").addEventListener("click", async () => {
  await Api.logout();
  TokenStore.clear();
  showAuth();
});

function showApp() {
  document.getElementById("auth-screen").style.display = "none";
  document.getElementById("app-shell").style.display = "grid";

  const handle = currentUserHandle || "you";
  document.getElementById("nav-user-handle").textContent = "@" + handle;
  document.getElementById("nav-user-initial").textContent = initials(handle);
  document.getElementById("composer-avatar").textContent = initials(handle);

  loadFeed(true);
  loadNotifBadge();
}

function showAuth() {
  document.getElementById("app-shell").style.display = "none";
  document.getElementById("auth-screen").style.display = "block";
}

if (TokenStore.getAccess()) { showApp(); } else { showAuth(); }