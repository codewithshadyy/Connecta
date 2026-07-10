let activePostId = null;

function renderComment(comment) {
  return `
    <div class="user-row" style="cursor:default;">
      <div class="avatar avatar-xs">${initials(comment.author_handle)}</div>
      <div style="flex:1;">
        <div style="font-size:13px;"><strong>${escapeHtml(comment.author_handle)}</strong> <span style="color:var(--muted);">· ${timeAgo(comment.created_at)}</span></div>
        <div style="font-size:14px; margin-top:2px;">${escapeHtml(comment.content)}</div>
      </div>
    </div>
  `;
}

async function openCommentsModal(postId) {
  activePostId = postId;
  const backdrop = document.getElementById("comments-backdrop");
  const list = document.getElementById("comments-list");
  backdrop.classList.add("open");
  list.innerHTML = `<div style="padding:30px; text-align:center;"><div class="spinner" style="margin:0 auto;"></div></div>`;

  const postCard = document.querySelector(`[data-post-id="${postId}"]`);
  document.getElementById("comments-post-preview").innerHTML = postCard ? postCard.outerHTML : "";

  const res = await Api.getComments(postId);
  if (!res.ok) {
    list.innerHTML = renderEmptyState("Couldn't load replies", "Try again in a moment.");
    return;
  }
  const data = await res.json();
  list.innerHTML = data.results.length
    ? data.results.map(renderComment).join("")
    : renderEmptyState("No replies yet", "Be the first to reply.");
}

function closeCommentsModal() {
  document.getElementById("comments-backdrop").classList.remove("open");
  activePostId = null;
}

document.getElementById("comments-close").addEventListener("click", closeCommentsModal);
document.getElementById("comments-backdrop").addEventListener("click", (e) => {
  if (e.target.id === "comments-backdrop") closeCommentsModal();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeCommentsModal();
});

document.getElementById("comment-submit").addEventListener("click", async () => {
  const input = document.getElementById("comment-input");
  const content = input.value.trim();
  if (!content || !activePostId) return;

  const res = await Api.postComment(activePostId, content);
  if (res.ok) {
    input.value = "";
    openCommentsModal(activePostId); // refresh list
    const countEl = document.querySelector(`[data-post-id="${activePostId}"] .comment-count`);
    if (countEl) countEl.textContent = parseInt(countEl.textContent) + 1;
  } else {
    showToast("Couldn't post your reply.", "error");
  }
});

document.getElementById("comment-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") document.getElementById("comment-submit").click();
});