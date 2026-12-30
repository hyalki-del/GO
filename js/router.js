// js/router.js
const DEFAULT_TOPIC = "home";

export function createTopicRouter({
  topics,
  homeEl,
  topicViewEl,
  topicTitleEl,
  topicBodyEl,
  backBtn,
  homeBtn,
  isDirty = () => false,
  confirmLeave = async () => true,
  onRouteChange = () => {},
}) {
  const stack = [];
  let currentTopic = DEFAULT_TOPIC;
  let navigating = false;

  function parseHash() {
    const raw = (window.location.hash || "").replace(/^#\/?/, "").trim();
    if (!raw || raw === DEFAULT_TOPIC) return DEFAULT_TOPIC;
    return topics.some((t) => t.id === raw) ? raw : DEFAULT_TOPIC;
  }

  function syncChrome() {
    const onHome = currentTopic === DEFAULT_TOPIC;
    if (homeEl) homeEl.hidden = !onHome;
    if (topicViewEl) topicViewEl.hidden = onHome;

    if (backBtn) {
      backBtn.disabled = stack.length === 0 && onHome;
      backBtn.setAttribute("aria-disabled", String(backBtn.disabled));
    }
    if (homeBtn) {
      homeBtn.setAttribute("aria-current", onHome ? "page" : "false");
    }
  }

  function renderTopic(id) {
    currentTopic = id;
    const meta = topics.find((t) => t.id === id);

    if (id === DEFAULT_TOPIC || !meta) {
      currentTopic = DEFAULT_TOPIC;
      if (topicTitleEl) topicTitleEl.textContent = "Groove On";
      if (topicBodyEl) topicBodyEl.innerHTML = "";
    } else {
      if (topicTitleEl) topicTitleEl.textContent = meta.title;
      if (topicBodyEl && typeof meta.render === "function") {
        meta.render(topicBodyEl);
      }
    }

    syncChrome();
    onRouteChange(currentTopic);
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  async function navigate(targetId, { recordHistory = true, replaceHash = false } = {}) {
    if (navigating) return;
    const normalized = topics.some((t) => t.id === targetId) ? targetId : DEFAULT_TOPIC;
    if (normalized === currentTopic) return;

    if (isDirty()) {
      const ok = await confirmLeave({ from: currentTopic, to: normalized });
      if (!ok) {
        // Restore hash if user canceled a browser back/hash jump
        if (window.location.hash !== `#/${currentTopic}`) {
          navigating = true;
          window.location.hash = currentTopic === DEFAULT_TOPIC ? "" : `#/${currentTopic}`;
          navigating = false;
        }
        return;
      }
    }

    navigating = true;
    try {
      if (recordHistory && currentTopic !== normalized) {
        stack.push(currentTopic);
      }
      const nextHash = normalized === DEFAULT_TOPIC ? "" : `#/${normalized}`;
      if (replaceHash) {
        window.history.replaceState(null, "", nextHash || window.location.pathname + window.location.search);
      } else if (window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      renderTopic(normalized);
    } finally {
      navigating = false;
    }
  }

  async function goBack() {
    if (stack.length > 0) {
      const prev = stack.pop();
      await navigate(prev, { recordHistory: false });
      return;
    }
    if (currentTopic !== DEFAULT_TOPIC) {
      await navigate(DEFAULT_TOPIC, { recordHistory: false });
    }
  }

  async function goHome() {
    await navigate(DEFAULT_TOPIC, { recordHistory: true });
  }

  function handleHashChange() {
    if (navigating) return;
    const requested = parseHash();
    void navigate(requested, { recordHistory: true });
  }

  function handleBeforeUnload(event) {
    if (!isDirty()) return;
    event.preventDefault();
    event.returnValue = "";
  }

  backBtn?.addEventListener("click", () => void goBack());
  homeBtn?.addEventListener("click", () => void goHome());
  window.addEventListener("hashchange", handleHashChange);
  window.addEventListener("beforeunload", handleBeforeUnload);

  // Initial mount without pushing a bogus history entry
  const initial = parseHash();
  if (initial !== DEFAULT_TOPIC) {
    stack.push(DEFAULT_TOPIC);
  }
  renderTopic(initial);

  return {
    navigate,
    goBack,
    goHome,
    getCurrentTopic: () => currentTopic,
    destroy() {
      window.removeEventListener("hashchange", handleHashChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    },
  };
}
