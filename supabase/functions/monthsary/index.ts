// Sparks: midnight monthsary push. Called once a day by a Supabase cron job (see 003_monthsary_cron.sql).
// On the monthsary day (Malaysia time) it sends both phones a "Happy N months" notification.
// Secrets needed: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (same as notify) and CRON_SECRET.
// Deploy with "Verify JWT" OFF: the cron job proves itself with the x-cron-secret header instead.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:sparks@example.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "forbidden" }, 403);
  const force = new URL(req.url).searchParams.get("force") === "1";   // for testing: send even if it isn't the day

  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: cfgRow } = await admin.from("kv").select("data").eq("path", "shared/config").maybeSingle();
  const cfg = (cfgRow?.data ?? {}) as { sj?: string; pg?: string; since?: string };
  const since = cfg.since ?? "2026-08-14";
  const names: Record<string, string> = { sj: cfg.sj || "Baby", pg: cfg.pg || "Sayang" };

  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kuala_Lumpur" }).format(new Date());
  const [ty, tm, td] = today.split("-").map(Number), [sy, sm, sd] = since.split("-").map(Number);
  const months = (ty - sy) * 12 + (tm - sm) - (td < sd ? 1 : 0);
  const isDay = td === sd && months > 0;
  if (!isDay && !force) return json({ sent: 0, reason: "not the monthsary", today });

  const n = Math.max(1, months);
  const label = n % 12 === 0 ? `${n / 12} year${n === 12 ? "" : "s"}` : `${n} months`;
  let sent = 0;
  for (const side of ["sj", "pg"]) {
    const other = side === "sj" ? "pg" : "sj";
    const message = JSON.stringify({
      title: `Happy ${label}, ${names[side]}! 💗`,
      body: `${names[other]} left you a surprise in Sparks 🎁 Open it now`,
      tag: "monthsary",
    });
    const { data: subs } = await admin.from("push_subscriptions").select("endpoint, subscription").eq("side", side);
    for (const s of subs ?? []) {
      try { await webpush.sendNotification(s.subscription, message, { TTL: 60 * 60 * 20, urgency: "high" }); sent++; }
      catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await admin.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      }
    }
  }
  return json({ sent, today, months: n });
});
