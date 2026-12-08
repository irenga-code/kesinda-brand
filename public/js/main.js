(() => {
  const $ = s => document.querySelector(s);
  const src = p => (window.ASSETS && window.ASSETS[p]) || p;   // used by the single-file build
  const wa = t => `https://wa.me/${KESINDA.whatsapp}?text=${encodeURIComponent(t)}`;
  const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const picture = (path, alt, pos) => { const i = el("img", { loading: "lazy", src: src(path), alt, className: "pic" }); if (pos) i.style.objectPosition = pos; return i; };
  const soon = name => el("div", { className: "pic soon" }, el("b", { textContent: name }), el("i", { textContent: "Photos coming soon" }));

  // Words and numbers that can be changed in /admin
  const nice = n => "+" + n.replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/, "$1 $2 $3 $4");
  document.querySelectorAll("[data-text]").forEach(e => { const v = KESINDA.texts[e.dataset.text]; e.textContent = v || ""; e.hidden = !v; });
  document.querySelectorAll('a[href^="tel:"]').forEach(a => a.href = "tel:+" + KESINDA.phone);
  document.querySelectorAll("[data-phone]").forEach(e => e.textContent = nice(KESINDA.phone));
  const adminLink = $("#adminLink");
  if (!KESINDA.live) adminLink.onclick = e => { e.preventDefault(); adminLink.textContent = "Admin opens after the site is put online"; };

  document.querySelectorAll("[data-wa]").forEach(a => a.href = wa(a.dataset.wa));
  $("#year").textContent = new Date().getFullYear();

  const menu = $(".menu-btn"), nav = $("#nav");
  const setMenu = o => { nav.classList.toggle("open", o); menu.setAttribute("aria-expanded", o); };
  menu.onclick = () => setMenu(!nav.classList.contains("open"));
  nav.onclick = e => e.target.closest("a") && setMenu(false);

  // Top: one square photo on the right, changing one after another
  const hero = $("#hero");
  let paused = still, timer;
  const tile = { a: el("a", { className: "tile", target: "_blank", rel: "noopener" }), list: KESINDA.looks, at: 0 };
  tile.imgs = tile.list.map(([p, d, pos]) => { const i = el("img", { alt: "Look: " + d }); i.dataset.path = p; i.style.objectPosition = pos; return i; });
  tile.a.append(...tile.imgs, el("span", { textContent: "Ask about this look" }));
  hero.append(tile.a);
  const load = i => { if (!i.getAttribute("src")) i.src = src(i.dataset.path); };
  function paint(t) {
    load(t.imgs[t.at]); load(t.imgs[(t.at + 1) % t.imgs.length]);   // only fetch what is about to show
    t.imgs.forEach((i, n) => { i.classList.toggle("on", n === t.at); i.setAttribute("aria-hidden", n !== t.at); });
    t.a.href = wa(`Hello Kesinda Brand, I like this look on your website: ${t.list[t.at][1]}.`);
  }
  function run() {
    clearInterval(timer);
    if (!paused) timer = setInterval(() => { tile.at = (tile.at + 1) % tile.imgs.length; paint(tile); }, KESINDA.secondsPerChange * 1000);
  }
  const pauseBtn = $("#pause");
  const label = () => { pauseBtn.textContent = paused ? "Play photos" : "Pause photos"; pauseBtn.setAttribute("aria-pressed", paused); };
  pauseBtn.onclick = () => { paused = !paused; label(); run(); };
  paint(tile); label(); run();

  // CEO: one photo at a time
  const ceoImgs = KESINDA.ceoPhotos.map(([p, d]) => el("img", { loading: "lazy", src: src(p), alt: "Julius Muhimuzi " + d }));
  const ceoDots = ceoImgs.map((_, i) => el("button", { type: "button", ariaLabel: `Photo ${i + 1}`, onclick: () => ceoShow(i) }));
  $("#ceoFrame").append(...ceoImgs); $("#ceoDots").append(...ceoDots);
  let ceoAt = 0, ceoTimer;
  function ceoShow(i) {
    ceoAt = (i + ceoImgs.length) % ceoImgs.length;
    ceoImgs.forEach((img, n) => { img.classList.toggle("on", n === ceoAt); img.setAttribute("aria-hidden", n !== ceoAt); ceoDots[n].setAttribute("aria-current", n === ceoAt); });
    clearInterval(ceoTimer);
    ceoTimer = setInterval(() => { if (!paused) ceoShow(ceoAt + 1); }, KESINDA.secondsPerChange * 1000);
  }
  ceoShow(0);

  // Categories, filters and products
  const cat = id => KESINDA.categories.find(c => c.id === id);
  KESINDA.categories.forEach(c => {
    const a = el("a", { href: "#shop" }, c.photo ? picture(c.photo, "") : soon(c.name), c.name);
    a.dataset.filter = c.id; $("#cats").append(a);
  });
  const filters = [["all", "All"], ["men", "Men"], ["women", "Women"], ...KESINDA.categories.map(c => [c.id, c.name])];
  filters.forEach(([id, name]) => { const b = el("button", { textContent: name, type: "button" }); b.dataset.filter = id; $("#tabs").append(b); });

  let bag = [];
  try { const saved = JSON.parse(localStorage.getItem("kesinda-bag")); if (Array.isArray(saved)) bag = saved.filter(x => typeof x === "string"); } catch (e) {}

  function show(filter) {
    const match = c => filter === "all" || c.id === filter || c.group === filter;
    const grid = $("#products"); grid.innerHTML = "";
    KESINDA.categories.filter(match).forEach(c => {
      const items = KESINDA.products.filter(p => p.cat === c.id && !p.hidden);
      items.forEach(p => {
        const add = el("button", { type: "button", textContent: "Add to bag" });
        add.onclick = () => { bag.push(p.name); drawBag(); add.textContent = "Added"; setTimeout(() => add.textContent = "Add to bag", 1200); };
        grid.append(el("article", { className: "product" }, picture(p.photo, p.name, p.pos), el("h3", { textContent: p.name }), el("p", { textContent: p.price || "Price on WhatsApp" }), add));
      });
      if (!items.length) grid.append(el("article", { className: "product" }, soon(c.name), el("h3", { textContent: c.name }), el("p", { textContent: "Ask what is in stock" }),
        el("a", { className: "ask", target: "_blank", rel: "noopener", textContent: "Ask on WhatsApp", href: wa(`Hello Kesinda Brand, please show me the ${c.name.toLowerCase()} you have.`) })));
    });
    $("#tabs").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.filter === filter));
  }
  document.addEventListener("click", e => { const f = e.target.closest("[data-filter]"); if (f) show(f.dataset.filter); });
  show("all");

  // Bag and WhatsApp order
  const dialog = $("#bag");
  function drawBag() {
    try { localStorage.setItem("kesinda-bag", JSON.stringify(bag)); } catch (e) {}
    $("#count").textContent = bag.length;
    const list = $("#items"); list.innerHTML = "";
    bag.forEach((name, i) => {
      const rm = el("button", { type: "button", textContent: "Remove" });
      rm.onclick = () => { bag.splice(i, 1); drawBag(); };
      list.append(el("li", {}, name, rm));
    });
    $("#empty").hidden = bag.length > 0;
    const counts = bag.reduce((m, n) => m.set(n, (m.get(n) || 0) + 1), new Map());
    const lines = ["Hello Kesinda Brand, I would like to order:", ...[...counts].map(([n, q]) => `- ${n} x ${q}`)];
    [["Name", "#f-name"], ["Sizes", "#f-size"], ["Location", "#f-place"]].forEach(([k, id]) => { const v = $(id).value.trim(); if (v) lines.push(`${k}: ${v}`); });
    $("#send").href = wa(lines.join("\n"));
    $("#send").setAttribute("aria-disabled", !bag.length);
  }
  $("#openBag").onclick = () => dialog.showModal();
  $("#closeBag").onclick = () => dialog.close();
  dialog.addEventListener("click", e => e.target === dialog && dialog.close());
  $("#form").addEventListener("input", drawBag);
  $("#form").addEventListener("submit", e => e.preventDefault());
  drawBag();

  // Moving square photos
  const rail = $("#rail"), viewer = $("#viewer");
  [0, 1].forEach(copy => KESINDA.details.forEach(([p, d, pos]) => {
    const img = picture(p, d, pos), b = el("button", { type: "button" }, img);
    img.className = "";
    if (copy) { b.tabIndex = -1; b.setAttribute("aria-hidden", "true"); }
    b.onclick = () => { const v = viewer.querySelector("img"); v.src = img.src; v.alt = d; viewer.showModal(); };
    rail.append(b);
  }));
  viewer.onclick = () => viewer.close();
  let hold = false, x = 0, last = 0;
  ["pointerenter", "touchstart", "focusin"].forEach(n => rail.addEventListener(n, () => hold = true, { passive: true }));
  ["pointerleave", "touchend", "focusout"].forEach(n => rail.addEventListener(n, () => { hold = false; x = rail.scrollLeft; }));
  function glide(now) {
    const dt = Math.min(now - last, 50); last = now;
    const half = rail.scrollWidth / 2;
    if (!hold && !paused && !viewer.open && half > 0) { x = (x + dt * 0.04) % half; rail.scrollLeft = x; }
    requestAnimationFrame(glide);
  }
  requestAnimationFrame(glide);
})();
