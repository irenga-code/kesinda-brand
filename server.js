// Kesinda Brand: serves the website and the /admin editor.
const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));   // must be on a disk that is kept
const UPLOADS = path.join(DATA, "uploads");
const BACKUPS = path.join(DATA, "backups");
const CONTENT = path.join(DATA, "content.json");
const AUTH = path.join(DATA, "auth.json");
for (const d of [DATA, UPLOADS, BACKUPS]) fs.mkdirSync(d, { recursive: true });
if (!fs.existsSync(CONTENT)) fs.copyFileSync(path.join(ROOT, "content.seed.json"), CONTENT);

const readJSON = f => JSON.parse(fs.readFileSync(f, "utf8"));
const writeJSON = (f, v) => { fs.writeFileSync(f + ".tmp", JSON.stringify(v, null, 2), { mode: 0o600 }); fs.renameSync(f + ".tmp", f); };
const revision = () => crypto.createHash("sha256").update(fs.readFileSync(CONTENT)).digest("hex").slice(0, 16);

/* ---------- password and sessions ---------- */
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 64);
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
function checkPassword(pw) {
  if (fs.existsSync(AUTH)) { const a = readJSON(AUTH); return same(hash(pw, a.salt), Buffer.from(a.hash, "hex")); }
  const first = process.env.ADMIN_PASSWORD || "";
  return first.length >= 10 && same(hash(pw, "first"), hash(first, "first"));
}
const setPassword = pw => { const salt = crypto.randomBytes(16).toString("hex"); writeJSON(AUTH, { salt, hash: hash(pw, salt).toString("hex") }); };

const sessions = new Map();                       // token -> expiry time
const HOURS8 = 8 * 3600 * 1000;
const tokenOf = req => (/(?:^|;\s*)kb=([a-f0-9]{64})/.exec(req.headers.cookie || "") || [])[1];
const signedIn = req => { const t = tokenOf(req); return !!t && sessions.get(t) > Date.now(); };
const cookie = (req, value, age) => `kb=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${req.secure ? "; Secure" : ""}`;
const attempts = new Map();                       // ip -> {n, until}

/* ---------- checking what is saved ---------- */
class Bad extends Error {}
const text = (v, max, what) => { if (typeof v !== "string" || v.length > max) throw new Bad(`${what} is too long or missing.`); return v.trim(); };
const photo = (v, what, optional) => {
  if (optional && !v) return "";
  if (typeof v !== "string" || !/^(images|uploads)\/[\w-]+\.(jpg|png)$/.test(v)) throw new Bad(`${what} needs a photo.`);
  return v;
};
const position = v => (typeof v === "string" && /^\d{1,3}% \d{1,3}%$/.test(v) ? v : "");
const list = (v, max, what) => { if (!Array.isArray(v) || v.length > max) throw new Bad(`${what}: too many items.`); return v; };
const number = (v, what) => { const n = String(v || "").replace(/[\s+()-]/g, ""); if (!/^[1-9]\d{8,14}$/.test(n)) throw new Bad(`${what} must start with the country code, for example 256788734672.`); return n; };
const TEXTS = { headline: 80, subheading: 120, intro: 400, motto: 80, stockNote: 200, ceoName: 60, ceoTitle: 160, location: 120, directions: 200, announcement: 160 };

function clean(body) {
  const old = readJSON(CONTENT);
  const texts = {};
  for (const [k, max] of Object.entries(TEXTS)) texts[k] = text(body.texts?.[k] ?? "", max, k);
  const categories = old.categories.map(c => {
    const n = list(body.categories, 20, "Categories").find(x => x.id === c.id) || c;
    return { id: c.id, group: c.group, name: text(n.name, 40, "Category name") || c.name, photo: photo(n.photo, c.name, true) };
  });
  const ids = new Set(categories.map(c => c.id));
  const products = list(body.products, 500, "Products").map((p, i) => {
    if (!ids.has(p.cat)) throw new Bad(`Product ${i + 1} needs a category.`);
    const name = text(p.name, 80, "Product name");
    if (!name) throw new Bad(`Product ${i + 1} needs a name.`);
    return { id: /^p[\w-]{1,20}$/.test(p.id) ? p.id : "p" + crypto.randomBytes(6).toString("hex"), cat: p.cat, name,
      price: text(p.price ?? "", 40, "Price"), photo: photo(p.photo, name), pos: position(p.pos), hidden: !!p.hidden };
  });
  const rows = (v, what, min) => {
    const out = list(v, 80, what).map(r => { const row = [photo(r?.[0], what), text(r?.[1] ?? "", 120, "Photo description")]; if (position(r?.[2])) row.push(r[2]); return row; });
    if (out.length < min) throw new Bad(`${what}: keep at least ${min} photo.`);
    return out;
  };
  return { whatsapp: number(body.whatsapp, "WhatsApp number"), phone: number(body.phone, "Phone number"), secondsPerChange: old.secondsPerChange,
    texts, categories, products, looks: rows(body.looks, "Top photos", 1), ceoPhotos: rows(body.ceoPhotos, "CEO photos", 1), details: rows(body.details, "Moving photos", 0) };
}

/* ---------- web server ---------- */
const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);                        // behind the host's HTTPS proxy
app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "strict-origin-when-cross-origin",
    "Content-Security-Policy": "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'" });
  next();
});

// The public site reads its words, prices and photos from here
app.get("/js/config.js", (req, res) => {
  res.type("application/javascript").set("Cache-Control", "no-store");
  res.send("const KESINDA = " + JSON.stringify({ ...readJSON(CONTENT), live: true }).replace(/</g, "\\u003c") + ";");
});
app.use("/uploads", express.static(UPLOADS, { maxAge: "30d" }));
app.use(express.static(path.join(ROOT, "public")));

app.use("/admin", (req, res, next) => { res.set({ "Cache-Control": "no-store", "X-Robots-Tag": "noindex" }); next(); }, express.static(path.join(ROOT, "admin")));

const api = express.Router();
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  // A header other websites cannot add: stops forged requests
  if (req.method !== "GET" && req.get("X-Kesinda") !== "admin") return res.status(403).json({ error: "Not allowed." });
  next();
});
api.post("/login", express.json({ limit: "2kb" }), (req, res) => {
  const a = attempts.get(req.ip) || { n: 0, until: 0 };
  if (a.until < Date.now()) { a.n = 0; a.until = Date.now() + 15 * 60 * 1000; }
  if (a.n >= 8) return res.status(429).json({ error: "Too many tries. Wait 15 minutes." });
  if (!checkPassword(String(req.body?.password || ""))) { a.n++; attempts.set(req.ip, a); return res.status(401).json({ error: "Wrong password." }); }
  attempts.delete(req.ip);
  const t = crypto.randomBytes(32).toString("hex");
  sessions.set(t, Date.now() + HOURS8);
  res.set("Set-Cookie", cookie(req, t, HOURS8 / 1000)).json({ ok: true });
});
api.use((req, res, next) => signedIn(req) ? next() : res.status(401).json({ error: "Please sign in." }));
api.post("/logout", (req, res) => { sessions.delete(tokenOf(req)); res.set("Set-Cookie", cookie(req, "", 0)).json({ ok: true }); });
api.get("/content", (req, res) => res.json({ content: readJSON(CONTENT), revision: revision(), canUndo: fs.readdirSync(BACKUPS).length > 0 }));
api.put("/content", express.json({ limit: "1mb" }), (req, res) => {
  if (req.body?.revision !== revision()) return res.status(409).json({ error: "The website was changed somewhere else. Reload this page, then make your change again." });
  const next = clean(req.body.content || {});
  fs.copyFileSync(CONTENT, path.join(BACKUPS, Date.now() + ".json"));
  fs.readdirSync(BACKUPS).sort().slice(0, -30).forEach(f => fs.unlinkSync(path.join(BACKUPS, f)));
  writeJSON(CONTENT, next);
  res.json({ content: next, revision: revision(), canUndo: true });
});
api.post("/undo", (req, res) => {
  const last = fs.readdirSync(BACKUPS).sort().pop();
  if (!last) return res.status(400).json({ error: "There is nothing to undo." });
  fs.renameSync(path.join(BACKUPS, last), CONTENT);
  res.json({ content: readJSON(CONTENT), revision: revision(), canUndo: fs.readdirSync(BACKUPS).length > 0 });
});
api.post("/photo", express.raw({ type: "image/jpeg", limit: "6mb" }), (req, res) => {
  const b = req.body;
  if (!Buffer.isBuffer(b) || b.length < 100 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return res.status(400).json({ error: "That file is not a photo." });
  const name = crypto.randomBytes(10).toString("hex") + ".jpg";
  fs.writeFileSync(path.join(UPLOADS, name), b);
  res.json({ path: "uploads/" + name });
});
api.post("/password", express.json({ limit: "2kb" }), (req, res) => {
  const { current = "", next = "" } = req.body || {};
  if (!checkPassword(String(current))) return res.status(400).json({ error: "The current password is wrong." });
  if (String(next).length < 10) return res.status(400).json({ error: "Use at least 10 characters." });
  setPassword(String(next));
  const mine = tokenOf(req);
  for (const t of sessions.keys()) if (t !== mine) sessions.delete(t);
  res.json({ ok: true });
});
app.use("/api", api);

app.use((err, req, res, next) => {
  if (err instanceof Bad) return res.status(400).json({ error: err.message });
  if (err.type === "entity.too.large") return res.status(413).json({ error: "That file is too big." });
  console.error(err);
  res.status(err.status || 500).json({ error: "Something went wrong. Try again." });
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`Kesinda Brand running on http://localhost:${port}  (admin: /admin)`);
  if (!fs.existsSync(AUTH) && (process.env.ADMIN_PASSWORD || "").length < 10) console.log("Set ADMIN_PASSWORD (10 characters or more) to be able to sign in.");
});
