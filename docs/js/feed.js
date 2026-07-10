let currentMode = "pull";
let nextCursor = null;
let isLoadingFeed = false;
let feedExhausted = false;

function extractCursor(nextUrl) {
  if (!nextUrl) return null;
  return new URL(nextUrl).searchParams.get("cursor");
}

async function loadFeed(reset = true) {
  const container = document.getElementById("feed-container");
  const sentinel = document.getElementById("load-sentinel");

  if (isLoadingFeed) return;
  isLoadingFeed = true;

  if (reset) {
    container.innerHTML = renderSkeletons();
    nextCursor = null;
    feedExhausted = false;
  } else {
    sentinel.innerHTML = `<div class="spinner" style="margin: 0 auto;"></div>`;
  }

  const res = await Api.getFeed(currentMode, nextCursor);

  if (!res.ok) {
    if (reset) container.innerHTML = renderEmptyState("Signal lost", "Check your connection and try again.");
    sentinel.innerHTML = "";
    isLoadingFeed = false;
    return;
  }

  const data = await res.json();
  const posts = Array.isArray(data) ? data : data.results;
  nextCursor = Array.isArray(data) ? null : extractCursor(data.next);
  feedExhausted = !nextCursor;

  if (reset) container.innerHTML = "";
  if (posts.length === 0 && reset) {
    container.innerHTML = renderEmptyState("Nothing here yet", "Follow someone to fill this timeline.");
  } else {
    container.insertAdjacentHTML("beforeend", posts.map(renderPost).join(""));
  }

  sentinel.innerHTML = feedExhausted && posts.length > 0
    ? `<span>You're all caught up.</span>`
    : "";

  isLoadingFeed = false;
}

// IntersectionObserver watches the sentinel div at the bottom of the feed;
// when it scrolls into view, load the next page. This avoids attaching a
// scroll listener that fires on every pixel of scroll - the observer only
// fires when the element actually crosses the viewport boundary.
const feedObserver = new IntersectionObserver((entries) => {
  entries.forEach(entry => {
    if (entry.isIntersecting && nextCursor && !isLoadingFeed && !feedExhausted) {
      loadFeed(false);
    }
  });
}, { rootMargin: "200px" });

document.addEventListener("DOMContentLoaded", () => {
  const sentinel = document.getElementById("load-sentinel");
  if (sentinel) feedObserver.observe(sentinel);
});

// ---------- Tabs ----------

document.querySelectorAll(".tab").forEach(tab => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
    tab.classList.add("active");
    currentMode = tab.dataset.mode;

    const explainer = document.getElementById("mode-explainer");
    explainer.innerHTML = currentMode === "push"
      ? `<strong style="color:var(--paper);">Following</strong> is precomputed the instant someone you follow posts, read straight from a Redis sorted set.`
      : `<strong style="color:var(--paper);">For You</strong> reads live from the database each time, cached briefly for speed.`;

    loadFeed(true);
  });
});