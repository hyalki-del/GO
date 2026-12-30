// scripts/smoke-test.mjs
// Run with: GROOVE_API_URL="https://script.google.com/macros/s/.../exec" node scripts/smoke-test.mjs

const API_URL = process.env.GROOVE_API_URL || "";
const TEST_EMAIL = process.env.GROOVE_TEST_EMAIL || "";
const TEST_OTP = process.env.GROOVE_TEST_OTP || "";
const TEST_BAND = process.env.GROOVE_TEST_BAND || "kiyi-trio";

if (!API_URL) {
  console.error("Missing GROOVE_API_URL");
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`FAIL: ${message}`);
  }
  console.log(`PASS: ${message}`);
}

async function getJson(params) {
  const url = new URL(API_URL);
  url.searchParams.set("v", "3");
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const res = await fetch(url.toString());
  const text = await res.text();
  return JSON.parse(text);
}

async function postJson(action, payload = {}, sessionToken = "") {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({
      version: 3,
      action,
      sessionToken: sessionToken || undefined,
      payload,
    }),
  });
  const text = await res.text();
  return JSON.parse(text);
}

async function main() {
  // 1. Public feed (no auth required)
  const pub = await getJson({ action: "public_feed" });
  assert(pub.ok === true && pub.version === 3, "public_feed returns version 3 envelope");
  assert(Array.isArray(pub.feed?.performances), "public_feed includes performances array");

  // 2. Protected GET without token must fail
  const unauthFeed = await getJson({ action: "member_feed", scope: "all" });
  assert(unauthFeed.ok === false && unauthFeed.code === "SESSION_EXPIRED", "member_feed rejects missing session");

  // 3. Protected POST without token must fail
  const unauthSave = await postJson("save_availability", { bandSlug: TEST_BAND, note: "smoke" });
  assert(unauthSave.ok === false && unauthSave.code === "SESSION_EXPIRED", "save_availability rejects missing session");

  // 4. Optional authenticated flow (when OTP is supplied)
  if (!TEST_EMAIL || !TEST_OTP) {
    console.log("SKIP: Set GROOVE_TEST_EMAIL and GROOVE_TEST_OTP to test OTP verify, RBAC, and draft CRUD.");
    return;
  }

  const verify = await postJson("auth_verify_otp", { email: TEST_EMAIL, code: TEST_OTP });
  assert(verify.ok === true && Boolean(verify.sessionToken), "auth_verify_otp issues session token");
  const token = verify.sessionToken;

  const memberFeed = await getJson({ action: "member_feed", scope: "all", sessionToken: token });
  assert(memberFeed.ok === true, "member_feed succeeds with valid session");

  // Seeded jam lineup repeatability check
  const jamA = await postJson("pick_jam_lineup", { seed: "smoke-seed-1", songId: "song-1" }, token);
  const jamB = await postJson("pick_jam_lineup", { seed: "smoke-seed-1", songId: "song-1" }, token);
  assert(
    jamA.ok === true && JSON.stringify(jamA.lineup) === JSON.stringify(jamB.lineup),
    "pick_jam_lineup is deterministic for identical seed"
  );

  // Draft save -> delete cleanup
  const saved = await postJson(
    "save_availability",
    { bandSlug: TEST_BAND, note: "smoke-test-draft", dates: ["2027-02-10"] },
    token
  );
  assert(saved.ok === true && Boolean(saved.draftId), "save_availability creates draft row");

  const deleted = await postJson(
    "delete_availability",
    { bandSlug: TEST_BAND, draftId: saved.draftId },
    token
  );
  assert(deleted.ok === true && deleted.deletedId === saved.draftId, "delete_availability removes draft row");

  // Admin-only Belirleyici check (expect ok:true for community_admin, ok:false for non-admin)
  const belirleyici = await postJson(
    "run_belirleyici",
    { slots: [{ id: "s1", date: "2027-02-20" }], restDays: 14, commitDraft: false },
    token
  );
  console.log("INFO: run_belirleyici result:", belirleyici.ok, belirleyici.error || "draft computed");
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
