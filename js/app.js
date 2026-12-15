/* Pammy Palette - app wiring. Everything runs locally; photos never leave the device. */
(function () {
  var PP = (window.PP = window.PP || {});
  var $ = function (id) { return document.getElementById(id); };
  var state = (PP.state = { photos: [], size: 6, combined: [], tpl: "editorial", title: "", client: "", nextId: 1 });
  var listeners = (PP.listeners = []);
  PP.onChange = function (fn) { listeners.push(fn); };
  function emit() { listeners.forEach(function (fn) { try { fn(state); } catch (e) { console.error(e); } }); }

  /* ---------- utilities ---------- */
  var toastT;
  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove("show"); }, 2200); }
  PP.toast = toast;
  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
      document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, 99999);
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) {} document.body.removeChild(ta);
      toast(ok ? okMsg || "Copied" : "Couldn't copy – please copy manually");
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { toast(okMsg || "Copied"); }, fallback); else fallback();
  }
  PP.copyText = copyText;
  function slug(s) { return (s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function download(blob, name) {
    var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  PP.download = download; PP.slug = slug;
  function canvasBlob(c, type, q) { return new Promise(function (res) { c.toBlob(res, type, q); }); }
  function tick() { return new Promise(function (r) { setTimeout(r, 0); }); }
  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = function () { rej(new Error("Couldn't load " + src)); }; document.head.appendChild(s); }); }

  function hexesText(pal) { return pal.map(function (p) { return p.hex.toUpperCase(); }).join("\n"); }
  function cssText(pal) {
    return ":root {\n" + pal.map(function (p, i) { return "  --pammy-" + (i + 1) + "-" + slug(p.name) + ": " + p.hex + ";"; }).join("\n") + "\n}";
  }

  /* ---------- image reading ---------- */
  function isHeic(f) { return /heic|heif/i.test(f.type) || /\.(heic|heif)$/i.test(f.name); }
  function isImage(f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|avif|bmp|heic|heif)$/i.test(f.name); }
  async function heicToJpeg(file) {
    if (!window.heic2any) await loadScript("https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js");
    var out = await window.heic2any({ blob: file, toType: "image/jpeg", quality: 0.92 });
    return Array.isArray(out) ? out[0] : out;
  }
  async function toBitmap(blob) {
    try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch (e) {}
    var url = URL.createObjectURL(blob), img = new Image();
    img.src = url; await img.decode(); URL.revokeObjectURL(url);
    return createImageBitmap(img);
  }
  function scaled(bmp, maxEdge, opaque) {
    var s = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * s)); c.height = Math.max(1, Math.round(bmp.height * s));
    var x = c.getContext("2d", { willReadFrequently: maxEdge <= 200 });
    if (opaque) { x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); }
    x.imageSmoothingQuality = "high"; x.drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  }
  async function processFile(file) {
    var blob = file;
    if (isHeic(file)) blob = await heicToJpeg(file);
    var bmp = await toBitmap(blob);
    var big = scaled(bmp, 1600, true), thumb = scaled(bmp, 360, true), small = scaled(bmp, 160, false);
    bmp.close && bmp.close();
    var bigBlob = await canvasBlob(big, "image/jpeg", 0.9), thumbBlob = await canvasBlob(thumb, "image/jpeg", 0.8);
    var lab = PP.palette.labFromImageData(small.getContext("2d").getImageData(0, 0, small.width, small.height));
    return { id: state.nextId++, name: file.name, boardBlob: bigBlob, thumbUrl: URL.createObjectURL(thumbBlob), lab: lab, palette: [], starred: false, w: big.width, h: big.height };
  }

  async function addFiles(fileList) {
    var files = Array.prototype.slice.call(fileList).filter(isImage);
    if (!files.length) { toast("No images found in that selection"); return; }
    var prog = $("progress"), fill = $("barfill"), txt = $("progtext"), failed = 0;
    prog.classList.remove("hidden");
    for (var i = 0; i < files.length; i++) {
      txt.textContent = "Reading photo " + (i + 1) + " of " + files.length + "…"; fill.style.width = (i / files.length) * 100 + "%";
      await tick();
      try {
        var p = await processFile(files[i]);
        p.palette = PP.palette.fromLab(p.lab, state.size);
        if (state.photos.filter(function (x) { return x.starred; }).length < 5) p.starred = true;
        state.photos.push(p);
        if (i % 4 === 3 || i === files.length - 1) { update(true); }
      } catch (e) { failed++; console.error(files[i].name, e); }
    }
    fill.style.width = "100%"; setTimeout(function () { prog.classList.add("hidden"); }, 500);
    update();
    if (failed) toast(failed + " file" + (failed > 1 ? "s" : "") + " couldn't be read");
    else toast(files.length + " photo" + (files.length > 1 ? "s" : "") + " added");
  }

  /* ---------- palettes ---------- */
  function computeCombined() {
    if (!state.photos.length) { state.combined = []; return; }
    var per = Math.max(1200, Math.floor(30000 / state.photos.length)), parts = state.photos.map(function (p) { return PP.palette.subsample(p.lab, per); });
    var total = parts.reduce(function (s, a) { return s + a.length; }, 0), all = new Float32Array(total), o = 0;
    parts.forEach(function (a) { all.set(a, o); o += a.length; });
    state.combined = PP.palette.fromLab(all, state.size);
  }

  function swatchHtml(p) {
    return '<button class="sw" data-hex="' + p.hex + '" title="Copy ' + p.hex.toUpperCase() + '"><div class="c" style="background:' + p.hex + '"></div><div class="t"><div class="n">' + esc(p.name) + '</div><div class="h">' + p.hex.toUpperCase() + '</div><div class="r">RGB ' + p.rgb.join(", ") + "</div></div></button>";
  }
  function bindSwatches(root) {
    root.querySelectorAll("[data-hex]").forEach(function (b) { b.onclick = function () { copyText(b.dataset.hex.toUpperCase(), "Copied " + b.dataset.hex.toUpperCase()); }; });
  }

  var uiTimer;
  function update(soft) {
    clearTimeout(uiTimer);
    uiTimer = setTimeout(function () { render(soft); }, soft ? 30 : 0);
  }
  function render(soft) {
    var has = state.photos.length > 0;
    ["photosSec", "palSec", "boardSec", "perSec"].forEach(function (id) { $(id).classList.toggle("hidden", !has); });
    $("photoCount").textContent = state.photos.length;
    $("grid").innerHTML = state.photos.map(function (p) {
      return '<div class="card' + (p.starred ? " on" : "") + '" data-id="' + p.id + '"><button class="ph" style="background-image:url(' + p.thumbUrl + ')" aria-label="' + (p.starred ? "Remove from" : "Add to") + ' mood board: ' + esc(p.name) + '" aria-pressed="' + p.starred + '"></button><span class="star">' + (p.starred ? "★" : "☆") + '</span><button class="rm" aria-label="Remove ' + esc(p.name) + '">×</button><div class="mini">' +
        p.palette.map(function (c) { return '<i style="background:' + c.hex + '"></i>'; }).join("") + "</div></div>";
    }).join("");
    $("grid").querySelectorAll(".card").forEach(function (card) {
      var id = +card.dataset.id;
      card.querySelector(".ph").onclick = function () { var p = byId(id); p.starred = !p.starred; update(); };
      card.querySelector(".rm").onclick = function (e) { e.stopPropagation(); removePhoto(id); };
    });
    if (!has) { emit(); return; }
    computeCombined();
    $("combined").innerHTML = state.combined.map(swatchHtml).join(""); bindSwatches($("combined"));
    $("perPhoto").innerHTML = state.photos.map(function (p) {
      return '<div class="per-item"><div class="th" style="background-image:url(' + p.thumbUrl + ')"></div><div><div style="font-size:13px;color:var(--muted);margin-bottom:6px;word-break:break-all">' + esc(p.name) + '</div><div class="strip">' +
        p.palette.map(function (c) { return '<button data-hex="' + c.hex + '" style="background:' + c.hex + '" aria-label="Copy ' + c.hex + '"></button>'; }).join("") + '</div></div><details><summary>Show hex, RGB and names</summary><table>' +
        p.palette.map(function (c) { return '<tr><td><span class="dot" style="background:' + c.hex + '"></span></td><td>' + esc(c.name) + "</td><td><b>" + c.hex.toUpperCase() + "</b></td><td>" + c.rgb.join(", ") + "</td></tr>"; }).join("") + "</table></details></div>";
    }).join("");
    bindSwatches($("perPhoto"));
    scheduleBoard();
    emit();
  }
  function byId(id) { return state.photos.filter(function (p) { return p.id === id; })[0]; }
  function removePhoto(id) {
    var i = state.photos.indexOf(byId(id)); if (i < 0) return;
    URL.revokeObjectURL(state.photos[i].thumbUrl); bmpCache.delete(id); state.photos.splice(i, 1);
    if (!state.photos.some(function (p) { return p.starred; })) state.photos.slice(0, 5).forEach(function (p) { p.starred = true; });
    update();
  }

  /* ---------- mood board ---------- */
  var bmpCache = new Map(), boardTimer, boardSeq = 0;
  async function bitmapFor(p) {
    if (!bmpCache.has(p.id)) bmpCache.set(p.id, await createImageBitmap(p.boardBlob));
    return bmpCache.get(p.id);
  }
  function scheduleBoard() { clearTimeout(boardTimer); boardTimer = setTimeout(drawBoard, 120); }
  async function drawBoard(target) {
    var seq = ++boardSeq, tpl = PP.TEMPLATES.filter(function (t) { return t.id === state.tpl; })[0];
    var chosen = state.photos.filter(function (p) { return p.starred; }).slice(0, tpl.max), bmps = [];
    for (var i = 0; i < chosen.length; i++) bmps.push(await bitmapFor(chosen[i]));
    if (seq !== boardSeq && !target) return;
    var cv = target || $("boardCanvas");
    await PP.renderBoard(cv, { tpl: state.tpl, title: state.title, client: state.client, palette: state.combined, photos: bmps });
    return cv;
  }
  function buildTemplates() {
    $("tpls").innerHTML = PP.TEMPLATES.map(function (t) { return '<button class="tpl" role="radio" data-t="' + t.id + '" aria-checked="' + (t.id === state.tpl) + '"><b>' + t.name + "</b><span>" + t.desc + " · up to " + t.max + " photos</span></button>"; }).join("");
    $("tpls").querySelectorAll(".tpl").forEach(function (b) {
      b.onclick = function () { state.tpl = b.dataset.t; $("tpls").querySelectorAll(".tpl").forEach(function (x) { x.setAttribute("aria-checked", x === b); }); scheduleBoard(); };
    });
  }
  function boardName() { return slug(state.title) || "mood-board"; }
  async function exportPng() {
    try { var c = await drawBoard(document.createElement("canvas")); download(await canvasBlob(c, "image/png"), "pammy-studios-" + boardName() + ".png"); toast("PNG downloaded"); } catch (e) { toast("Couldn't make the PNG"); console.error(e); }
  }
  async function exportPdf(canvasP, title) {
    try {
      var c = await canvasP, land = c.width > c.height, J = window.jspdf.jsPDF;
      var pdf = new J({ orientation: land ? "l" : "p", unit: "mm", format: "a4", compress: true });
      pdf.setProperties({ title: (title || "Colour Story") + " – mood board", author: "Pammy Studios", creator: "Pammy Palette" });
      pdf.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight(), undefined, "FAST");
      download(pdf.output("blob"), "pammy-studios-" + (slug(title) || "mood-board") + ".pdf"); toast("PDF downloaded");
    } catch (e) { toast("Couldn't make the PDF"); console.error(e); }
  }

  /* ---------- share links ---------- */
  function shareUrl(pal, title, client, tpl) {
    var q = new URLSearchParams();
    q.set("p", pal.map(function (p) { return p.hex.replace("#", ""); }).join("-"));
    if (title) q.set("t", title); if (client) q.set("c", client); if (tpl) q.set("k", tpl);
    return location.href.split("#")[0] + "#" + q.toString();
  }
  PP.shareUrl = shareUrl;
  function shareLink() {
    var url = shareUrl(state.combined, state.title.trim(), state.client.trim(), state.tpl);
    if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      navigator.share({ title: state.title || "Colour palette", text: "Colour palette from Pammy Studios", url: url }).catch(function () { copyText(url, "Share link copied"); });
    } else copyText(url, "Share link copied – palette only, no photos");
  }
  function parseShare() {
    var h = location.hash.replace(/^#/, ""); if (!h) return null;
    var q = new URLSearchParams(h), p = q.get("p"); if (!p) return null;
    var hexes = p.split("-").filter(function (x) { return /^[0-9a-fA-F]{6}$/.test(x); }).slice(0, 12).map(function (x) { return "#" + x.toLowerCase(); });
    if (!hexes.length) return null;
    return { palette: PP.palette.fromHexes(hexes), title: (q.get("t") || "").slice(0, 80), client: (q.get("c") || "").slice(0, 60), tpl: q.get("k") || "swatch" };
  }
  var sharedData = null;
  async function route() {
    sharedData = parseShare();
    $("shared").classList.toggle("hidden", !sharedData); $("app").classList.toggle("hidden", !!sharedData);
    if (!sharedData) return;
    var d = sharedData;
    document.title = (d.title || "Colour palette") + " · Pammy Studios";
    $("sharedTitle").textContent = d.title || "Colour Story";
    $("sharedClient").textContent = d.client ? "Prepared for " + d.client : "";
    $("sharedSwatches").innerHTML = d.palette.map(swatchHtml).join(""); bindSwatches($("sharedSwatches"));
    await PP.renderBoard($("sharedCanvas"), { tpl: "swatch", title: d.title, client: d.client, palette: d.palette, photos: [] });
    window.__sharedReady = true;
  }
  function sharedCanvas() { return PP.renderBoard(document.createElement("canvas"), { tpl: "swatch", title: sharedData.title, client: sharedData.client, palette: sharedData.palette, photos: [] }); }

  /* ---------- wire up ---------- */
  function init() {
    var drop = $("drop"), file = $("file");
    drop.onclick = function () { file.click(); };
    drop.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); file.click(); } };
    file.onchange = function () { if (file.files.length) addFiles(file.files); file.value = ""; };
    ["dragenter", "dragover"].forEach(function (ev) { document.addEventListener(ev, function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], "Files") >= 0) { e.preventDefault(); drop.classList.add("over"); } }); });
    ["dragleave", "drop"].forEach(function (ev) { document.addEventListener(ev, function (e) { if (ev === "drop") { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files); } drop.classList.remove("over"); }); });
    $("addMore").onclick = function () { file.click(); };
    $("clearAll").onclick = function () { if (confirm("Remove all photos?")) { state.photos.forEach(function (p) { URL.revokeObjectURL(p.thumbUrl); }); state.photos = []; bmpCache.clear(); update(); } };
    $("size").onchange = function () { state.size = +$("size").value; state.photos.forEach(function (p) { p.palette = PP.palette.fromLab(p.lab, state.size); }); update(); };
    $("title").oninput = function () { state.title = $("title").value; scheduleBoard(); };
    $("client").oninput = function () { state.client = $("client").value; scheduleBoard(); };
    $("copyHex").onclick = function () { copyText(hexesText(state.combined), "Copied " + state.combined.length + " hex codes"); };
    $("copyCss").onclick = function () { copyText(cssText(state.combined), "Copied CSS variables"); };
    $("copyLink").onclick = shareLink; $("copyLink2").onclick = shareLink;
    $("dlPng").onclick = exportPng;
    $("dlPdf").onclick = function () { exportPdf(drawBoard(document.createElement("canvas")), state.title); };
    $("sh-copy-hex").onclick = function () { copyText(hexesText(sharedData.palette), "Copied hex codes"); };
    $("sh-copy-css").onclick = function () { copyText(cssText(sharedData.palette), "Copied CSS variables"); };
    $("sh-png").onclick = async function () { download(await canvasBlob(await sharedCanvas(), "image/png"), "pammy-studios-" + (slug(sharedData.title) || "palette") + ".png"); };
    $("sh-pdf").onclick = function () { exportPdf(sharedCanvas(), sharedData.title); };
    buildTemplates();
    window.addEventListener("hashchange", route);
    route();
  }
  PP.api = { addFiles: addFiles, hexesText: hexesText, cssText: cssText, drawBoard: drawBoard, update: update, copyText: copyText, bitmapFor: bitmapFor };
  init();
})();
