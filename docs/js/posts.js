function renderPost(post) {
  const barType = post.media_items && post.media_items.length ? post.media_items[0].media_type : "text";
  const mediaHtml = (post.media_items || []).map(m => {
    if (m.media_type === "image") return `<div class="post-media"><img src="${m.url}" alt="" loading="lazy"></div>`;
    if (m.media_type === "video") return `<div class="post-media"><video controls preload="metadata" src="${m.url}"></video></div>`;
    return "";
  }).join("");

  return `
    <article class="post-card fade-in" data-post-id="${post.id}" data-author="${escapeHtml(post.author_handle)}" tabindex="0">
      <div class="signal-bar ${barType}"></div>
      <div class="avatar avatar-sm post-avatar-el" data-author="${escapeHtml(post.author_handle)}">${initials(post.author_handle)}</div>
      <div class="post-body">
        <div class="post-meta">
          <span class="post-handle">${escapeHtml(post.author_handle)}</span>
          <span class="post-at">@${escapeHtml(post.author_handle)}</span>
          <span class="post-time">· ${timeAgo(post.created_at)}</span>
        </div>
        <p class="post-content">${escapeHtml(post.content)}</p>
        ${mediaHtml}
        <div class="post-actions">
          <button class="comment-btn" aria-label="Reply"><span class="icon">◈</span><span class="comment-count">${post.comment_count}</span></button>
          <button class="repost-btn" title="UI only — reposts aren't implemented yet" aria-label="Repost"><span class="icon">⇄</span><span>0</span></button>
          <button class="like-btn" data-liked="false" aria-label="Like" aria-pressed="false"><span class="icon">♦</span><span class="like-count">${post.like_count}</span></button>
          <button class="bookmark-btn" title="UI only — bookmarks aren't implemented yet" aria-label="Bookmark"><span class="icon">⚑</span></button>
          <button class="share-btn" aria-label="Share"><span class="icon">↗</span></button>
        </div>
      </div>
    </article>
  `;
}

function renderSkeletonPost() {
  return `
    <div class="skeleton-post">
      <div class="skeleton skeleton-avatar"></div>
      <div class="skeleton-lines">
        <div class="skeleton skeleton-line w-40"></div>
        <div class="skeleton skeleton-line w-90"></div>
        <div class="skeleton skeleton-line w-60"></div>
      </div>
    </div>
  `;
}

function renderSkeletons(count = 4) {
  return Array.from({ length: count }).map(renderSkeletonPost).join("");
}

function renderEmptyState(title, sub) {
  return `
    <div class="empty-state fade-in">
      <div class="empty-icon">◌</div>
      <div class="empty-title">${escapeHtml(title)}</div>
      <div class="empty-sub">${escapeHtml(sub)}</div>
    </div>
  `;
}

// ---------- Like handling (event delegation, shared across feed + modal) ----------

async function handleLikeClick(likeBtn) {
  const card = likeBtn.closest("[data-post-id]");
  const postId = card.dataset.postId;
  const isLiked = likeBtn.dataset.liked === "true";
  const countSpan = likeBtn.querySelector(".like-count");

  likeBtn.classList.toggle("liked");
  likeBtn.dataset.liked = (!isLiked).toString();
  likeBtn.setAttribute("aria-pressed", (!isLiked).toString());
  likeBtn.querySelector(".icon").classList.add("animate-like");
  countSpan.textContent = parseInt(countSpan.textContent) + (isLiked ? -1 : 1);
  likeBtn.classList.add("animate-like");
  setTimeout(() => likeBtn.classList.remove("animate-like"), 400);

  const res = await Api.toggleLike(postId, isLiked);
  if (!res.ok) {
    likeBtn.classList.toggle("liked");
    likeBtn.dataset.liked = isLiked.toString();
    countSpan.textContent = parseInt(countSpan.textContent) + (isLiked ? 1 : -1);
    showToast("Couldn't update like. Try again.", "error");
  } else {
    const data = await res.json();
    countSpan.textContent = data.like_count;
  }
}

document.addEventListener("click", (e) => {
  const likeBtn = e.target.closest(".like-btn");
  if (likeBtn) { handleLikeClick(likeBtn); return; }

  const repostBtn = e.target.closest(".repost-btn");
  if (repostBtn) { showToast("Reposts aren't available yet.", "default"); return; }

  const bookmarkBtn = e.target.closest(".bookmark-btn");
  if (bookmarkBtn) { showToast("Bookmarks aren't available yet.", "default"); return; }

  const shareBtn = e.target.closest(".share-btn");
  if (shareBtn) {
    const card = shareBtn.closest("[data-post-id]");
    navigator.clipboard?.writeText(`${window.location.origin}/pages/index.html#post-${card.dataset.postId}`);
    showToast("Link copied to clipboard.", "success");
    return;
  }

  const commentBtn = e.target.closest(".comment-btn");
  if (commentBtn) {
    const card = commentBtn.closest("[data-post-id]");
    openCommentsModal(card.dataset.postId);
    return;
  }

  const authorEl = e.target.closest("[data-author]");
  if (authorEl && !e.target.closest(".post-actions")) {
    window.location.href = `profile.html?handle=${encodeURIComponent(authorEl.dataset.author)}`;
  }
});