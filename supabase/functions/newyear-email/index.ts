// Supabase Edge Function: newyear-email
// Sends the New Year 2027 email through the business Gmail relay to the rows of email_campaign_sends that are
// still 'queued' (10 per call). A row is claimed ('sending') before the send, so nobody can get it twice.
// Needs the one-off x-send-key (only its SHA-256 is stored here).
import { createClient } from "npm:@supabase/supabase-js@2";
const CAMPAIGN = "newyear2027";
const KEY_SHA256 = "4e20482ced896f9daa0feca2b1de492fe46ba767a4b184f95c4de1f7a06c087d";
const TEMPLATE = "https://pharaohsbites.com/assets/email/2027/email.html";
const SUBJECT = "Happy New Year from Pharaoh's Bites 🎉 Our 2027 menu is here";
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: false, error: "method not allowed" }, 405);
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(req.headers.get("x-send-key") ?? ""));
  if ([...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, "0")).join("") !== KEY_SHA256) return json({ ok: false, error: "forbidden" }, 403);
  const url = Deno.env.get("RECEIPT_URL"), token = Deno.env.get("RECEIPT_TOKEN");
  if (!url || !token) return json({ ok: false, error: "relay not configured" }, 503);
  const t = await fetch(TEMPLATE + "?v=final");
  const tpl = await t.text();
  if (!t.ok || !tpl.includes("__NAME__") || tpl.includes("small family kitchen")) return json({ ok: false, error: "template not ready" }, 502);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: rows, error } = await db.from("email_campaign_sends").select("email, first_name").eq("campaign", CAMPAIGN).eq("status", "queued").order("email").limit(10);
  if (error) return json({ ok: false, error: error.message }, 500);
  let sent = 0, failed = 0;
  for (const r of rows ?? []) {
    const set = (from: string, v: Record<string, unknown>) => db.from("email_campaign_sends").update({ ...v, updated_at: new Date().toISOString() }).eq("campaign", CAMPAIGN).eq("email", r.email).eq("status", from).select("email");
    const { data: claimed } = await set("queued", { status: "sending" });
    if (!claimed?.length) continue;
    const res = await fetch(url, { method: "POST", body: JSON.stringify({ token, kind: "receipt", to: r.email, subject: SUBJECT, html: tpl.replace("__NAME__", () => esc(r.first_name)) }), signal: AbortSignal.timeout(25000) }).catch(() => null);
    const text = res ? await res.text().catch(() => "") : "network error or timeout";
    const ok = !!res?.ok && /"ok"\s*:\s*true/.test(text);
    ok ? sent++ : failed++;
    await set("sending", { status: ok ? "sent" : "failed", detail: ok ? null : text.slice(0, 150) });
    if (!ok) break; // stop at the first problem, nothing is retried by itself
  }
  return json({ ok: failed === 0, sent, failed });
});
