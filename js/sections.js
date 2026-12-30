// js/sections.js
const DEFAULT_DATA = {
  polls: [
    {
      id: "poll-1",
      question: "February session format?",
      status: "open",
      options: [
        { id: "a", label: "3 bands + open jam", votes: 11 },
        { id: "b", label: "2 long sets + backline workshop", votes: 7 },
      ],
    },
  ],
  jamSongs: [
    { id: "song-1", title: "Cantaloupe Island", key: "F minor", rolesNeeded: ["Drums", "Bass", "Keys"], raised: ["Bass"] },
    { id: "song-2", title: "Chameleon", key: "Bb minor", rolesNeeded: ["Drums", "Bass", "Guitar"], raised: [] },
    { id: "song-3", title: "Red Clay", key: "B minor", rolesNeeded: ["Drums", "Bass", "Horn"], raised: ["Drums"] },
  ],
  equipment: [
    { id: "eq-1", category: "Drums", name: "Snare 14x5.5 Steel", condition: "Good", custodian: "Kıyı Trio", status: "Ready" },
    { id: "eq-2", category: "Mics", name: "SM58 Pair + Clips", condition: "Good", custodian: "Modül 8", status: "Ready" },
    { id: "eq-3", category: "Cables", name: "XLR 10m Quad (x4)", condition: "Fair", custodian: "Sinyal Room", status: "On Loan" },
    { id: "eq-4", category: "Stands", name: "Boom Mic Stands (x3)", condition: "Good", custodian: "Dub Factory", status: "Ready" },
  ],
  forumThreads: [
    { id: "th-1", tag: "GEAR", title: "Drum key & spare heads box for Kadıköy", replies: 4, updated: "2h ago" },
    { id: "th-2", tag: "JAM", title: "Tempo lock notes on Chameleon intro", replies: 6, updated: "1d ago" },
  ],
};

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function seededPick(items, seedText) {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i += 1) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return items[Math.abs(hash) % items.length];
}

export function initSections({ approval, onNotify, api = null, getUser = () => null, initialData = DEFAULT_DATA }) {
  const state = {
    polls: structuredClone(initialData.polls),
    jamSongs: structuredClone(initialData.jamSongs),
    equipment: structuredClone(initialData.equipment),
    forumThreads: structuredClone(initialData.forumThreads),
    gearFilter: "All",
    selectedVote: {},
    seed: "groove-2027-01-23",
    serverLineup: null,
    belirleyiciSlots: "2027-01-09, 2027-01-23, 2027-02-06",
    belirleyiciRestDays: 14,
    belirleyiciDraft: [],
    lastDraftBatchId: null,
  };

  const pollsEl = document.getElementById("polls");
  const jamEl = document.getElementById("jam");
  const equipmentEl = document.getElementById("equipment");
  const forumEl = document.getElementById("forum");
  const portalEl = document.getElementById("portal");

  function renderPolls() {
    if (!pollsEl) return;
    const poll = state.polls[0];
    const total = poll.options.reduce((sum, o) => sum + o.votes, 0) || 1;
    const picked = state.selectedVote[poll.id] || poll.options[0].id;

    pollsEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:baseline; gap:0.5rem;">
        <div class="eyebrow">04 · Anket</div>
        <span class="eyebrow">${escapeHtml(poll.status)}</span>
      </div>
      <h2 style="margin:0.35rem 0 0.7rem;">${escapeHtml(poll.question)}</h2>
      <div style="display:grid; gap:0.45rem;">
        ${poll.options
          .map((opt) => {
            const pct = Math.round((opt.votes / total) * 100);
            return `
              <label style="display:flex; justify-content:space-between; align-items:center; gap:0.75rem; padding:0.55rem 0.75rem; background:var(--bg); border:1px solid var(--border); border-radius:2px; cursor:pointer;">
                <span style="display:flex; align-items:center; gap:0.55rem;">
                  <input type="radio" name="poll-${poll.id}" value="${opt.id}" ${picked === opt.id ? "checked" : ""} />
                  <span>${escapeHtml(opt.label)}</span>
                </span>
                <span class="eyebrow">${opt.votes} (${pct}%)</span>
              </label>
            `;
          })
          .join("")}
      </div>
      <div class="draft-bar">
        <button id="castVoteBtn" class="btn btn--accent" type="button">Save Vote</button>
      </div>
    `;

    pollsEl.querySelectorAll(`input[name="poll-${poll.id}"]`).forEach((radio) => {
      radio.addEventListener("change", () => {
        state.selectedVote[poll.id] = radio.value;
      });
    });

    pollsEl.querySelector("#castVoteBtn")?.addEventListener("click", () => {
      const opt = poll.options.find((o) => o.id === picked) || poll.options[0];
      approval.requestApproval({
        kind: "save",
        summary: `Record vote for "${opt.label}" in "${poll.question}".`,
        onApproved: () => {
          opt.votes += 1;
          renderPolls();
          onNotify(`Vote recorded: ${opt.label}`);
        },
      });
    });
  }

  function renderJam() {
    if (!jamEl) return;
    const pickedSong = seededPick(state.jamSongs, state.seed);
    const lineupHtml = Array.isArray(state.serverLineup)
      ? `<div class="agenda" style="margin-bottom:0.75rem;">
          ${state.serverLineup
            .map(
              (slot) => `
                <div class="row" style="grid-template-columns: 110px 1fr;">
                  <span class="eyebrow">${escapeHtml(slot.role)}</span>
                  <strong>${escapeHtml(slot.displayName)}</strong>
                </div>
              `
            )
            .join("")}
        </div>`
      : "";

    jamEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:0.5rem;">
        <div class="eyebrow">05 · Jam Session</div>
        <span class="eyebrow">Seeded Pick: ${escapeHtml(pickedSong.title)}</span>
      </div>
      <div class="draft-bar" style="margin-bottom:0.75rem;">
        <input id="jamSeedInput" class="field" type="text" value="${escapeHtml(state.seed)}" aria-label="Jam picker seed" />
        <button id="pickJamBtn" class="btn" type="button">Preview Seeded Lineup</button>
        <button id="serverPickJamBtn" class="btn btn--accent" type="button">Server Role Picker</button>
      </div>
      ${lineupHtml}
      <div class="agenda">
        ${state.jamSongs
          .map(
            (song) => `
              <div class="row" style="grid-template-columns: 1fr auto auto;">
                <div>
                  <strong>${escapeHtml(song.title)}</strong>
                  <div class="eyebrow">${escapeHtml(song.key)} · Roles: ${escapeHtml(song.rolesNeeded.join(", "))}</div>
                </div>
                <span class="eyebrow">Raised: ${escapeHtml(song.raised.join(", ") || "None")}</span>
                <button class="btn" data-hand-song="${song.id}" type="button">Raise Hand</button>
              </div>
            `
          )
          .join("")}
      </div>
    `;

    jamEl.querySelector("#pickJamBtn")?.addEventListener("click", () => {
      const nextSeed = jamEl.querySelector("#jamSeedInput")?.value.trim() || "groove-jam";
      state.seed = nextSeed;
      state.serverLineup = null;
      renderJam();
      onNotify(`Seeded lineup updated for "${nextSeed}".`);
    });

    jamEl.querySelector("#serverPickJamBtn")?.addEventListener("click", async () => {
      const nextSeed = jamEl.querySelector("#jamSeedInput")?.value.trim() || "groove-jam";
      state.seed = nextSeed;
      if (!api?.isConfigured() || !api?.hasSession()) {
        onNotify("Sign in + set groove-api-url to run server jam_hands picker.");
        return;
      }
      const res = await api.pickJamLineup({
        seed: nextSeed,
        songId: pickedSong.id,
        rolesNeeded: pickedSong.rolesNeeded,
      });
      if (!res.ok) {
        onNotify(res.error || "Jam picker failed.");
        return;
      }
      state.serverLineup = res.lineup || [];
      renderJam();
      onNotify(`Server lineup picked for ${pickedSong.title}.`);
    });

    jamEl.querySelectorAll("[data-hand-song]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const song = state.jamSongs.find((s) => s.id === btn.dataset.handSong);
        if (!song) return;
        approval.requestApproval({
          kind: "save",
          summary: `Save hand-raise for "${song.title}" (Member role).`,
          onApproved: () => {
            if (!song.raised.includes("Member")) song.raised.push("Member");
            renderJam();
            onNotify(`Hand raised for ${song.title}`);
          },
        });
      });
    });
  }

  function renderEquipment() {
    if (!equipmentEl) return;
    const categories = ["All", "Drums", "Mics", "Cables", "Stands"];
    const filtered =
      state.gearFilter === "All"
        ? state.equipment
        : state.equipment.filter((item) => item.category === state.gearFilter);

    equipmentEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.65rem;">
        <div class="eyebrow">06 · Paylaşımdaki Ekipmanlar</div>
        <div style="display:flex; gap:0.3rem; flex-wrap:wrap;">
          ${categories
            .map(
              (cat) => `
                <button class="btn ${state.gearFilter === cat ? "btn--accent" : ""}" data-gear-cat="${cat}" type="button">
                  ${escapeHtml(cat)}
                </button>
              `
            )
            .join("")}
        </div>
      </div>
      <div class="agenda">
        ${filtered
          .map(
            (item) => `
              <div class="row" style="grid-template-columns: 95px 1fr auto auto;">
                <span class="eyebrow">${escapeHtml(item.category)}</span>
                <span><strong>${escapeHtml(item.name)}</strong> <span class="eyebrow">· ${escapeHtml(item.custodian)}</span></span>
                <span class="eyebrow">${escapeHtml(item.condition)}</span>
                <button class="btn btn--danger" data-gear-remove="${item.id}" type="button">Remove</button>
              </div>
            `
          )
          .join("")}
      </div>
    `;

    equipmentEl.querySelectorAll("[data-gear-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.gearFilter = btn.dataset.gearCat;
        renderEquipment();
      });
    });

    equipmentEl.querySelectorAll("[data-gear-remove]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = state.equipment.find((e) => e.id === btn.dataset.gearRemove);
        if (!item) return;
        approval.requestApproval({
          kind: "delete",
          summary: `Remove "${item.name}" from Paylaşımdaki Ekipmanlar?`,
          onApproved: () => {
            state.equipment = state.equipment.filter((e) => e.id !== item.id);
            renderEquipment();
            onNotify(`Removed ${item.name}`);
          },
        });
      });
    });
  }

  function renderForum() {
    if (!forumEl) return;
    forumEl.innerHTML = `
      <div class="eyebrow" style="margin-bottom:0.6rem;">07 · Forum</div>
      <div class="agenda">
        ${state.forumThreads
          .map(
            (th) => `
              <div class="row" style="grid-template-columns: 75px 1fr auto auto;">
                <span class="tag-show">${escapeHtml(th.tag)}</span>
                <strong>${escapeHtml(th.title)}</strong>
                <span class="eyebrow">${th.replies} replies</span>
                <span class="eyebrow">${escapeHtml(th.updated)}</span>
              </div>
            `
          )
          .join("")}
      </div>
    `;
  }

  function renderBelirleyiciDrawer() {
    if (!portalEl) return;
    let adminBox = portalEl.querySelector("#belirleyiciBox");
    if (!adminBox) {
      adminBox = document.createElement("div");
      adminBox.id = "belirleyiciBox";
      adminBox.style.marginTop = "1rem";
      adminBox.style.paddingTop = "0.9rem";
      adminBox.style.borderTop = "1px solid var(--border)";
      portalEl.appendChild(adminBox);
    }

    const user = getUser();
    const isAdmin = user?.globalRole === "community_admin";

    const draftRows = state.belirleyiciDraft.length
      ? `<div class="agenda" style="margin-top:0.65rem;">
          ${state.belirleyiciDraft
            .map((a) => {
              const bandLabel = a.assignedBand ? `${a.assignedBand.name} (${a.assignedBand.daysSince}d)` : "Unassigned";
              const warn = a.warnings?.length ? ` · ${a.warnings.join("; ")}` : "";
              return `
                <div class="row" style="grid-template-columns: 115px 1fr auto;">
                  <span class="eyebrow">${escapeHtml(a.date)}</span>
                  <strong>${escapeHtml(bandLabel)}</strong>
                  <span class="eyebrow">${escapeHtml(warn || "OK")}</span>
                </div>
              `;
            })
            .join("")}
        </div>`
      : "";

    adminBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:baseline; gap:0.5rem;">
        <div class="eyebrow">Performans Belirleyici (community_admin)</div>
        <span class="eyebrow">${isAdmin ? "Authorized" : "Preview / Sign in as admin"}</span>
      </div>
      <div class="draft-bar">
        <input id="slotsInput" class="field" type="text" value="${escapeHtml(state.belirleyiciSlots)}" placeholder="YYYY-MM-DD, YYYY-MM-DD" />
        <input id="restDaysInput" class="field" style="max-width:110px;" type="number" min="1" value="${Number(state.belirleyiciRestDays) || 14}" aria-label="Rest days" />
        <button id="previewBelirleyiciBtn" class="btn" type="button">Draft Schedule</button>
        <button id="commitBelirleyiciBtn" class="btn btn--accent" type="button">Save Draft to Sheet</button>
      </div>
      ${draftRows}
    `;

    const parseSlots = () =>
      (adminBox.querySelector("#slotsInput")?.value || "")
        .split(",")
        .map((s, idx) => ({ id: `slot-${idx + 1}`, date: s.trim() }))
        .filter((s) => s.date);

    adminBox.querySelector("#previewBelirleyiciBtn")?.addEventListener("click", async () => {
      const slots = parseSlots();
      const restDays = Number(adminBox.querySelector("#restDaysInput")?.value || 14);
      state.belirleyiciSlots = slots.map((s) => s.date).join(", ");
      state.belirleyiciRestDays = restDays;

      if (!api?.isConfigured() || !api?.hasSession()) {
        state.belirleyiciDraft = slots.map((s, i) => ({
          slotId: s.id,
          date: s.date,
          assignedBand: { name: ["Kıyı Trio", "Modül 8", "Dub Factory"][i % 3], daysSince: 21 },
          warnings: [],
        }));
        renderBelirleyiciDrawer();
        onNotify("Local preview generated (sign in as community_admin for live Sheet check).");
        return;
      }

      const res = await api.runBelirleyici({ slots, restDays, commitDraft: false });
      if (!res.ok) {
        onNotify(res.error || "Belirleyici preview failed.");
        return;
      }
      state.belirleyiciDraft = res.assignments || [];
      renderBelirleyiciDrawer();
      onNotify("Draft schedule computed.");
    });

    adminBox.querySelector("#commitBelirleyiciBtn")?.addEventListener("click", () => {
      const slots = parseSlots();
      const restDays = Number(adminBox.querySelector("#restDaysInput")?.value || 14);
      approval.requestApproval({
        kind: "save",
        summary: `Commit ${slots.length} Belirleyici draft rows to performances sheet (rest ${restDays}d)?`,
        onApproved: async () => {
          if (!api?.isConfigured() || !api?.hasSession()) {
            onNotify("Local only: configure groove-api-url and admin OTP to write performances.");
            return;
          }
          const res = await api.runBelirleyici({ slots, restDays, commitDraft: true });
          if (!res.ok) {
            onNotify(res.error || "Commit failed.");
            return;
          }
          state.lastDraftBatchId = res.draftId || null;
          state.belirleyiciDraft = res.assignments || [];
          renderBelirleyiciDrawer();
          onNotify(`Committed draft ${res.draftId || "ok"}.`);
        },
      });
    });
  }

  function renderAll() {
    renderPolls();
    renderJam();
    renderEquipment();
    renderForum();
    renderBelirleyiciDrawer();
  }

  renderAll();

  return {
    renderAll,
    hydrateMemberFeed(feed = {}) {
      if (Array.isArray(feed.polls) && feed.polls.length) state.polls = feed.polls;
      if (Array.isArray(feed.jamSongs) && feed.jamSongs.length) state.jamSongs = feed.jamSongs;
      if (Array.isArray(feed.equipment) && feed.equipment.length) state.equipment = feed.equipment;
      if (Array.isArray(feed.forumThreads) && feed.forumThreads.length) state.forumThreads = feed.forumThreads;
      renderAll();
    },
  };
}
