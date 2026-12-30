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

export function initSections({ approval, onNotify, initialData = DEFAULT_DATA }) {
  const state = {
    polls: structuredClone(initialData.polls),
    jamSongs: structuredClone(initialData.jamSongs),
    equipment: structuredClone(initialData.equipment),
    forumThreads: structuredClone(initialData.forumThreads),
    gearFilter: "All",
    selectedVote: {},
    seed: "groove-2027-01-23",
  };

  const pollsEl = document.getElementById("polls");
  const jamEl = document.getElementById("jam");
  const equipmentEl = document.getElementById("equipment");
  const forumEl = document.getElementById("forum");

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

    jamEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:baseline; flex-wrap:wrap; gap:0.5rem;">
        <div class="eyebrow">05 · Jam Session</div>
        <span class="eyebrow">Seeded Pick: ${escapeHtml(pickedSong.title)}</span>
      </div>
      <div class="draft-bar" style="margin-bottom:0.75rem;">
        <input id="jamSeedInput" class="field" type="text" value="${escapeHtml(state.seed)}" aria-label="Jam picker seed" />
        <button id="pickJamBtn" class="btn" type="button">Preview Seeded Lineup</button>
      </div>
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
      renderJam();
      onNotify(`Seeded lineup updated for "${nextSeed}".`);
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

  function renderAll() {
    renderPolls();
    renderJam();
    renderEquipment();
    renderForum();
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
