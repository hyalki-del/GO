import { createApprovalGate } from "./approval.js";
import { initSideRail } from "./rail.js";
import { createGrooveApi } from "./api.js";
import { initSections } from "./sections.js";
import { createTopicRouter } from "./router.js";

const STORAGE_THEME_KEY = "go_theme";
const html = document.documentElement;
const themeBtn = document.getElementById("themeBtn");
const loginBtn = document.getElementById("loginBtn");
const toast = document.getElementById("toast");
const dirtyBadge = document.getElementById("dirtyBadge");

const apiMeta = document.querySelector('meta[name="groove-api-url"]');
const api = createGrooveApi({ baseUrl: apiMeta?.content || "" });

let activeUser = null;
let lastDraftId = null;
let lastSavedNote = "";
let dirtyCount = 0;

function readTheme() {
  try {
    return localStorage.getItem(STORAGE_THEME_KEY) === "dark" ? "dark" : "semi-dark";
  } catch {
    return "semi-dark";
  }
}

function writeTheme(theme) {
  try {
    localStorage.setItem(STORAGE_THEME_KEY, theme);
  } catch {
    // Ignore storage blocks on restricted/sandboxed frames
  }
}

function applyTheme(theme) {
  html.setAttribute("data-theme", theme);
  if (themeBtn) {
    themeBtn.textContent = theme === "semi-dark" ? "Switch to Dark" : "Switch to Semi-Dark";
  }
}

function notify(msg) {
  if (!toast) return;
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(notify._t);
  notify._t = setTimeout(() => toast.classList.remove("show"), 2600);
}

function syncAuthButton() {
  if (!loginBtn) return;
  if (activeUser?.email) {
    loginBtn.textContent = activeUser.email;
    loginBtn.title = `Signed in (${activeUser.globalRole || "member"})`;
  } else {
    loginBtn.textContent = "Member Login";
    loginBtn.removeAttribute("title");
  }
}

function markDirty(flag = true) {
  dirtyCount = flag ? dirtyCount + 1 : 0;
  if (dirtyBadge) dirtyBadge.hidden = dirtyCount === 0;
}

function markClean() {
  dirtyCount = 0;
  if (dirtyBadge) dirtyBadge.hidden = true;
}

function normalizeDriveUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return "";
  const match = raw.match(/\/d\/([a-zA-Z0-9_-]+)/) || raw.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match?.[1]) {
    return `https://drive.google.com/uc?export=view&id=${match[1]}`;
  }
  return raw;
}

function escapeText(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderPublicPerformances(items = []) {
  const target = document.getElementById("archiveList");
  if (!target || !Array.isArray(items) || !items.length) return;
  const published = items.filter((p) => String(p.status || "published").toLowerCase() !== "draft");
  if (!published.length) return;

  target.innerHTML = published
    .map((perf) => {
      const imgUrl = normalizeDriveUrl(perf.media_url || perf.cover_url || "");
      const mediaHtml = imgUrl
        ? `<img src="${escapeText(imgUrl)}" alt="${escapeText(perf.title || perf.band_slug || "Performance")}" loading="lazy" style="width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:2px;margin-bottom:0.55rem;" />`
        : "";
      return `
        <article class="card">
          ${mediaHtml}
          <div class="eyebrow">${escapeText(perf.date || "")}</div>
          <h3 style="margin:0.25rem 0;">${escapeText(perf.title || perf.band_slug || "Session")}</h3>
          <div class="eyebrow">${escapeText(perf.venue || "Groove On Stage")}</div>
        </article>
      `;
    })
    .join("");
}

function renderPublicBands(bands = []) {
  const target = document.getElementById("bandsList");
  if (!target || !Array.isArray(bands) || !bands.length) return;
  const activeBands = bands.filter((b) => String(b.active ?? "true").toLowerCase() !== "false");

  target.innerHTML = activeBands
    .map((band) => {
      const logoUrl = normalizeDriveUrl(band.logo_url || "");
      const logoHtml = logoUrl
        ? `<img src="${escapeText(logoUrl)}" alt="${escapeText(band.name || band.slug)}" loading="lazy" style="width:44px;height:44px;object-fit:cover;border-radius:2px;border:1px solid var(--border);" />`
        : `<div class="eyebrow">${escapeText((band.slug || "GO").slice(0, 2).toUpperCase())}</div>`;
      return `
        <article class="card" style="display:flex;align-items:center;gap:0.75rem;">
          ${logoHtml}
          <div>
            <strong>${escapeText(band.name || band.slug)}</strong>
            <div class="eyebrow">Rest target: ${escapeText(band.rest_days || 14)}d</div>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderPublicCalendar(rows = []) {
  const target = document.getElementById("calendarList");
  if (!target || !Array.isArray(rows) || !rows.length) return;

  target.innerHTML = rows
    .filter((r) => String(r.visibility || "public").toLowerCase() !== "members")
    .map(
      (row) => `
        <div class="row" style="grid-template-columns: 115px 90px 1fr;">
          <span class="eyebrow">${escapeText(row.date || "")}</span>
          <span class="tag-show">${escapeText(row.type || "EVENT")}</span>
          <strong>${escapeText(row.title || "")}</strong>
        </div>
      `
    )
    .join("");
}

// Theme toggle
applyTheme(readTheme());
themeBtn?.addEventListener("click", () => {
  const next = html.getAttribute("data-theme") === "semi-dark" ? "dark" : "semi-dark";
  applyTheme(next);
  writeTheme(next);
});

// Approval gate for save / delete / leave confirmations
const approval = createApprovalGate({
  dialog: document.getElementById("approvalDialog"),
  titleEl: document.getElementById("approvalTitle"),
  descEl: document.getElementById("approvalDesc"),
  confirmBtn: document.getElementById("confirmApproval"),
  cancelBtn: document.getElementById("cancelApproval"),
  onNotify: notify,
});

// Sections (Anket, Jam, Gear, Forum, Belirleyici)
const sections = initSections({
  approval,
  onNotify: notify,
  api,
  getUser: () => activeUser,
});

const noteInput = document.getElementById("noteInput");
noteInput?.addEventListener("input", () => {
  if (noteInput.value.trim() !== lastSavedNote) {
    markDirty(true);
  }
});

function hasUnsavedChanges() {
  const draftChanged = Boolean(noteInput && noteInput.value.trim() !== lastSavedNote);
  return dirtyCount > 0 || draftChanged;
}

function confirmLeavePage({ from, to }) {
  return new Promise((resolve) => {
    approval.requestApproval({
      kind: "delete",
      summary: `Unsaved changes on "${from}". Leave without saving to open "${to}"?`,
      onApproved: () => {
        if (noteInput) noteInput.value = lastSavedNote;
        markClean();
        resolve(true);
      },
      onCancel: () => resolve(false),
    });
  });
}

function mountTopicIntoContainer(id, hostEl, container) {
  if (!hostEl) return;
  container.replaceChildren(hostEl);
  hostEl.hidden = false;
}

const topicDefs = [
  {
    id: "polls",
    title: "04 · Anket",
    render: (container) => mountTopicIntoContainer("polls", document.getElementById("polls"), container),
  },
  {
    id: "jam",
    title: "05 · Jam Session",
    render: (container) => mountTopicIntoContainer("jam", document.getElementById("jam"), container),
  },
  {
    id: "equipment",
    title: "06 · Paylaşımdaki Ekipmanlar",
    render: (container) => mountTopicIntoContainer("equipment", document.getElementById("equipment"), container),
  },
  {
    id: "forum",
    title: "07 · Forum",
    render: (container) => mountTopicIntoContainer("forum", document.getElementById("forum"), container),
  },
  {
    id: "portal",
    title: "Performans Belirleyici",
    render: (container) => mountTopicIntoContainer("portal", document.getElementById("portal"), container),
  },
];

const router = createTopicRouter({
  topics: topicDefs,
  homeEl: document.getElementById("homeView"),
  topicViewEl: document.getElementById("topicView"),
  topicTitleEl: document.getElementById("topicTitle"),
  topicBodyEl: document.getElementById("topicBody"),
  backBtn: document.getElementById("backBtn"),
  homeBtn: document.getElementById("homeBtn"),
  isDirty: hasUnsavedChanges,
  confirmLeave: confirmLeavePage,
  onRouteChange: (activeTopic) => {
    document.querySelectorAll(".rail-link").forEach((btn) => {
      btn.setAttribute("aria-current", btn.dataset.openTopic === activeTopic ? "page" : "false");
    });
  },
});

document.querySelectorAll("[data-open-topic]").forEach((el) => {
  el.addEventListener("click", (event) => {
    event.preventDefault();
    void router.navigate(el.dataset.openTopic);
  });
});

// OTP dialog (step 1: request code, step 2: verify code)
const otpDialog = document.getElementById("otpDialog");
const otpEmail = document.getElementById("otpEmail");
const sendOtpBtn = document.getElementById("sendOtpBtn");
const closeOtpDialog = document.getElementById("closeOtpDialog");

let otpStep = "request";
let otpCodeInput = document.getElementById("otpCode");

if (!otpCodeInput && otpEmail) {
  otpCodeInput = document.createElement("input");
  otpCodeInput.id = "otpCode";
  otpCodeInput.type = "text";
  otpCodeInput.inputMode = "numeric";
  otpCodeInput.placeholder = "6-digit code";
  otpCodeInput.style.display = "none";
  otpEmail.insertAdjacentElement("afterend", otpCodeInput);
}

function resetOtpModal() {
  otpStep = "request";
  if (otpCodeInput) {
    otpCodeInput.value = "";
    otpCodeInput.style.display = "none";
  }
  if (sendOtpBtn) sendOtpBtn.textContent = "Send Code";
}

loginBtn?.addEventListener("click", () => {
  if (api.hasSession()) {
    approval.requestApproval({
      kind: "delete",
      summary: "Sign out and clear the current OTP session token?",
      onApproved: () => {
        api.clearSession();
        activeUser = null;
        syncAuthButton();
        sections.renderAll();
        notify("Signed out.");
      },
    });
    return;
  }
  resetOtpModal();
  otpDialog?.showModal();
});

closeOtpDialog?.addEventListener("click", () => {
  resetOtpModal();
  otpDialog?.close();
});

sendOtpBtn?.addEventListener("click", async () => {
  const addr = otpEmail?.value.trim().toLowerCase() || "member@grooveon.org";

  if (otpStep === "request") {
    const res = await api.requestOtp(addr);
    if (res.offlineMock) {
      notify(`Offline mode: configure groove-api-url to send OTP to ${addr}.`);
      otpDialog?.close();
      return;
    }
    if (!res.ok) {
      notify(res.error || "Could not request OTP.");
      return;
    }
    otpStep = "verify";
    if (otpCodeInput) {
      otpCodeInput.style.display = "block";
      otpCodeInput.focus();
    }
    if (sendOtpBtn) sendOtpBtn.textContent = "Verify Code";
    notify(`Code sent to ${addr} (valid 10 min).`);
    return;
  }

  const code = otpCodeInput?.value.trim() || "";
  const res = await api.verifyOtp(addr, code);
  if (!res.ok) {
    notify(res.error || "Invalid or expired code.");
    return;
  }
  activeUser = res.user || { email: addr, globalRole: "member", bands: [] };
  syncAuthButton();
  resetOtpModal();
  otpDialog?.close();
  notify(`Signed in as ${activeUser.email}.`);
  await hydrateMemberData();
});

// Collapsible LHS rail
initSideRail({
  layout: document.getElementById("layout"),
  railArrowBtn: document.getElementById("railArrowBtn"),
  links: [...document.querySelectorAll(".rail-link")],
  isBlockedByModal: () => Boolean(approval.isOpen() || otpDialog?.open),
});

async function hydratePublicData() {
  const res = await api.getPublicFeed();
  if (!res.ok || !res.feed) return;
  renderPublicPerformances(res.feed.performances);
  renderPublicBands(res.feed.bands);
  renderPublicCalendar(res.feed.calendar);
}

async function hydrateMemberData() {
  if (!api.hasSession()) return;
  const res = await api.getMemberFeed("all");
  if (!res.ok || !res.feed) {
    if (res.code === "SESSION_EXPIRED") {
      activeUser = null;
      syncAuthButton();
    }
    return;
  }
  if (res.user) {
    activeUser = res.user;
    syncAuthButton();
  }
  sections.hydrateMemberFeed(res.feed);
}

// Draft save / delete wired through approval gate + API
const targetBandSlug = () => activeUser?.bands?.[0]?.slug || "kiyi-trio";

document.getElementById("saveBtn")?.addEventListener("click", () => {
  const val = noteInput?.value.trim() || "(empty draft)";
  approval.requestApproval({
    kind: "save",
    summary: `Save availability draft for ${targetBandSlug()}: "${val}"`,
    onApproved: async () => {
      if (!api.isConfigured() || !api.hasSession()) {
        lastSavedNote = val === "(empty draft)" ? "" : val;
        markClean();
        notify(`Saved locally (sign in + set API URL to sync): "${val}"`);
        return;
      }
      const res = await api.saveAvailabilityDraft({
        bandSlug: targetBandSlug(),
        draftId: lastDraftId,
        note: val,
      });
      if (!res.ok) {
        notify(res.error || "Save failed.");
        return;
      }
      lastDraftId = res.draftId || lastDraftId;
      lastSavedNote = val === "(empty draft)" ? "" : val;
      markClean();
      notify(`Saved draft (${lastDraftId || "ok"}).`);
    },
  });
});

document.getElementById("deleteBtn")?.addEventListener("click", () => {
  const val = noteInput?.value.trim() || "(current draft)";
  approval.requestApproval({
    kind: "delete",
    summary: `Permanently delete draft for ${targetBandSlug()}: "${val}"`,
    onApproved: async () => {
      if (!api.isConfigured() || !api.hasSession()) {
        if (noteInput) noteInput.value = "";
        lastSavedNote = "";
        markClean();
        notify(`Deleted locally: "${val}"`);
        return;
      }
      const res = await api.deleteAvailabilityDraft({
        bandSlug: targetBandSlug(),
        draftId: lastDraftId,
      });
      if (!res.ok) {
        notify(res.error || "Delete failed.");
        return;
      }
      lastDraftId = null;
      lastSavedNote = "";
      if (noteInput) noteInput.value = "";
      markClean();
      notify("Deleted draft from Sheets.");
    },
  });
});

syncAuthButton();
hydratePublicData();
hydrateMemberData();
