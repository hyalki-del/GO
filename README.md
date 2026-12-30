# Joint Band Jam Shuffler

Zero-`localhost`, zero-Google-Sheets, zero-GitHub jam session planner. Bandmates maintain a shared repertoire, vote on their `G/B/D/V/K` seats, and generate a deterministic 3-song jam call sheet shareable via a compressed URL hash (`#band=`).

## Run Without a Server
1. Open `index.html` directly in any modern browser (`file://`), or drop it onto any static edge host.
2. Edit musicians, role tags, repertoire, and votes.
3. Click **Shuffle 3** to lock a seed, then **Copy Link** to share the `#band=` snapshot.
4. Click **Print Sheet** for a clean `@media print` call sheet.

## Persistence & Trade-offs
* **Local cache:** `localStorage` stores fast edits on the current device.
* **Shareable state:** URL `#band=` encodes a `v:1` snapshot using `deflate-raw` + base64url (JSON fallback if `CompressionStream` is unavailable).
* **No silent sync:** Edits after loading a link mark the session `LOCAL` until you re-share a new `#band=` hash.

## Project Layout
* `index.html` — Self-contained Rams-aligned UI and solver.
* `docs/spec.md` — Invariants, failure modes, and Dieter Rams audit.
* `docs/role-codes.md` — Core (`G/B/D/V/K`), optional, and operational codes.
* `src/theme.css` — Role color tokens and print layout rules.
* `src/codec.ts` — Snapshot compression and validation codec.
* `src/shuffler.ts` — Seeded 3-song constrained assignment engine.
* `tests/fixtures/demo-snapshot.json` — Golden `v:1` test fixture.
