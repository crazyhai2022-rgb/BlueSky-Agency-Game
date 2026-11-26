// Staff-only actions that need server credentials. Every action checks the caller's permission in the database.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const noStore = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(URL_, SERVICE, noStore);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };

class Fail extends Error { constructor(msg: string, public status = 400) { super(msg); } }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function assertPublicUrl(u: URL) {
  const h = u.hostname.toLowerCase();
  const bad = (ip: string) => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::|fc|fd|fe80)/i.test(ip);
  if (u.protocol !== "https:" || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.includes(":") || /^[0-9.]+$/.test(h)) throw new Fail("This URL is not allowed.");
  const ips = await Deno.resolveDns(h, "A").catch(() => [] as string[]);
  if (ips.some(bad)) throw new Fail("This URL is not allowed.");
}
function tempPassword() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const r = crypto.getRandomValues(new Uint32Array(12));
  return "Bs7" + Array.from(r, (n) => abc[n % abc.length]).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    if (req.method !== "POST") throw new Fail("Method not allowed", 405);
    const token = req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
    const who = await db.auth.getUser(token);
    if (who.error || !who.data.user) throw new Fail("Please log in again.", 401);
    const actor = who.data.user.id;
    // Calls made with this client run under the caller's own permissions (RLS).
    const asUser = createClient(URL_, ANON, { ...noStore, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data: allowed } = await db.rpc("svc_rate_limit", { p_key: "admin:" + actor, p_max: 60, p_window: 60 });
    if (!allowed) throw new Fail("Too many requests. Please wait a moment.", 429);
    const b = await req.json();
    const log = (action: string, target: string, details: Record<string, unknown> = {}) => db.from("admin_logs").insert({ actor, action, target, details });
    const apiConfig = async (id: string) => {
      const { data } = await asUser.from("api_configs").select("*").eq("id", id).maybeSingle();
      if (!data) throw new Fail("Not allowed.", 403);
      return data;
    };

    switch (b.action) {
      case "reset_password": {
        const can = await asUser.rpc("admin_can_manage", { p_target: b.user_id });
        if (can.error) throw new Fail(can.error.message, 403);
        if (b.user_id === actor) throw new Fail("Use Profile > Change password for your own account.");
        const { data: p } = await db.from("profiles").select("id").eq("id", b.user_id).maybeSingle();
        if (!p) throw new Fail("User not found.", 404);
        const password = tempPassword();
        const u = await db.auth.admin.updateUserById(p.id, { password });
        if (u.error) throw new Error(u.error.message);
        await db.from("profiles").update({ must_change_password: true }).eq("id", p.id);
        await log("user.password_reset", p.id);
        return json({ temporary_password: password });
      }
      case "set_status": {
        if (b.status !== "active" && b.status !== "suspended") throw new Fail("Invalid status.");
        const r = await asUser.rpc("admin_set_user_status", { p_user: b.user_id, p_status: b.status });
        if (r.error) throw new Fail(r.error.message, 403);
        const u = await db.auth.admin.updateUserById(b.user_id, { ban_duration: b.status === "suspended" ? "876000h" : "none" });
        if (u.error) throw new Error(u.error.message);
        return json({ ok: true });
      }
      case "api_save_secret": {
        const c = await apiConfig(String(b.config_id));
        const secret = typeof b.secret === "string" ? b.secret.trim() : "";
        if (secret.length < 4 || secret.length > 2000) throw new Fail("Enter a valid key.");
        const r = await db.rpc("svc_set_api_secret", { p_config: c.id, p_secret: secret });
        if (r.error) throw new Error(r.error.message);
        await log("api.key_saved", c.id, { name: c.name });
        return json({ ok: true });
      }
      case "api_test": {
        const c = await apiConfig(String(b.config_id));
        const url = new URL(c.base_url.replace(/\{\{\w+\}\}/g, "test"));
        await assertPublicUrl(url);
        // SMS endpoints are only checked for reachability, so a test never sends a message.
        const sms = c.purpose === "sms";
        const headers: Record<string, string> = {};
        if (!sms) {
          const { data: secret } = await db.rpc("svc_get_api_secret", { p_config: c.id });
          if (secret) headers[c.auth_header] = c.auth_prefix + secret;
        }
        const started = Date.now();
        let status: number | null = null, error: string | null = null;
        try {
          const r = await fetch(sms ? url.origin : url, { method: "GET", headers, redirect: "manual", signal: AbortSignal.timeout(8000) });
          status = r.status;
          await r.body?.cancel();
          if (!sms && !r.ok) error = "HTTP " + r.status;
        } catch (_) {
          error = "Connection failed or timed out";
        }
        const ms = Date.now() - started;
        const summary = error ? error : sms ? `Server reachable (HTTP ${status}); SMS sending not tested` : `OK (HTTP ${status})`;
        await db.from("api_logs").insert({ config_id: c.id, action: "test", status, ok: !error, duration_ms: ms, error });
        await db.from("api_configs").update({ last_status: summary, last_checked_at: new Date().toISOString() }).eq("id", c.id);
        return json({ ok: !error, message: summary, duration_ms: ms });
      }
      default:
        throw new Fail("Unknown action");
    }
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    await db.from("error_logs").insert({ source: "admin-api", message: String((e as Error).message).slice(0, 500) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
