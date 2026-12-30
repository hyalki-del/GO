export type Role = 'G' | 'B' | 'D' | 'V' | 'K';

export interface MemberRecord {
  id: string;
  name: string;
  roles: Role[];
  cap?: number;
}

export interface SongRecord {
  id: string;
  title: string;
  key?: string;
  bpm?: number;
  req: Role[];
}

export interface BandSnapshotV1 {
  v: 1;
  seed: number;
  members: MemberRecord[];
  songs: SongRecord[];
  votes: Record<string, Record<string, Role[]>>;
}

const VALID_ROLES = new Set<Role>(['G', 'B', 'D', 'V', 'K']);

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): Uint8Array {
  const normalized = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

async function transformDeflateRaw(
  input: Uint8Array,
  mode: 'deflate-raw' | 'inflate-raw'
): Promise<Uint8Array> {
  const StreamCtor = mode === 'deflate-raw' ? CompressionStream : DecompressionStream;
  const stream = new Blob([input])
    .stream()
    .pipeThrough(new StreamCtor('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>);
  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

export function normalizeSnapshot(input: unknown): BandSnapshotV1 | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Partial<BandSnapshotV1>;
  if (raw.v !== 1 || !Array.isArray(raw.members) || !Array.isArray(raw.songs)) return null;

  const members: MemberRecord[] = raw.members
    .filter((m): m is MemberRecord => Boolean(m && typeof m.id === 'string' && typeof m.name === 'string'))
    .map((m) => ({
      id: m.id,
      name: m.name.slice(0, 80),
      roles: Array.isArray(m.roles) ? m.roles.filter((r): r is Role => VALID_ROLES.has(r)) : [],
      ...(typeof m.cap === 'number' && m.cap > 0 ? { cap: Math.floor(m.cap) } : {}),
    }));

  const songs: SongRecord[] = raw.songs
    .filter((s): s is SongRecord => Boolean(s && typeof s.id === 'string' && typeof s.title === 'string'))
    .map((s) => ({
      id: s.id,
      title: s.title.slice(0, 120),
      ...(typeof s.key === 'string' && s.key ? { key: s.key.slice(0, 12) } : {}),
      ...(typeof s.bpm === 'number' && s.bpm > 0 ? { bpm: Math.min(300, Math.floor(s.bpm)) } : {}),
      req: Array.isArray(s.req) && s.req.length
        ? s.req.filter((r): r is Role => VALID_ROLES.has(r))
        : ['G', 'B', 'D', 'V'],
    }));

  const votes: Record<string, Record<string, Role[]>> = {};
  if (raw.votes && typeof raw.votes === 'object') {
    for (const [songId, byMember] of Object.entries(raw.votes)) {
      if (!byMember || typeof byMember !== 'object') continue;
      votes[songId] = {};
      for (const [memberId, roles] of Object.entries(byMember)) {
        if (!Array.isArray(roles)) continue;
        votes[songId][memberId] = roles.filter((r): r is Role => VALID_ROLES.has(r));
      }
    }
  }

  return {
    v: 1,
    seed: typeof raw.seed === 'number' && Number.isFinite(raw.seed) ? Math.floor(raw.seed) : 4201,
    members,
    songs,
    votes,
  };
}

export async function encodeBandHash(snapshot: BandSnapshotV1): Promise<string> {
  const normalized = normalizeSnapshot(snapshot);
  if (!normalized) throw new Error('Invalid BandSnapshotV1 payload');

  const jsonBytes = new TextEncoder().encode(JSON.stringify(normalized));
  let payload = jsonBytes;
  let prefix: 'z1.' | 'j1.' = 'j1.';

  if (typeof CompressionStream !== 'undefined') {
    payload = await transformDeflateRaw(jsonBytes, 'deflate-raw');
    prefix = 'z1.';
  }

  return `#band=${prefix}${toBase64Url(payload)}`;
}

export async function decodeBandHash(hash: string): Promise<BandSnapshotV1 | null> {
  const match = hash.match(/band=(z1|j1)\.([A-Za-z0-9\-_]+)/);
  if (!match) return null;

  const [, mode, encoded] = match;
  try {
    let bytes = fromBase64Url(encoded);
    if (mode === 'z1') {
      if (typeof DecompressionStream === 'undefined') return null;
      bytes = await transformDeflateRaw(bytes, 'inflate-raw');
    }
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return normalizeSnapshot(parsed);
  } catch {
    return null;
  }
}
