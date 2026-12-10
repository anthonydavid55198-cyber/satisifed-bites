import { getStore } from "@netlify/blobs";
import crypto from "node:crypto";

export const config = { path: "/api/*" };

const J = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const secret = () => process.env.TOKEN_SECRET || process.env.ADMIN_PASSWORD || "";
const sign = (p) => crypto.createHmac("sha256", secret()).update(p).digest("base64url");
const mint = () => { const p = Buffer.from(JSON.stringify({ exp: Date.now() + 2 * 3600e3 })).toString("base64url"); return p + "." + sign(p); };
const same = (a, b) => crypto.timingSafeEqual(crypto.createHash("sha256").update(String(a)).digest(), crypto.createHash("sha256").update(String(b)).digest());
function authed(req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, ""); const [p, s] = t.split(".");
  if (!p || !s || !secret()) return false;
  const e = sign(p); if (s.length !== e.length || !crypto.timingSafeEqual(Buffer.from(s), Buffer.from(e))) return false;
  try { return JSON.parse(Buffer.from(p, "base64url").toString()).exp > Date.now(); } catch { return false; }
}
const str = (v, n) => String(v ?? "").replace(/[\u0000-\u001f<>]/g, " ").trim().slice(0, n);
const num = (v, max = 100000) => Math.max(0, Math.min(max, Math.round(+v || 0)));
const imgOk = (v) => (/^\/api\/img\/[a-f0-9-]{36}$/.test(String(v || "")) ? v : "");
const https = (v) => (/^https:\/\/[^\s"'<>]{1,200}$/.test(String(v || "")) ? v : "");

function clean(d) {
  const c = (Array.isArray(d.c) ? d.c : []).slice(0, 12).map((x) => str(x, 40)).filter(Boolean);
  const s = d.s || {};
  const S = {
    name: str(s.name, 60) || "Satisfied Bites", head: str(s.head, 60), phone: str(s.phone, 20),
    wa: String(s.wa || "").replace(/\D/g, "").slice(0, 15), addr: str(s.addr, 160), area: str(s.area, 80),
    hours: str(s.hours, 60), zomato: https(s.zomato), swiggy: https(s.swiggy), disc: num(s.disc, 90),
    xmas: s.xmas === 0 ? 0 : 1, take: s.take === 0 ? 0 : 1, figalt: str(s.figalt, 60),
    fig: s.fig === "none" ? "none" : imgOk(s.fig),
    lat: Math.max(-90, Math.min(90, +s.lat || 19.354243)), lng: Math.max(-180, Math.min(180, +s.lng || 72.817626)),
  };
  const i = (Array.isArray(d.i) ? d.i : []).slice(0, 150).map((x) => {
    const o = {
      n: str(x.n, 80), c: Math.max(0, Math.min(Math.max(c.length - 1, 0), x.c | 0)), d: x.d === "v" ? "v" : "n",
      p: num(x.p), u: str(x.u, 30), i: imgOk(x.i), a: x.a === 0 ? 0 : 1,
      f: ["top", "center", "bottom"].includes(x.f) ? x.f : "center",
    };
    if (Array.isArray(x.z) && x.z.length) o.z = x.z.slice(0, 4).map((z) => [str(z[0], 20), num(z[1])]).filter((z) => z[0]);
    return o;
  }).filter((x) => x.n);
  return { s: S, c, i };
}

export default async (req, ctx) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api\/?/, "");
  const st = getStore("satisfied-bites");
  if (req.method === "POST") {
    const o = req.headers.get("origin");
    if (o) { try { if (new URL(o).host !== url.host) return J({ error: "Blocked." }, 403); } catch { return J({ error: "Blocked." }, 403); } }
  }

  if (req.method === "GET" && path === "state") return J((await st.get("state", { type: "json" })) || { empty: true });

  if (req.method === "GET" && path.startsWith("img/")) {
    const id = path.slice(4);
    if (!/^[a-f0-9-]{36}$/.test(id)) return new Response("Not found", { status: 404 });
    const r = await st.getWithMetadata("img-" + id, { type: "arrayBuffer" });
    if (!r) return new Response("Not found", { status: 404 });
    return new Response(r.data, { headers: { "content-type": r.metadata?.type || "image/webp", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
  }

  if (req.method === "POST" && path === "login") {
    if (!process.env.ADMIN_PASSWORD) return J({ error: "The admin password is not set on the server yet." }, 503);
    const key = "rl-" + crypto.createHash("sha256").update(String(ctx?.ip || "x")).digest("hex").slice(0, 24);
    const rl = (await st.get(key, { type: "json" })) || { n: 0, t: Date.now() };
    if (Date.now() - rl.t > 15 * 60e3) { rl.n = 0; rl.t = Date.now(); }
    if (rl.n >= 8) return J({ error: "Too many attempts. Try again in 15 minutes." }, 429);
    let pw = ""; try { pw = String((await req.json()).password || ""); } catch {}
    if (pw && same(pw, process.env.ADMIN_PASSWORD)) { await st.delete(key); return J({ token: mint() }); }
    rl.n++; await st.setJSON(key, rl); await new Promise((r) => setTimeout(r, 700));
    return J({ error: "Wrong password." }, 401);
  }

  if (req.method === "POST" && path === "state") {
    if (!authed(req)) return J({ error: "Sign in again." }, 401);
    const raw = await req.text(); if (raw.length > 300000) return J({ error: "Too large." }, 413);
    let d; try { d = JSON.parse(raw); } catch { return J({ error: "Bad data." }, 400); }
    const v = clean(d); await st.setJSON("state", v); return J({ ok: true });
  }

  if (req.method === "POST" && path === "upload") {
    if (!authed(req)) return J({ error: "Sign in again." }, 401);
    const buf = await req.arrayBuffer(); if (buf.byteLength > 3 * 1024 * 1024 || buf.byteLength < 12) return J({ error: "Image too large." }, 413);
    const b = new Uint8Array(buf); let type = "";
    if (b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45) type = "image/webp";
    else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e) type = "image/png";
    else if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) type = "image/jpeg";
    if (!type) return J({ error: "Only JPG, PNG or WebP images." }, 415);
    const id = crypto.randomUUID(); await st.set("img-" + id, buf, { metadata: { type } });
    return J({ url: "/api/img/" + id });
  }
  return J({ error: "Not found." }, 404);
};
