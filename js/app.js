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
  themeBtn.textContent = theme === "semi-dark" ? "Switch to Dark" : "Switch to Semi-Dark";
}

function notify(msg) {
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(notify._t);
  notify._t = setTimeout(() => toast.classList.remove("show"), 2600);
}

function syncAuthButton() {
  if (activeUser?.email) {
    loginBtn.textContent = activeUser.email;
    loginBtn.title = `Signed in (${activeUser.globalRole || "member"})`;
  } else {
    loginBtn.textContent = "Member Login";
    loginBtn.removeAttribute("title");
  }
}

// Theme toggle
applyTheme(readTheme());
themeBtn.addEventListener("click", () => {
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

// Sections (Anket, Jam, Gear, Forum)
const sections = initSections({
  approval,
  onNotify: notify,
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
  otpCodeInput.value = "";
  otpCodeInput.style.display = "none";
  sendOtpBtn.textContent = "Send Code";
}

loginBtn.addEventListener("click", () => {
  if (api.hasSession()) {
    approval.requestApproval({
      kind: "delete",
      summary: "Sign out and clear the current OTP session token?",
      onApproved: () => {
        api.clearSession();
        activeUser = null;
        syncAuthButton();
        notify("Signed out.");
      },
    });
    return;
  }
  resetOtpModal();
  otpDialog.showModal();
});

closeOtpDialog.addEventListener("click", () => {
  resetOtpModal();
  otpDialog.close();
});

sendOtpBtn.addEventListener("click", async () => {
  const addr = otpEmail.value.trim().toLowerCase() || "member@grooveon.org";

  if (otpStep === "request") {
    const res = await api.requestOtp(addr);
    if (res.offlineMock) {
      notify(`Offline mode: configure groove-api-url to send OTP to ${addr}.`);
      otpDialog.close();
      return;
    }
    if (!res.ok) {
      notify(res.error || "Could not request OTP.");
      return;
    }
    otpStep = "verify";
    otpCodeInput.style.display = "block";
    otpCodeInput.focus();
    sendOtpBtn.textContent = "Verify Code";
    notify(`Code sent to ${addr} (valid 10 min).`);
    return;
  }

  const code = otpCodeInput.value.trim();
  const res = await api.verifyOtp(addr, code);
  if (!res.ok) {
    notify(res.error || "Invalid or expired code.");
    return;
  }
  activeUser = res.user || { email: addr, globalRole: "member", bands: [] };
  syncAuthButton();
  resetOtpModal();
  otpDialog.close();
  notify(`Signed in as ${activeUser.email}.`);
  await hydrateMemberData();
});

// Collapsible LHS rail
initSideRail({
  layout: document.getElementById("layout"),
  railArrowBtn: document.getElementById("railArrowBtn"),
  links: [...document.querySelectorAll(".rail-link")],
  isBlockedByModal: () => Boolean(approval.isOpen() || otpDialog.open),
});

async function hydratePublicData() {
  const res = await api.getPublicFeed();
  if (!res.ok || !res.feed) return;
  // Hook public calendar / performances / bands updates here as needed
}

async function hydrateMemberData() {
  if (!api.hasSession()) return;
  const res = await api.getMemberFeed("all");
  if (!res.ok || !res.feed) {
    syncAuthButton();
    return;
  }
  sections.hydrateMemberFeed(res.feed);
}

// Draft save / delete wired through approval gate + API
const noteInput = document.getElementById("noteInput");
const targetBandSlug = () => activeUser?.bands?.[0]?.slug || "kiyi-trio";

document.getElementById("saveBtn").addEventListener("click", () => {
  const val = noteInput.value.trim() || "(empty draft)";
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

document.getElementById("deleteBtn").addEventListener("click", () => {
  const val = noteInput.value.trim() || "(current draft)";
  approval.requestApproval({
    kind: "delete",
    summary: `Permanently delete draft for ${targetBandSlug()}: "${val}"`,
    onApproved: async () => {
      if (!api.isConfigured() || !api.hasSession()) {
        noteInput.value = "";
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
      noteInput.value = "";
      notify("Deleted draft from Sheets.");
    },
  });
});

syncAuthButton();
hydratePublicData();
hydrateMemberData();
