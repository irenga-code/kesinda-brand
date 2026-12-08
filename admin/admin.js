(() => {
  const $ = s => document.querySelector(s);
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  let data, revision, dirty = false, canUndo = false, tab = "Products", filter = "";

  async function call(url, method = "GET", body, type = "application/json") {
    const res = await fetch("/api" + url, { method, headers: { "X-Kesinda": "admin", ...(body && { "Content-Type": type }) },
      body: body && type === "application/json" ? JSON.stringify(body) : body });
    const out = await res.json().catch(() => ({}));
    if (res.status === 401 && url !== "/login") signedOut();
    if (!res.ok) throw new Error(out.error || "Something went wrong.");
    return out;
  }
  const say = (m, bad) => { $("#status").textContent = m; $("#status").className = bad ? "error" : ""; };
  const changed = () => { dirty = true; say("You have changes that are not saved."); buttons(); };
  const buttons = () => { $("#save").disabled = !dirty; $("#undo").disabled = !canUndo || dirty; };
  const signedOut = () => { $("#app").hidden = true; $("#login").hidden = false; };
  function receive(r) { data = r.content; revision = r.revision; canUndo = r.canUndo; dirty = false; draw(); buttons(); }
  async function open() {
    try { receive(await call("/content")); $("#login").hidden = true; $("#app").hidden = false; say(""); }
    catch { signedOut(); }
  }

  // Make phone photos small enough for a fast website
  async function upload(file) {
    let bmp;
    try { bmp = await createImageBitmap(file); } catch { throw new Error("This photo type does not open here. Use a JPG or PNG photo."); }
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = el("canvas", { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(done => c.toBlob(done, "image/jpeg", .85));
    return (await call("/photo", "POST", blob, "image/jpeg")).path;
  }
  function fileButton(label, onPath, many) {
    const input = el("input", { type: "file", accept: "image/*", multiple: !!many, ariaLabel: label });
    input.onchange = async () => {
      try { for (const f of input.files) { say("Uploading photo…"); onPath(await upload(f)); } changed(); draw(); }
      catch (e) { say(e.message, true); }
    };
    return el("label", { className: "file" }, label, input);
  }

  function field(label, obj, key, props = {}) {
    const { area, ...rest } = props;
    const input = el(area ? "textarea" : "input", { value: obj[key] ?? "", ...(area && { rows: 3 }), ...rest });
    input.oninput = () => { obj[key] = input.value; changed(); };
    return el("label", {}, label, input);
  }
  function choose(label, obj, key, options) {
    const s = el("select", {}, ...options.map(([v, t]) => el("option", { value: v, textContent: t })));
    s.value = obj[key] || "";
    if (s.selectedIndex < 0) { s.append(el("option", { value: obj[key], textContent: "As set now" })); s.value = obj[key]; }
    s.onchange = () => { obj[key] = s.value; changed(); };
    return el("label", {}, label, s);
  }
  const PARTS = [["", "Middle"], ["50% 0%", "Top"], ["50% 100%", "Bottom"], ["0% 50%", "Left"], ["100% 50%", "Right"]];
  const thumb = p => el("img", { className: "thumb", alt: "", src: p ? "/" + p : "data:," });
  const button = (text, onclick, extra = {}) => el("button", { type: "button", textContent: text, onclick, ...extra });
  const move = (arr, i, step) => { const j = i + step; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; changed(); draw(); };
  const remove = (arr, i, what) => button("Delete", () => { if (confirm(`Delete this ${what}?`)) { arr.splice(i, 1); changed(); draw(); } });

  const views = {
    Products() {
      const cats = data.categories.map(c => [c.id, c.name]);
      const pick = el("select", { ariaLabel: "Show category" }, el("option", { value: "", textContent: "All categories" }), ...cats.map(([v, t]) => el("option", { value: v, textContent: t })));
      pick.value = filter; pick.onchange = () => { filter = pick.value; draw(); };
      const add = fileButton("Add new product (choose photo)", p => data.products.unshift({ id: "p" + Date.now().toString(36), cat: filter || cats[0][0], name: "New product", price: "", photo: p, pos: "", hidden: false }));
      const items = data.products.map((p, i) => [p, i]).filter(([p]) => !filter || p.cat === filter).map(([p, i]) => {
        const hide = el("input", { type: "checkbox", checked: p.hidden, onchange: e => { p.hidden = e.target.checked; changed(); } });
        return el("div", { className: "card item" }, thumb(p.photo), el("div", { className: "fields" },
          field("Name", p, "name", { maxLength: 80 }),
          el("div", { className: "two" }, field("Price (leave empty for “Price on WhatsApp”)", p, "price", { maxLength: 40, placeholder: "UGX 60,000" }), choose("Category", p, "cat", cats)),
          choose("Part of photo to show", p, "pos", PARTS),
          el("div", { className: "tools" }, fileButton("Change photo", path => p.photo = path), button("Move up", () => move(data.products, i, -1)), button("Move down", () => move(data.products, i, 1)),
            el("label", {}, hide, "Hide"), remove(data.products, i, "product"))));
      });
      return [el("div", { className: "card" }, el("h2", { textContent: "Products and prices" }), pick, add), ...items];
    },
    "Words and contacts"() {
      const t = data.texts;
      return [el("div", { className: "card" }, el("h2", { textContent: "Top of the website" }),
          field("Big words", t, "headline", { area: true, maxLength: 80 }), field("Second line", t, "subheading", { maxLength: 120 }),
          field("Short message", t, "intro", { area: true, maxLength: 400 }), field("Motto", t, "motto", { maxLength: 80 }),
          field("Notice bar, for offers (leave empty to hide)", t, "announcement", { maxLength: 160 }), field("Note above products", t, "stockNote", { maxLength: 200 })),
        el("div", { className: "card" }, el("h2", { textContent: "CEO" }), field("Name", t, "ceoName", { maxLength: 60 }), field("Title", t, "ceoTitle", { area: true, maxLength: 160 })),
        el("div", { className: "card" }, el("h2", { textContent: "Contacts" }),
          field("WhatsApp number (with 256)", data, "whatsapp", { inputMode: "tel" }), field("Phone number for calls (with 256)", data, "phone", { inputMode: "tel" }),
          field("Location", t, "location", { maxLength: 120 }), field("Directions or opening hours", t, "directions", { area: true, maxLength: 200 })),
        el("div", { className: "card" }, el("h2", { textContent: "Category names and pictures" }), ...data.categories.map(c =>
          el("div", { className: "item card" }, thumb(c.photo), el("div", { className: "fields" }, field("Name", c, "name", { maxLength: 40 }), el("div", { className: "tools" }, fileButton("Change photo", p => c.photo = p))))))];
    },
    "Top photos": () => photos("looks", "Photos at the top (one shows at a time)"),
    "CEO photos": () => photos("ceoPhotos", "Photos of the CEO"),
    "Moving photos": () => photos("details", "Photos that move near the bottom"),
    Password() {
      const v = { current: "", next: "" }, msg = el("p", { role: "status" });
      const input = (label, key) => el("label", {}, label, el("input", { type: "password", oninput: e => v[key] = e.target.value }));
      return [el("div", { className: "card" }, el("h2", { textContent: "Change password" }), input("Current password", "current"), input("New password (10 characters or more)", "next"),
        button("Change password", async () => { try { await call("/password", "POST", v); msg.textContent = "Password changed."; msg.className = ""; } catch (e) { msg.textContent = e.message; msg.className = "error"; } }), msg)];
    }
  };
  function photos(key, title) {
    const arr = data[key];
    return [el("div", { className: "card" }, el("h2", { textContent: title }), fileButton("Add photos", p => arr.push([p, ""]), true)),
      ...arr.map((row, i) => el("div", { className: "card item" }, thumb(row[0]), el("div", { className: "fields" },
        field("Short description", row, 1, { maxLength: 120 }), choose("Part of photo to show", row, 2, PARTS),
        el("div", { className: "tools" }, button("Move up", () => move(arr, i, -1)), button("Move down", () => move(arr, i, 1)), remove(arr, i, "photo")))))];
  }

  function draw() {
    $("#tabs").replaceChildren(...Object.keys(views).map(n => button(n, () => { tab = n; draw(); }, { ariaPressed: String(n === tab) })));
    $("#panel").replaceChildren(...views[tab]());
  }

  $("#login").onsubmit = async e => {
    e.preventDefault(); $("#loginError").textContent = "";
    try { await call("/login", "POST", { password: $("#pw").value }); $("#pw").value = ""; await open(); }
    catch (err) { $("#loginError").textContent = err.message; }
  };
  $("#logout").onclick = async () => { await call("/logout", "POST").catch(() => {}); dirty = false; signedOut(); };
  $("#save").onclick = async () => {
    $("#save").disabled = true; say("Saving…");
    try { receive(await call("/content", "PUT", { content: data, revision })); say("Saved. Your website is updated."); }
    catch (e) { say(e.message, true); $("#save").disabled = false; }
  };
  $("#undo").onclick = async () => {
    if (!confirm("Go back to how the website was before your last save?")) return;
    try { receive(await call("/undo", "POST")); say("Done. The last save was undone."); } catch (e) { say(e.message, true); }
  };
  addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
  open();
})();
