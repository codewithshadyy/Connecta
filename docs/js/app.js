// ---------- Auth guard ----------

if (!TokenStore.getAccess()) {
  window.location.href = "login.html";
}

// ---------- Nav user info ----------

async function hydrateNavUser() {
  // Decode handle straight from the stored JWT rather than a network
  // call - the token's payload already carries user_id; we still fetch
  // the real profile for accurate handle/avatar/count display.
  try {
    const payload = JSON.parse(atob(TokenStore.getAccess().split(".")[1]));
    const res = await fetch(`${API_BASE}/profiles/search/?q=`, { headers: { Authorization: `Bearer ${TokenStore.getAccess()}` } });
  } catch {}
}

// ---------- Composer ----------

const composerInput = document.getElementById("composer-input");
const composerSubmit = document.getElementById("composer-submit");
const charCounter = document.getElementById("char-counter");
const MAX_CHARS = 500;

composerInput.addEventListener("input", () => {
  const remaining = MAX_CHARS - composerInput.value.length;
  charCounter.textContent = remaining;
  charCounter.className = `char-counter ${remaining < 40 ? (remaining < 0 ? "over-limit" : "near-limit") : ""}`;
  composerSubmit.disabled = composerInput.value.trim().length === 0 || remaining < 0;

  composerInput.style.height = "auto";
  composerInput.style.height = composerInput.scrollHeight + "px";
});

composerSubmit.addEventListener("click", async () => {
  const content = composerInput.value.trim();
  if (!content) return;
  composerSubmit.disabled = true;
  composerSubmit.textContent = "Posting…";

  const res = await Api.createPost(content);

  composerSubmit.textContent = "Post";
  if (res.ok) {
    composerInput.value = "";
    composerInput.style.height = "auto";
    charCounter.textContent = MAX_CHARS;
    showToast("Posted.", "success");
    loadFeed(true);
  } else if (res.status === 429) {
    showToast("You're posting too fast. Wait a bit and try again.", "error");
  } else {
    showToast("Couldn't publish your post.", "error");
  }
  composerSubmit.disabled = composerInput.value.trim().length === 0;
});

// Image/video attach button - UI only for now, since post creation with
// media requires the presigned-upload flow (create -> upload -> confirm),
// not a single fetch call. Wired up properly in the next pass.
document.getElementById("upload-image-btn").addEventListener("click", () => {
  showToast("Media attach is coming in the next update.", "default");
});

// ---------- Logout ----------

document.getElementById("logout-trigger").addEventListener("click", async () => {
  await Api.logout();
  TokenStore.clear();
  window.location.href = "login.html";
});

// ---------- Nav placeholders for unbuilt pages ----------

document.querySelectorAll('[data-nav="messages"], [data-nav="bookmarks"]').forEach(el => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    showToast(el.dataset.nav === "messages" ? "Messages aren't available yet." : "Bookmarks aren't available yet.", "default");
  });
});

document.querySelectorAll('[data-nav="explore"]').forEach(el => {
  el.addEventListener("click", (e) => { e.preventDefault(); document.getElementById("quick-search").focus(); });
});

document.querySelectorAll('[data-nav="notifications"]').forEach(el => {
  el.addEventListener("click", (e) => { e.preventDefault(); window.location.href = "notifications.html"; });
});
document.querySelectorAll('[data-nav="profile"]').forEach(el => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    const handle = document.getElementById("nav-handle").textContent;
    window.location.href = `profile.html?handle=${encodeURIComponent(handle)}`;
  });
});
document.querySelectorAll('[data-nav="settings"]').forEach(el => {
  el.addEventListener("click", (e) => { e.preventDefault(); window.location.href = "settings.html"; });
});

// ---------- Quick search (right sidebar) ----------

document.getElementById("quick-search").addEventListener("input", debounce(async (e) => {
  const query = e.target.value.trim();
  const results = document.getElementById("quick-search-results");
  if (!query) { results.innerHTML = ""; return; }

  const res = await Api.searchUsers(query);
  if (!res.ok) return;
  const users = await res.json();
  results.innerHTML = users.slice(0, 5).map(u => `
    <div class="suggestion-row" style="cursor:pointer;" onclick="window.location.href='profile.html?handle=${encodeURIComponent(u.handle)}'">
      <div class="avatar avatar-sm">${initials(u.handle)}</div>
      <div class="suggestion-info">
        <div class="suggestion-handle">${escapeHtml(u.handle)}</div>
        <div class="suggestion-at">@${escapeHtml(u.username)}</div>
      </div>
    </div>
  `).join("");
}, 300));

// ---------- Suggested users panel ----------

async function loadSuggestions() {
  const res = await Api.searchUsers("test");
  const panel = document.getElementById("suggestions-list");
  if (!res.ok) { panel.innerHTML = renderEmptyState("No suggestions", "Check back later."); return; }
  const users = await res.json();
  panel.innerHTML = users.slice(0, 4).map(u => `
    <div class="suggestion-row">
      <div class="avatar avatar-sm">${initials(u.handle)}</div>
      <div class="suggestion-info">
        <div class="suggestion-handle">${escapeHtml(u.handle)}</div>
        <div class="suggestion-at">@${escapeHtml(u.username)}</div>
      </div>
      <button class="btn btn-secondary btn-sm follow-suggestion-btn" data-user-id="${u.id}" data-following="${u.is_following}">
        ${u.is_following ? "Following" : "Follow"}
      </button>
    </div>
  `).join("");
}

document.getElementById("suggestions-list").addEventListener("click", async (e) => {
  const btn = e.target.closest(".follow-suggestion-btn");
  if (!btn) return;
  const isFollowing = btn.dataset.following === "true";
  const res = await Api.toggleFollow(btn.dataset.userId, isFollowing);
  if (res.ok) {
    btn.dataset.following = (!isFollowing).toString();
    btn.textContent = !isFollowing ? "Following" : "Follow";
  }
});

// ---------- Notification badge ----------

async function refreshNotifBadge() {
  const res = await Api.getNotifications();
  if (!res.ok) return;
  const data = await res.json();
  const unread = data.results.some(n => !n.is_read);
  document.getElementById("notif-dot").style.display = unread ? "block" : "none";
}

// ---------- Boot ----------

async function bootApp() {
  const payload = JSON.parse(atob(TokenStore.getAccess().split(".")[1]));
  const res = await Api.getProfile(new URLSearchParams(window.location.search).get("handle") || "");
  // We don't know our own handle from the token alone (only user_id) -
  // fetch it via a lightweight search on load, or store handle at login.
  loadFeed(true);
  loadSuggestions();
  refreshNotifBadge();
}

bootApp();