// Public authentication endpoint: signup, login, OTP and password flows.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const noStore = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(URL_, SERVICE, noStore);
const anon = () => createClient(URL_, ANON, noStore);
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info" };

class Fail extends Error { constructor(msg: string, public status = 400) { super(msg); } }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function limit(key: string, max: number, windowSec: number) {
  const { data, error } = await db.rpc("svc_rate_limit", { p_key: key, p_max: max, p_window: windowSec });
  if (error) throw new Error(error.message);
  if (!data) throw new Fail("Too many attempts. Please wait a few minutes and try again.", 429);
}
const setting = async (key: string) => (await db.from("site_settings").select("value").eq("key", key).maybeSingle()).data?.value ?? {};
const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");

function checkUserId(v: string) {
  if (!/^[a-z0-9_]{4,20}$/.test(v) || !/[a-z]/.test(v)) throw new Fail("User ID must be 4-20 characters (letters, numbers, _) with at least one letter.");
}
function checkPhone(cc: string, mobile: string) {
  if (!/^\+[0-9]{1,4}$/.test(cc)) throw new Fail("Select a valid country code.");
  if (!/^[0-9]{6,15}$/.test(mobile) || (cc === "+91" && !/^[6-9][0-9]{9}$/.test(mobile))) throw new Fail("Enter a valid mobile number.");
}
function checkPassword(p: string, userId = "") {
  if (p.length < 8 || p.length > 72 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) throw new Fail("Password needs 8 or more characters with letters and numbers.");
  if (userId && p.toLowerCase().includes(userId)) throw new Fail("Password must not contain your User ID.");
}
async function hash(text: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text + SERVICE));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Only public https hosts may be called with stored credentials.
async function assertPublicUrl(u: URL) {
  const h = u.hostname.toLowerCase();
  const bad = (ip: string) => /^(0\.|10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::|fc|fd|fe80)/i.test(ip);
  if (u.protocol !== "https:" || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || h.includes(":") || /^[0-9.]+$/.test(h)) throw new Error("URL not allowed");
  const ips = await Deno.resolveDns(h, "A").catch(() => [] as string[]);
  if (ips.some(bad)) throw new Error("URL not allowed");
}

async function sendOtp(apiId: string, cc: string, mobile: string, otp: string) {
  const { data: c } = await db.from("api_configs").select("*").eq("id", apiId).eq("enabled", true).eq("purpose", "sms").maybeSingle();
  if (!c) throw new Fail("OTP service is not configured. Please contact support.", 503);
  const { data: secret } = await db.rpc("svc_get_api_secret", { p_config: c.id });
  const fill = (t: string, enc: (s: string) => string) => t.replaceAll("{{mobile}}", enc(cc + mobile)).replaceAll("{{number}}", enc(mobile)).replaceAll("{{otp}}", enc(otp));
  const started = Date.now();
  let status: number | null = null, error: string | null = null;
  try {
    const url = new URL(fill(c.base_url, encodeURIComponent));
    await assertPublicUrl(url);
    const headers: Record<string, string> = {};
    if (secret) headers[c.auth_header] = c.auth_prefix + secret;
    let body: string | undefined;
    if (c.method === "POST" && c.body_template) {
      const isJson = c.body_template.trim().startsWith("{");
      headers["Content-Type"] = isJson ? "application/json" : "application/x-www-form-urlencoded";
      body = fill(c.body_template, isJson ? (s) => JSON.stringify(s).slice(1, -1) : encodeURIComponent);
    }
    const r = await fetch(url, { method: c.method, headers, body, redirect: "manual", signal: AbortSignal.timeout(8000) });
    status = r.status;
    await r.body?.cancel();
    if (!r.ok) error = "Provider returned HTTP " + r.status;
  } catch (_) {
    error = "Request to provider failed";
  }
  await db.from("api_logs").insert({ config_id: c.id, action: "send_otp", status, ok: !error, duration_ms: Date.now() - started, error });
  if (error) throw new Fail("Could not send the OTP. Please try again later.", 502);
}

async function findAccount(identifier: string) {
  const id = identifier.trim().toLowerCase().replace(/[\s-]/g, "");
  const { data, error } = await db.rpc("svc_find_login", { p_identifier: id });
  if (error) throw new Error(error.message);
  return (data?.[0] ?? null) as { id: string; status: string; user_id: string } | null;
}
async function emailOf(id: string) {
  const { data, error } = await db.auth.admin.getUserById(id);
  if (error || !data.user?.email) throw new Error("account lookup failed");
  return data.user.email;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    if (req.method !== "POST") throw new Fail("Method not allowed", 405);
    const raw = await req.text();
    if (raw.length > 4000) throw new Fail("Request too large", 413);
    const b = JSON.parse(raw || "{}");
    const ip = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "unknown";
    const ua = str(req.headers.get("user-agent"), 200);

    switch (b.action) {
      case "check_user_id": {
        await limit("check:" + ip, 60, 600);
        const uid = str(b.user_id, 30).toLowerCase();
        checkUserId(uid);
        const { count } = await db.from("profiles").select("id", { count: "exact", head: true }).eq("user_id", uid);
        return json({ available: !count });
      }
      case "request_otp": {
        const auth = await setting("auth");
        if (!auth.otp_enabled) throw new Fail("OTP is not enabled.");
        const cc = str(b.country_code, 6), mobile = str(b.mobile, 20), purpose = b.purpose === "reset" ? "reset" : "signup";
        checkPhone(cc, mobile);
        await limit("otp-ip:" + ip, 10, 3600);
        await limit("otp-m:" + cc + mobile, 3, 600);
        const { count } = await db.from("profiles").select("id", { count: "exact", head: true }).eq("country_code", cc).eq("mobile", mobile);
        if (purpose === "signup" && count) throw new Fail("This mobile number is already registered.");
        if (purpose === "signup" || count) {
          const otp = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
          const ttl = Math.min(900, Math.max(60, Number(auth.otp_ttl_seconds) || 300));
          await db.rpc("svc_otp_create", { p_mobile: cc + mobile, p_purpose: purpose, p_hash: await hash(`${cc}${mobile}:${otp}`), p_ttl: ttl });
          await sendOtp(String(auth.otp_api_id), cc, mobile, otp);
        }
        return json({ message: "If the number is eligible, an OTP has been sent." });
      }
      case "signup": {
        await limit("signup:" + ip, 10, 3600);
        const auth = await setting("auth");
        if (auth.signup_enabled === false) throw new Fail("New registrations are closed right now.", 403);
        const userId = str(b.user_id, 30).trim().toLowerCase(), cc = str(b.country_code, 6), mobile = str(b.mobile, 20), password = str(b.password, 100);
        checkUserId(userId); checkPhone(cc, mobile); checkPassword(password, userId);
        if (password !== b.confirm_password) throw new Fail("Passwords do not match.");
        if (b.accept_terms !== true) throw new Fail("Please accept the Terms and Privacy Policy.");
        const a = await db.from("profiles").select("id").eq("user_id", userId).maybeSingle();
        if (a.data) throw new Fail("That User ID is already taken.", 409);
        const m = await db.from("profiles").select("id").eq("country_code", cc).eq("mobile", mobile).maybeSingle();
        if (m.data) throw new Fail("This mobile number is already registered.", 409);
        if (auth.otp_enabled) {
          const { data: ok } = await db.rpc("svc_otp_verify", { p_mobile: cc + mobile, p_purpose: "signup", p_hash: await hash(`${cc}${mobile}:${str(b.otp, 6)}`) });
          if (!ok) throw new Fail("The OTP is wrong or has expired.");
        }
        const email = `${crypto.randomUUID()}@users.bluesky-agency.invalid`;
        const created = await db.auth.admin.createUser({ email, password, email_confirm: true });
        if (created.error || !created.data.user) throw new Error(created.error?.message ?? "create failed");
        const uid = created.data.user.id;
        const p = await db.rpc("svc_create_profile", { p_id: uid, p_user_id: userId, p_cc: cc, p_mobile: mobile, p_verified: !!auth.otp_enabled });
        if (p.error) {
          await db.auth.admin.deleteUser(uid);
          if (p.error.code === "23505") throw new Fail("That User ID or mobile number is already registered.", 409);
          throw new Error(p.error.message);
        }
        const s = await anon().auth.signInWithPassword({ email, password });
        if (s.error) throw new Error(s.error.message);
        await db.from("login_logs").insert({ user_id: uid, identifier: userId, success: true, reason: "signup", ip, user_agent: ua });
        return json({ session: s.data.session });
      }
      case "login": {
        const identifier = str(b.identifier, 40).trim(), password = str(b.password, 100);
        if (!identifier || !password) throw new Fail("Enter your User ID or mobile number and password.");
        await limit("login-ip:" + ip, 30, 600);
        await limit(`login:${identifier.toLowerCase()}:${ip}`, 8, 600);
        await limit("login-id:" + identifier.toLowerCase(), 40, 3600);
        const acc = await findAccount(identifier);
        const bad = async (reason: string) => {
          await db.from("login_logs").insert({ user_id: acc?.id ?? null, identifier, success: false, reason, ip, user_agent: ua });
        };
        if (!acc) { await bad("unknown account"); throw new Fail("Wrong User ID / mobile number or password.", 401); }
        const s = await anon().auth.signInWithPassword({ email: await emailOf(acc.id), password });
        if (s.error) {
          await bad(acc.status === "suspended" ? "suspended" : "wrong password");
          throw new Fail(acc.status === "suspended" ? "This account is suspended. Please contact support." : "Wrong User ID / mobile number or password.", 401);
        }
        if (acc.status !== "active") { await bad("suspended"); throw new Fail("This account is suspended. Please contact support.", 403); }
        await db.from("login_logs").insert({ user_id: acc.id, identifier, success: true, ip, user_agent: ua });
        await db.from("activity_logs").insert({ user_id: acc.id, action: "login" });
        return json({ session: s.data.session });
      }
      case "reset_request": {
        await limit("reset:" + ip, 5, 3600);
        const identifier = str(b.identifier, 40).trim(), contact = str(b.contact, 100).trim();
        if (identifier.length < 4) throw new Fail("Enter your User ID or mobile number.");
        const acc = await findAccount(identifier);
        if (acc) {
          const open = await db.from("support_tickets").select("id").eq("user_id", acc.id).eq("kind", "password_reset").neq("status", "closed").limit(1);
          if (!open.data?.length) await db.from("support_tickets").insert({ user_id: acc.id, kind: "password_reset", contact, subject: "Password reset", message: `Password reset requested for ${acc.user_id}. Verify the person's identity before resetting.` });
        }
        return json({ message: "If the account exists, our support team has received your request and will verify you before resetting the password." });
      }
      case "reset_with_otp": {
        await limit("reset-otp:" + ip, 10, 3600);
        const auth = await setting("auth");
        if (!auth.otp_enabled) throw new Fail("OTP is not enabled.");
        const cc = str(b.country_code, 6), mobile = str(b.mobile, 20), password = str(b.password, 100);
        checkPhone(cc, mobile); checkPassword(password);
        const { data: ok } = await db.rpc("svc_otp_verify", { p_mobile: cc + mobile, p_purpose: "reset", p_hash: await hash(`${cc}${mobile}:${str(b.otp, 6)}`) });
        const { data: p } = await db.from("profiles").select("id,user_id").eq("country_code", cc).eq("mobile", mobile).maybeSingle();
        if (!ok || !p) throw new Fail("The OTP is wrong or has expired.");
        checkPassword(password, p.user_id);
        const u = await db.auth.admin.updateUserById(p.id, { password });
        if (u.error) throw new Error(u.error.message);
        await db.from("profiles").update({ must_change_password: false }).eq("id", p.id);
        await db.from("activity_logs").insert({ user_id: p.id, action: "password.reset" });
        return json({ message: "Password changed. You can log in now." });
      }
      case "change_password": {
        const token = req.headers.get("authorization")?.replace(/^Bearer /i, "") ?? "";
        const who = await db.auth.getUser(token);
        if (who.error || !who.data.user) throw new Fail("Please log in again.", 401);
        const id = who.data.user.id;
        await limit("chpw:" + id, 6, 600);
        const { data: p } = await db.from("profiles").select("user_id,status").eq("id", id).maybeSingle();
        if (!p || p.status !== "active") throw new Fail("Account is not active.", 403);
        const password = str(b.new_password, 100);
        checkPassword(password, p.user_id);
        if (password === b.current_password) throw new Fail("Choose a different password.");
        const check = await anon().auth.signInWithPassword({ email: who.data.user.email!, password: str(b.current_password, 100) });
        if (check.error) throw new Fail("Current password is wrong.", 401);
        const u = await db.auth.admin.updateUserById(id, { password });
        if (u.error) throw new Error(u.error.message);
        await db.from("profiles").update({ must_change_password: false }).eq("id", id);
        await db.from("activity_logs").insert({ user_id: id, action: "password.changed" });
        const s = await anon().auth.signInWithPassword({ email: who.data.user.email!, password });
        return json({ message: "Password changed.", session: s.data.session });
      }
      default:
        throw new Fail("Unknown action");
    }
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.message }, e.status);
    if (e instanceof SyntaxError) return json({ error: "Invalid request" }, 400);
    await db.from("error_logs").insert({ source: "auth-api", message: String((e as Error).message).slice(0, 500) });
    return json({ error: "Something went wrong. Please try again." }, 500);
  }
});
