import { createApprovalGate } from "./approval.js";
import { initSideRail } from "./rail.js";
import { createGrooveApi } from "./api.js";
import { initSections } from "./sections.js";

const STORAGE_THEME_KEY = "go_theme";
const html = document.documentElement;
const themeBtn = document.getElementById("themeBtn");
const loginBtn = document.getElementById("loginBtn");
const toast = document.getElementById("toast");

const apiMeta = document.querySelector('meta[name="groove-api-url"]');
const api = createGrooveApi({ baseUrl: apiMeta?.content || "" });

let activeUser = null;
let lastDraftId = null;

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
  const container = document.getElementById("archiveList") || document.getElementById("archive");
  if (!container || !Array.isArray(items) || !items.length) return;

  const published = items.filter((p) => String(p.status || "published").toLowerCase() !== "draft");
  if (!published.length) return;

  const target =
    container.id === "archiveList" ? container : container.querySelector(".grid") || container;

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
  const container = document.getElementById("bandsList") || document.getElementById("bands");
  if (!container || !Array.isArray(bands) || !bands.length) return;

  const activeBands = bands.filter((b) => String(b.active ?? "true").toLowerCase() !== "false");
  const target =
    container.id === "bandsList" ? container : container.querySelector(".grid") || container;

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
  const container = document.getElementById("calendarList") || document.getElementById("calendar");
  if (!container || !Array.isArray(rows) || !rows.length) return;

  const target =
    container.id === "calendarList" ? container : container.querySelector(".agenda") || container;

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

// Approval gate for save / delete actions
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
const noteInput = document.getElementById("noteInput");
const targetBandSlug = () => activeUser?.bands?.[0]?.slug || "kiyi-trio";

document.getElementById("saveBtn")?.addEventListener("click", () => {
  const val = noteInput?.value.trim() || "(empty draft)";
  approval.requestApproval({
    kind: "save",
    summary: `Save availability draft for ${targetBandSlug()}: "${val}"`,
    onApproved: async () => {
      if (!api.isConfigured() || !api.hasSession()) {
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
      if (noteInput) noteInput.value = "";
      notify("Deleted draft from Sheets.");
    },
  });
});

syncAuthButton();
hydratePublicData();
hydrateMemberData();
