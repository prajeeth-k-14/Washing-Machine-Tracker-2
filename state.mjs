import { getStore } from "@netlify/blobs";

const J = (o, s = 200) =>
  new Response(JSON.stringify(o), {
    status: s,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const MESSAGE = "The washing is done, please collect them immediately.";
const SESSION_MAX_MS = 3 * 60 * 60 * 1000; // stale registrations expire after 3 h
const EDIT_WINDOW_MS = 2 * 60 * 1000;      // keypad user may re-enter a wrong number for 2 min

async function sendSms(phone) {
  const url = "https://www.fast2sms.com/dev/bulkV2?" + new URLSearchParams({
    authorization: process.env.FAST2SMS_KEY,
    route: "q",
    message: MESSAGE,
    numbers: phone,
  });
  try { const r = await fetch(url); const d = await r.json(); return r.ok && d.return !== false; }
  catch { return false; }
}

export default async (req) => {
  const store = getStore("washer");
  const now = Date.now();
  let s = (await store.get("state", { type: "json" })) ||
    { phone: null, registered: 0, minutes: null, updated: 0, seenRunning: false, zeros: 0 };

  if (req.method === "GET") {
    const running = now - s.updated < 120000 && s.minutes > 0;
    return J({ running, minutes: running ? s.minutes : null, phone: s.phone });
  }

  const b = await req.json().catch(() => ({}));
  if (b.secret !== process.env.UPDATE_SECRET) return J({ error: "forbidden" }, 403);

  // ---- ESP32 keypad: user's mobile number ----
  if (b.action === "register") {
    const phone = String(b.phone || "").replace(/\D/g, "").slice(-10);
    if (!/^[6-9]\d{9}$/.test(phone)) return J({ error: "invalid number" }, 400);
    const age = now - s.registered;
    if (s.phone && age > EDIT_WINDOW_MS && age < SESSION_MAX_MS) return J({ error: "machine already registered" }, 409);
    s = { ...s, phone, registered: now, zeros: 0,
          seenRunning: now - s.updated < 120000 && s.minutes > 0 };
    await store.setJSON("state", s);
    return J({ ok: true });
  }

  // ---- receiver.py: new timer reading ----
  if (b.action === "update") {
    const m = parseInt(b.minutes, 10);
    if (Number.isNaN(m)) return J({ error: "bad value" }, 400);
    s.minutes = m; s.updated = now;
    if (m > 0) { s.seenRunning = true; s.zeros = 0; } else s.zeros++;

    // finished: seen running, then 00 on two consecutive readings (avoids misreads)
    if (s.phone && s.seenRunning && s.zeros >= 2) {
      if (await sendSms(s.phone)) { s.phone = null; s.seenRunning = false; }
    }
    await store.setJSON("state", s);
    return J({ ok: true });
  }
  return J({ error: "unknown action" }, 400);
};

export const config = { path: "/api/state" };
