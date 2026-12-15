/* Pammy Palette - Phase 2: palette-derived colour grade, live before/after, Lightroom .xmp export.
   A reasonable approximation - not an exact Lightroom render. */
(function () {
  var PP = (window.PP = window.PP || {});
  var $ = function (id) { return document.getElementById(id); };
  var BANDS = ["Red", "Orange", "Yellow", "Green", "Aqua", "Blue", "Purple", "Magenta"];
  var CENTRES = [0, 30, 60, 120, 180, 240, 270, 320];
  var G = (PP.grade = { strength: 70, warm: 0, tintOff: 0, photoId: null, settings: null, base: null });

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hdiff(a, b) { var d = ((a - b + 540) % 360) - 180; return d; }
  function hue(hex) { var h = chroma(hex).hsl()[0]; return isNaN(h) ? 0 : h; }
  function info(p) { var lch = chroma(p.hex).lch(); return { hex: p.hex, name: p.name, L: lch[0], C: lch[1] || 0, h: hue(p.hex), lab: chroma(p.hex).lab() }; }
  function satFrom(C, cap, floor) { return clamp(Math.round(floor + C * 0.55), 0, cap); }

  PP.deriveGrade = function (palette, strength, warmOff, tintOff) {
    var k = strength / 100, cols = palette.map(info);
    var byC = function (arr) { return arr.slice().sort(function (a, b) { return b.C - a.C; })[0]; };
    var darks = cols.filter(function (c) { return c.L < 50; }), lights = cols.filter(function (c) { return c.L > 62; }), mids = cols.filter(function (c) { return c.L >= 30 && c.L <= 78; });
    var mostSat = byC(cols);
    var sh = (darks.length && byC(darks).C > 8) ? byC(darks) : (mostSat || cols[cols.length - 1]);
    var hi = (lights.length && byC(lights).C > 8) ? byC(lights) : { hex: "#e9c9a0", name: "warm light", C: 14, h: 35, L: 85 };
    var mid = mids.length ? byC(mids) : mostSat;
    var meanL = cols.reduce(function (s, c) { return s + c.L; }, 0) / cols.length;
    var meanA = cols.reduce(function (s, c) { return s + c.lab[1]; }, 0) / cols.length;
    var meanB = cols.reduce(function (s, c) { return s + c.lab[2]; }, 0) / cols.length;
    var S = {
      temp: Math.round(clamp(meanB * 0.55, -28, 28) * k + warmOff),
      tint: Math.round(clamp(meanA * 0.5, -18, 18) * k + tintOff),
      shadowHue: Math.round(sh.h), shadowSat: Math.round(satFrom(sh.C, 38, 8) * k),
      midHue: Math.round(mid.h), midSat: Math.round(satFrom(mid.C, 24, 4) * k),
      highHue: Math.round(hi.h), highSat: Math.round(satFrom(hi.C, 32, 6) * k),
      balance: Math.round(clamp((meanL - 50) * 0.4, -30, 30)), blending: 55,
      sources: { shadows: sh, mids: mid, highlights: hi },
      hsl: BANDS.map(function () { return { h: 0, s: 0, l: 0 }; })
    };
    var near = BANDS.map(function () { return null; });
    cols.forEach(function (c) {
      if (c.C < 10) return;
      var bi = 0, bd = 999;
      CENTRES.forEach(function (ctr, i) { var d = Math.abs(hdiff(c.h, ctr)); if (d < bd) { bd = d; bi = i; } });
      if (bd <= 32 && (!near[bi] || c.C > near[bi].c.C)) near[bi] = { c: c, d: hdiff(c.h, CENTRES[bi]) };
    });
    BANDS.forEach(function (b, i) {
      var n = near[i], t = S.hsl[i];
      if (n) {
        t.h = clamp(Math.round(n.d * 0.9), -22, 22);
        t.s = n.c.C > 45 ? 12 : n.c.C > 30 ? 6 : n.c.C < 20 ? -10 : 0;
        t.l = n.c.L > 68 ? 8 : n.c.L < 36 ? -8 : 0;
      } else { t.h = 0; t.s = -12; t.l = 0; }
      t.h = Math.round(t.h * k); t.s = Math.round(t.s * k); t.l = Math.round(t.l * k);
    });
    return S;
  };

  /* ---------- pixel processing ---------- */
  function hsl2rgb(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s, hp = (h % 360) / 60, x = c * (1 - Math.abs((hp % 2) - 1)), r = 0, g = 0, b = 0;
    if (hp < 1) { r = c; g = x; } else if (hp < 2) { r = x; g = c; } else if (hp < 3) { g = c; b = x; } else if (hp < 4) { g = x; b = c; } else if (hp < 5) { r = x; b = c; } else { r = c; b = x; }
    var m = l - c / 2; return [r + m, g + m, b + m];
  }
  function tintVec(hueDeg, sat) { var rgb = hsl2rgb(hueDeg, 1, 0.5), y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]; var a = (sat / 100) * 0.42; return [(rgb[0] - y) * a, (rgb[1] - y) * a, (rgb[2] - y) * a]; }
  function smooth(a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }

  PP.applyGrade = function (src, dst, S) {
    var n = src.length, sv = tintVec(S.shadowHue, S.shadowSat), mv = tintVec(S.midHue, S.midSat), hv = tintVec(S.highHue, S.highSat);
    var tf = S.temp / 100 * 0.38, ti = S.tint / 100 * 0.38, pivot = 0.5 + S.balance / 100 * 0.25;
    var hasHSL = S.hsl.some(function (b) { return b.h || b.s || b.l; });
    var wid = 50, hAdj = S.hsl.map(function (b) { return b.h * 0.3; }), sAdj = S.hsl.map(function (b) { return b.s / 100; }), lAdj = S.hsl.map(function (b) { return b.l / 100 * 0.2; });
    var bw = new Float32Array(8);
    for (var i = 0; i < n; i += 4) {
      var r = src[i] / 255, g = src[i + 1] / 255, b = src[i + 2] / 255;
      // white balance
      r *= 1 + tf + ti * 0.4; b *= 1 - tf + ti * 0.4; g *= 1 - ti;
      var y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      // colour grading (shadows / midtones / highlights)
      var ws = 1 - smooth(0, pivot + 0.08, y), wh = smooth(pivot - 0.08, 1, y), d = (y - pivot) / 0.27, wm = Math.exp(-d * d);
      r += sv[0] * ws + mv[0] * wm + hv[0] * wh; g += sv[1] * ws + mv[1] * wm + hv[1] * wh; b += sv[2] * ws + mv[2] * wm + hv[2] * wh;
      r = r < 0 ? 0 : r > 1 ? 1 : r; g = g < 0 ? 0 : g > 1 ? 1 : g; b = b < 0 ? 0 : b > 1 ? 1 : b;
      if (hasHSL) {
        var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, dd = mx - mn;
        if (dd > 0.004) {
          var s = dd / (1 - Math.abs(2 * l - 1) + 1e-6), h;
          if (mx === r) h = ((g - b) / dd + 6) % 6; else if (mx === g) h = (b - r) / dd + 2; else h = (r - g) / dd + 4;
          h *= 60;
          var tw = 0, dh = 0, ds = 0, dl = 0;
          for (var q = 0; q < 8; q++) { var w = 1 - Math.abs(hdiff(h, CENTRES[q])) / wid; w = w > 0 ? w : 0; bw[q] = w; tw += w; }
          if (tw > 0) {
            for (q = 0; q < 8; q++) { var wq = bw[q] / tw; dh += wq * hAdj[q]; ds += wq * sAdj[q]; dl += wq * lAdj[q]; }
            h = (h + dh + 360) % 360; s = clamp(s * (1 + ds), 0, 1); l = clamp(l + dl * s, 0, 1);
            var rgb = hsl2rgb(h, s, l); r = rgb[0]; g = rgb[1]; b = rgb[2];
          }
        }
      }
      dst[i] = r * 255 + 0.5; dst[i + 1] = g * 255 + 0.5; dst[i + 2] = b * 255 + 0.5; dst[i + 3] = 255;
    }
  };

  /* ---------- exports ---------- */
  function xmlEsc(s) { return String(s).replace(/[<>&"']/g, function (c) { return { "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]; }); }
  function sgn(n) { return (n > 0 ? "+" : "") + n; }
  PP.buildXmp = function (S, name) {
    var uuid = (crypto.randomUUID ? crypto.randomUUID() : "00000000-0000-4000-8000-000000000000").toUpperCase();
    var a = [
      ["PresetType", "Normal"], ["Cluster", ""], ["UUID", uuid], ["SupportsAmount", "True"], ["SupportsColor", "True"], ["SupportsMonochrome", "False"],
      ["SupportsHighDynamicRange", "True"], ["SupportsNormalDynamicRange", "True"], ["SupportsSceneReferred", "True"], ["SupportsOutputReferred", "True"],
      ["CameraModelRestriction", ""], ["Copyright", "Pammy Studios"], ["ContactInfo", ""], ["Version", "15.4"], ["ProcessVersion", "11.0"],
      ["IncrementalTemperature", S.temp], ["IncrementalTint", S.tint],
      ["SplitToningShadowHue", S.shadowHue], ["SplitToningShadowSaturation", S.shadowSat],
      ["SplitToningHighlightHue", S.highHue], ["SplitToningHighlightSaturation", S.highSat], ["SplitToningBalance", S.balance],
      ["ColorGradeMidtoneHue", S.midHue], ["ColorGradeMidtoneSat", S.midSat], ["ColorGradeShadowLum", 0], ["ColorGradeMidtoneLum", 0], ["ColorGradeHighlightLum", 0],
      ["ColorGradeBlending", S.blending], ["ColorGradeGlobalHue", 0], ["ColorGradeGlobalSat", 0], ["ColorGradeGlobalLum", 0]
    ];
    BANDS.forEach(function (b, i) { a.push(["HueAdjustment" + b, S.hsl[i].h]); });
    BANDS.forEach(function (b, i) { a.push(["SaturationAdjustment" + b, S.hsl[i].s]); });
    BANDS.forEach(function (b, i) { a.push(["LuminanceAdjustment" + b, S.hsl[i].l]); });
    a.push(["HasSettings", "True"]);
    var attrs = a.map(function (kv) { return '   crs:' + kv[0] + '="' + xmlEsc(kv[1]) + '"'; }).join("\n");
    var alt = function (tag, v) { return '   <crs:' + tag + '>\n    <rdf:Alt>\n     <rdf:li xml:lang="x-default">' + xmlEsc(v) + '</rdf:li>\n    </rdf:Alt>\n   </crs:' + tag + '>\n'; };
    return '<?xml version="1.0" encoding="UTF-8"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Adobe XMP Core 7.0-c000">\n <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n  <rdf:Description rdf:about=""\n   xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"\n' + attrs + '>\n' +
      alt("Name", name) + alt("ShortName", "") + alt("SortName", "") + alt("Group", "Pammy Studios") + alt("Description", "Palette-derived colour grade from Pammy Palette") +
      '  </rdf:Description>\n </rdf:RDF>\n</x:xmpmeta>\n';
  };
  PP.buildSheet = function (S, name, palette) {
    var L = [];
    L.push("PAMMY STUDIOS · COLOUR GRADE SETTINGS SHEET", "Preset: " + name, "Made with Pammy Palette (all processing done in the browser).", "");
    L.push("PALETTE USED");
    palette.forEach(function (p, i) { L.push("  " + (i + 1) + ". " + p.hex.toUpperCase() + "  RGB " + p.rgb.join(", ") + "  " + p.name); });
    L.push("", "WHITE BALANCE (relative to each photo)", "  Temperature: " + sgn(S.temp) + "   (positive = warmer)", "  Tint:        " + sgn(S.tint) + "   (positive = magenta)");
    L.push("", "COLOUR GRADING / SPLIT TONING", "  Shadows     Hue " + S.shadowHue + "°  Saturation " + S.shadowSat + "   <- " + S.sources.shadows.name + " " + S.sources.shadows.hex.toUpperCase(),
      "  Midtones    Hue " + S.midHue + "°  Saturation " + S.midSat + "   <- " + S.sources.mids.name + " " + S.sources.mids.hex.toUpperCase(),
      "  Highlights  Hue " + S.highHue + "°  Saturation " + S.highSat + "   <- " + S.sources.highlights.name + " " + S.sources.highlights.hex.toUpperCase(),
      "  Balance " + sgn(S.balance) + "   Blending " + S.blending);
    L.push("", "HSL / COLOR MIXER", "  Band       Hue   Sat   Lum");
    BANDS.forEach(function (b, i) { var t = S.hsl[i]; L.push("  " + (b + "         ").slice(0, 9) + "  " + (sgn(t.h) + "    ").slice(0, 4) + "  " + (sgn(t.s) + "    ").slice(0, 4) + "  " + sgn(t.l)); });
    L.push("", "HOW TO USE", "  Lightroom Classic: Develop > Presets > + > Import Presets, pick the .xmp. Lightroom (cloud/mobile): Presets > ... > Import Presets.",
      "  Settings are relative and the preset's Amount slider is enabled, so you can dial it back per photo.",
      "", "NOTE: This is an approximation derived from the palette. Lightroom's own renderer will not match the in-browser preview exactly.");
    return L.join("\n");
  };

  /* ---------- UI ---------- */
  var srcCache = {}, token = 0, pending = null;
  function rowsHtml(S) {
    var t = function (n) { return sgn(n); };
    return '<table class="gt"><tr><th colspan="4">White balance</th></tr><tr><td>Temperature</td><td><b>' + t(S.temp) + '</b></td><td>Tint</td><td><b>' + t(S.tint) + "</b></td></tr>" +
      '<tr><th colspan="4">Colour grading</th></tr>' +
      ["shadows", "mids", "highlights"].map(function (k) {
        var s = S.sources[k], hh = k === "shadows" ? S.shadowHue : k === "mids" ? S.midHue : S.highHue, ss = k === "shadows" ? S.shadowSat : k === "mids" ? S.midSat : S.highSat;
        return '<tr><td>' + (k === "mids" ? "Midtones" : k[0].toUpperCase() + k.slice(1)) + '</td><td>Hue <b>' + hh + '°</b></td><td>Sat <b>' + ss + '</b></td><td><span class="dot" style="background:' + s.hex + '"></span> ' + xmlEsc(s.name) + "</td></tr>";
      }).join("") +
      '<tr><td>Balance</td><td><b>' + t(S.balance) + '</b></td><td>Blending</td><td><b>' + S.blending + "</b></td></tr>" +
      '<tr><th colspan="4">HSL</th></tr>' + BANDS.map(function (b, i) { var h = S.hsl[i]; return "<tr><td>" + b + "</td><td>H <b>" + t(h.h) + "</b></td><td>S <b>" + t(h.s) + "</b></td><td>L <b>" + t(h.l) + "</b></td></tr>"; }).join("") + "</table>";
  }

  async function sourceFor(photo) {
    if (srcCache[photo.id]) return srcCache[photo.id];
    var bmp = await createImageBitmap(photo.boardBlob), s = Math.min(1, 720 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    var x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(bmp, 0, 0, c.width, c.height);
    var out = { w: c.width, h: c.height, data: x.getImageData(0, 0, c.width, c.height) };
    srcCache[photo.id] = out; return out;
  }
  async function drawPreview() {
    var st = PP.state, photo = st.photos.filter(function (p) { return p.id === G.photoId; })[0] || st.photos[0];
    if (!photo || !G.settings) return;
    G.photoId = photo.id;
    var my = ++token, src = await sourceFor(photo); if (my !== token) return;
    var b = $("gBefore"), a = $("gAfter");
    b.width = a.width = src.w; b.height = a.height = src.h;
    b.getContext("2d").putImageData(src.data, 0, 0);
    var out = new ImageData(src.w, src.h); PP.applyGrade(src.data.data, out.data, G.settings);
    a.getContext("2d").putImageData(out, 0, 0);
    $("gStage").style.aspectRatio = src.w + " / " + src.h;
    window.__gradeReady = (window.__gradeReady || 0) + 1;
  }
  function schedulePreview() { clearTimeout(pending); pending = setTimeout(drawPreview, 60); }
  function presetName() { return ($("gName").value.trim() || ("Pammy Palette" + (PP.state.title ? " – " + PP.state.title : ""))); }
  function recompute() {
    var st = PP.state; if (!st.combined.length) return;
    G.settings = PP.deriveGrade(st.combined, G.strength, G.warm, G.tintOff);
    $("gSheet").innerHTML = rowsHtml(G.settings);
    $("gThumbs").innerHTML = st.photos.slice(0, 16).map(function (p) { return '<button class="gt-th' + (p.id === G.photoId ? " on" : "") + '" data-id="' + p.id + '" style="background-image:url(' + p.thumbUrl + ')" aria-label="Preview ' + xmlEsc(p.name) + '"></button>'; }).join("");
    $("gThumbs").querySelectorAll(".gt-th").forEach(function (b) { b.onclick = function () { G.photoId = +b.dataset.id; recompute(); }; });
    $("gName").placeholder = presetName();
    schedulePreview();
  }
  function setSplit(pct) {
    pct = clamp(pct, 0, 100); $("gSplit").value = pct;
    $("gAfter").style.clipPath = "inset(0 0 0 " + pct + "%)"; $("gHandle").style.left = pct + "%";
  }
  function init() {
    var tgt = document.getElementById("gradeMount"); if (!tgt) return;
    $("gStrength").oninput = function () { G.strength = +this.value; $("gStrengthV").textContent = this.value + "%"; recompute(); };
    $("gWarm").oninput = function () { G.warm = +this.value; $("gWarmV").textContent = sgn(this.value); recompute(); };
    $("gTint").oninput = function () { G.tintOff = +this.value; $("gTintV").textContent = sgn(this.value); recompute(); };
    $("gSplit").oninput = function () { setSplit(+this.value); };
    var stage = $("gStage"), drag = false;
    function mv(e) { var r = stage.getBoundingClientRect(); setSplit(((e.clientX - r.left) / r.width) * 100); }
    stage.addEventListener("pointerdown", function (e) { drag = true; stage.setPointerCapture(e.pointerId); mv(e); });
    stage.addEventListener("pointermove", function (e) { if (drag) mv(e); });
    stage.addEventListener("pointerup", function () { drag = false; }); stage.addEventListener("pointercancel", function () { drag = false; });
    $("gXmp").onclick = function () { var n = presetName(); PP.download(new Blob([PP.buildXmp(G.settings, n)], { type: "application/rdf+xml" }), (PP.slug(n) || "pammy-palette-preset") + ".xmp"); PP.toast("Lightroom preset downloaded"); };
    $("gTxt").onclick = function () { var n = presetName(); PP.download(new Blob([PP.buildSheet(G.settings, n, PP.state.combined)], { type: "text/plain" }), (PP.slug(n) || "pammy-palette") + "-settings.txt"); PP.toast("Settings sheet downloaded"); };
    $("gCopy").onclick = function () { PP.copyText(PP.buildSheet(G.settings, presetName(), PP.state.combined), "Settings copied"); };
    $("gReset").onclick = function () { G.strength = 70; G.warm = 0; G.tintOff = 0; $("gStrength").value = 70; $("gWarm").value = 0; $("gTint").value = 0; $("gStrengthV").textContent = "70%"; $("gWarmV").textContent = "0"; $("gTintV").textContent = "0"; recompute(); };
    $("gName").oninput = function () { $("gName").placeholder = presetName(); };
    PP.onChange(function (st) {
      $("gradeSec").classList.toggle("hidden", !st.photos.length);
      var live = {}; st.photos.forEach(function (p) { live[p.id] = 1; }); Object.keys(srcCache).forEach(function (k) { if (!live[k]) delete srcCache[k]; });
      if (st.photos.length) recompute();
    });
    setSplit(50);
  }
  PP.gradeInit = init;
  document.addEventListener("DOMContentLoaded", init);
  if (document.readyState !== "loading") init();
})();
