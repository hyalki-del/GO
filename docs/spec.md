# Specification & Invariants

## Scope & Constraints
* **Runtime:** Browser-only (`file://` or static edge hosting). No `localhost` dev server, no Google Sheets, no GitHub API/repo persistence.
* **Core objective:** Select a 3-song jam set from a shared repertoire and assign musicians to seats based on their role tags and per-song participation votes.

## Domain Model (`v:1`)
* `Role`: `'G' | 'B' | 'D' | 'V' | 'K'`
* `Member`: `{ id: string, name: string, roles: Role[], cap?: number }`
* `Song`: `{ id: string, title: string, key?: string, bpm?: number, req: Role[] }`
* `Votes`: `Record<songId, Record<memberId, Role[]>>`

## Hard Invariants
1. At most one musician fills a given `(song, role)` seat.
2. A musician may only fill `role` on `song` if `role` is in `member.roles` and in `votes[song][member]`.
3. At most one seat per `(member, song)` in a single jam set.
4. Shuffling with the same `(members, songs, votes, seed)` yields the same assignment.

## Soft Optimization Objectives (Minimized Cost)
1. Unfilled required seats (`+1000` per `OPEN` seat).
2. Repeated `(member, role)` across the 3-song set (`+25` per extra repeat).
3. Uneven stage load across the 3 songs (`+2 * count^2`).

## Failure Modes
* **Missing coverage:** Unfillable seats render as `OPEN` and emit a warning; no drummer is duplicated to fake a full band.
* **Malformed `#band=` hash:** Rejected cleanly; falls back to `localStorage` or the demo fixture without throwing.
* **XSS / untrusted strings:** All musician and song labels render via `textContent`, never raw HTML interpolation.

## Dieter Rams Audit Summary
* **Useful & understandable:** Per-song quorum dots expose missing roles before shuffling.
* **Honest:** Explicit `LOCAL` vs `LINKED` state indicator; no hidden server sync.
* **Unobtrusive & minimal:** 1px hairlines, tabular numbers, `@media print` stage sheet, and zero external runtime dependencies.
