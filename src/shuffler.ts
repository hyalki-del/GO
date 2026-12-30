import type { BandSnapshotV1, MemberRecord, Role, SongRecord } from './codec';

export interface SeatSlot {
  role: Role;
  memberId: string | null;
}

export interface SongJamPlan {
  song: SongRecord;
  seats: SeatSlot[];
}

export interface JamShuffleResult {
  seed: number;
  plans: SongJamPlan[];
  warnings: string[];
  score: number;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function combinations<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  if (items.length < k) return [];
  const result: T[][] = [];
  const pick = (start: number, current: T[]) => {
    if (current.length === k) {
      result.push([...current]);
      return;
    }
    for (let i = start; i <= items.length - (k - current.length); i++) {
      current.push(items[i]);
      pick(i + 1, current);
      current.pop();
    }
  };
  pick(0, []);
  return result;
}

function memberCapForSet(member: MemberRecord, songCount: number, totalMembers: number): number {
  if (typeof member.cap === 'number' && member.cap > 0) return member.cap;
  if (totalMembers <= 4) return songCount;
  return Math.max(2, songCount - 1);
}

export function shuffleBandJam(
  snapshot: BandSnapshotV1,
  songCount = 3
): JamShuffleResult {
  const seed = Number.isFinite(snapshot.seed) ? Math.floor(snapshot.seed) : 4201;
  const rand = mulberry32(seed);
  const count = Math.min(Math.max(1, songCount), snapshot.songs.length);

  if (snapshot.songs.length === 0) {
    return {
      seed,
      plans: [],
      warnings: ['Add songs to generate a jam call sheet.'],
      score: Number.POSITIVE_INFINITY,
    };
  }

  // Pre-rank candidates on larger repertoires so combination search stays fast.
  const rankedSongs = [...snapshot.songs]
    .map((song) => {
      const sv = snapshot.votes[song.id] ?? {};
      const voters = new Set<string>();
      let coveredRoles = 0;
      for (const role of song.req) {
        const hasVoter = snapshot.members.some(
          (m) => m.roles.includes(role) && (sv[m.id] ?? []).includes(role)
        );
        if (hasVoter) coveredRoles++;
        for (const m of snapshot.members) {
          if ((sv[m.id] ?? []).includes(role)) voters.add(m.id);
        }
      }
      return { song, weight: coveredRoles * 100 + voters.size + rand() * 0.25 };
    })
    .sort((a, b) => b.weight - a.weight)
    .slice(0, Math.min(snapshot.songs.length, Math.max(count * 3, 9)))
    .map((entry) => entry.song);

  const candidateSets = combinations(rankedSongs, count);
  let best: JamShuffleResult | null = null;

  for (const songSet of candidateSets) {
    const songLoad = new Map<string, number>();
    const roleLoad = new Map<string, number>();
    const warnings: string[] = [];
    let unfilled = 0;

    const plans: SongJamPlan[] = songSet.map((song) => {
      const usedThisSong = new Set<string>();
      const songVotes = snapshot.votes[song.id] ?? {};

      // MRV heuristic: fill scarcest required seats first.
      const order = [...song.req].sort((a, b) => {
        const ca = snapshot.members.filter(
          (m) => m.roles.includes(a) && (songVotes[m.id] ?? []).includes(a)
        ).length;
        const cb = snapshot.members.filter(
          (m) => m.roles.includes(b) && (songVotes[m.id] ?? []).includes(b)
        ).length;
        return ca - cb;
      });

      const seatMap = new Map<Role, string | null>();

      for (const role of order) {
        const pool = snapshot.members.filter((m) => {
          if (!m.roles.includes(role)) return false;
          if (!(songVotes[m.id] ?? []).includes(role)) return false;
          if (usedThisSong.has(m.id)) return false;
          const cap = memberCapForSet(m, count, snapshot.members.length);
          return (songLoad.get(m.id) ?? 0) < cap;
        });

        if (pool.length === 0) {
          seatMap.set(role, null);
          unfilled++;
          warnings.push(`${song.title}: OPEN ${role}`);
          continue;
        }

        pool.sort((a, b) => {
          const costA =
            (songLoad.get(a.id) ?? 0) * 10 +
            (roleLoad.get(`${a.id}:${role}`) ?? 0) * 18 +
            rand();
          const costB =
            (songLoad.get(b.id) ?? 0) * 10 +
            (roleLoad.get(`${b.id}:${role}`) ?? 0) * 18 +
            rand();
          return costA - costB;
        });

        const chosen = pool[0];
        seatMap.set(role, chosen.id);
        usedThisSong.add(chosen.id);
        songLoad.set(chosen.id, (songLoad.get(chosen.id) ?? 0) + 1);
        const roleKey = `${chosen.id}:${role}`;
        roleLoad.set(roleKey, (roleLoad.get(roleKey) ?? 0) + 1);
      }

      return {
        song,
        seats: song.req.map((role) => ({
          role,
          memberId: seatMap.get(role) ?? null,
        })),
      };
    });

    const repeatPenalty = [...roleLoad.values()].reduce(
      (sum, c) => sum + Math.max(0, c - 1) * 25,
      0
    );
    const loadVariancePenalty = [...songLoad.values()].reduce(
      (sum, c) => sum + c * c * 2,
      0
    );
    const score = unfilled * 1000 + repeatPenalty + loadVariancePenalty;

    if (!best || score < best.score) {
      best = { seed, plans, warnings, score };
    }
  }

  return (
    best ?? {
      seed,
      plans: [],
      warnings: ['No valid song combination found.'],
      score: Number.POSITIVE_INFINITY,
    }
  );
}
