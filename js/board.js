/* Pammy Palette - mood board renderer (canvas). Three templates. */
(function () {
  var PP = (window.PP = window.PP || {});
  var CREAM = "#faf6f0", INK = "#3a2f2a", MUTED = "#8a7b72", ACCENT = "#a4573f", LINE = "#e4d9cc";
  var SERIF = '"Cormorant Garamond", Georgia, "Times New Roman", serif';
  var SANS = 'Jost, "Helvetica Neue", Arial, sans-serif';

  PP.TEMPLATES = [
    { id: "editorial", name: "Editorial", desc: "Photo collage above a palette strip", w: 1600, h: 2263, max: 5 },
    { id: "gallery", name: "Gallery", desc: "Landscape board with a palette sidebar", w: 2263, h: 1600, max: 4 },
    { id: "swatch", name: "Swatch story", desc: "Big colour cards, photos in a row", w: 1600, h: 2263, max: 4 }
  ];

  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function cover(ctx, img, x, y, w, h, r) {
    ctx.save(); rr(ctx, x, y, w, h, r || 0); ctx.clip();
    var iw = img.width, ih = img.height, s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); ctx.restore();
  }
  function setFont(ctx, weight, size, family, style) { ctx.font = (style ? style + " " : "") + weight + " " + size + "px " + family; }
  function ls(ctx, px) { if ("letterSpacing" in ctx) ctx.letterSpacing = px + "px"; }
  function fitFont(ctx, text, weight, size, family, maxW, style, min) {
    var s = size; setFont(ctx, weight, s, family, style);
    while (ctx.measureText(text).width > maxW && s > (min || 12)) { s -= 2; setFont(ctx, weight, s, family, style); }
    return s;
  }
  function wrapLines(ctx, text, maxW, maxLines) {
    var words = text.split(/\s+/), lines = [], cur = "";
    words.forEach(function (w) {
      var t = cur ? cur + " " + w : w;
      if (ctx.measureText(t).width <= maxW || !cur) cur = t; else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "") + "…"; }
    return lines;
  }
  function textOn(hex) { return chroma.contrast(hex, "#ffffff") >= chroma.contrast(hex, "#1c1613") ? "#ffffff" : "#1c1613"; }

  function collage(n, x, y, w, h, g) {
    var R = [];
    if (n <= 0) return R;
    if (n === 1) R.push([x, y, w, h]);
    else if (n === 2) { var hw = (w - g) / 2; R.push([x, y, hw, h], [x + hw + g, y, hw, h]); }
    else if (n === 3) { var lw = Math.round((w - g) * 0.6), rw = w - g - lw, hh = (h - g) / 2; R.push([x, y, lw, h], [x + lw + g, y, rw, hh], [x + lw + g, y + hh + g, rw, hh]); }
    else if (n === 4) { var cw = (w - g) / 2, ch = (h - g) / 2; R.push([x, y, cw, ch], [x + cw + g, y, cw, ch], [x, y + ch + g, cw, ch], [x + cw + g, y + ch + g, cw, ch]); }
    else {
      var th = Math.round((h - g) * 0.56), bh = h - g - th, w1 = Math.round((w - g) * 0.6), w2 = w - g - w1;
      R.push([x, y, w1, th], [x + w1 + g, y, w2, th]);
      var m = Math.min(n, 6) - 2, bw = (w - g * (m - 1)) / m;
      for (var i = 0; i < m; i++) R.push([x + i * (bw + g), y + th + g, bw, bh]);
    }
    return R;
  }

  function dateLabel() { return new Date().toLocaleDateString("en-AU", { month: "long", year: "numeric" }).toUpperCase(); }

  function brandRow(ctx, W, M, y, right, ink) {
    ctx.save(); ctx.textBaseline = "alphabetic";
    setFont(ctx, 500, 26, SANS); ls(ctx, 8); ctx.fillStyle = ink || ACCENT; ctx.textAlign = "left"; ctx.fillText("PAMMY STUDIOS", M, y);
    ctx.fillStyle = MUTED; ctx.textAlign = "right"; setFont(ctx, 400, 22, SANS); ls(ctx, 6); ctx.fillText(right || "COLOUR PALETTE", W - M, y);
    ctx.restore();
  }
  function footer(ctx, W, H, M, ink, line) {
    ctx.save();
    ctx.strokeStyle = line || LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, H - 118); ctx.lineTo(W - M, H - 118); ctx.stroke();
    ctx.fillStyle = ink || INK; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ls(ctx, 0);
    setFont(ctx, 500, 40, SERIF, "italic"); ctx.fillText("Pammy Studios", M, H - 50);
    ctx.textAlign = "right"; ctx.fillStyle = MUTED; setFont(ctx, 400, 21, SANS); ls(ctx, 6); ctx.fillText("PHOTOGRAPHY  ·  SYDNEY", W - M, H - 56);
    ctx.restore();
  }
  function titleBlock(ctx, o, x, y, maxW, size, ink) {
    var title = (o.title || "").trim() || "Colour Story";
    ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ls(ctx, 0); ctx.fillStyle = ink || INK;
    var s = fitFont(ctx, title, 500, size, SERIF, maxW, "", 56);
    var lines = [title];
    if (ctx.measureText(title).width > maxW) lines = wrapLines(ctx, title, maxW, 2);
    lines.forEach(function (ln, i) { ctx.fillText(ln, x, y + i * s * 1.05); });
    var yy = y + (lines.length - 1) * s * 1.05;
    ctx.restore();
    return yy;
  }
  function clientLine(ctx, o, x, y, W, M, ink) {
    ctx.save(); ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ls(ctx, 0); ctx.fillStyle = ink || ACCENT;
    var c = (o.client || "").trim();
    if (c) { setFont(ctx, 500, 44, SERIF, "italic"); ctx.fillText("Prepared for " + c, x, y); }
    ctx.restore();
  }

  function drawEditorial(ctx, o, W, H) {
    var M = 100, pal = o.palette, n = pal.length;
    ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H);
    brandRow(ctx, W, M, 128);
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, 162); ctx.lineTo(W - M, 162); ctx.stroke();
    var by = titleBlock(ctx, o, M, 320, W - 2 * M, 132);
    clientLine(ctx, o, M, by + 70, W, M);
    ctx.save(); ctx.textAlign = "right"; setFont(ctx, 400, 22, SANS); ls(ctx, 6); ctx.fillStyle = MUTED; ctx.fillText(dateLabel(), W - M, by + 68); ctx.restore();
    var top = by + 120, bottom = 1500;
    var rects = collage(o.photos.length, M, top, W - 2 * M, bottom - top, 18);
    rects.forEach(function (r, i) { cover(ctx, o.photos[i], r[0], r[1], r[2], r[3], 6); });
    // palette strip
    var py = 1560;
    ctx.save(); ctx.textBaseline = "alphabetic"; ctx.fillStyle = ACCENT; setFont(ctx, 500, 22, SANS); ls(ctx, 8); ctx.fillText("THE PALETTE", M, py); ctx.restore();
    var g = 12, sw = (W - 2 * M - g * (n - 1)) / n, sy = py + 28, sh = 270;
    pal.forEach(function (p, i) {
      var x = M + i * (sw + g);
      ctx.fillStyle = p.hex; rr(ctx, x, sy, sw, sh, 8); ctx.fill();
      if (chroma.contrast(p.hex, CREAM) < 1.35) { ctx.strokeStyle = LINE; ctx.lineWidth = 2; rr(ctx, x, sy, sw, sh, 8); ctx.stroke(); }
      ctx.save(); ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ls(ctx, 0);
      ctx.fillStyle = INK; fitFont(ctx, p.name, 500, 34, SERIF, sw - 6, "italic", 18); ctx.fillText(p.name, x + 2, sy + sh + 52);
      setFont(ctx, 500, 25, SANS); ls(ctx, 1); ctx.fillStyle = INK; ctx.fillText(p.hex.toUpperCase(), x + 2, sy + sh + 92);
      ctx.fillStyle = MUTED; fitFont(ctx, p.rgb.join(", "), 400, 21, SANS, sw - 4, "", 12); ctx.fillText(p.rgb.join(", "), x + 2, sy + sh + 126);
      ctx.restore();
    });
    footer(ctx, W, H, M);
  }

  function drawGallery(ctx, o, W, H) {
    var M = 90, pal = o.palette, n = pal.length, barH = 150;
    ctx.fillStyle = CREAM; ctx.fillRect(0, 0, W, H);
    brandRow(ctx, W, M, 120);
    ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, 152); ctx.lineTo(W - M, 152); ctx.stroke();
    var by = titleBlock(ctx, o, M, 290, 1480, 120);
    clientLine(ctx, o, M, by + 66, W, M);
    var top = by + 112, bottom = H - barH - 70;
    var cw = 1480;
    var rects = collage(o.photos.length, M, top, cw, bottom - top, 16);
    rects.forEach(function (r, i) { cover(ctx, o.photos[i], r[0], r[1], r[2], r[3], 6); });
    // sidebar
    var sx = M + cw + 70, sw = W - M - sx;
    ctx.save(); ctx.textBaseline = "alphabetic"; ctx.fillStyle = ACCENT; setFont(ctx, 500, 22, SANS); ls(ctx, 8); ctx.fillText("THE PALETTE", sx, top + 20);
    var rowH = Math.min(112, (bottom - top - 50) / n);
    pal.forEach(function (p, i) {
      var cy = top + 50 + i * rowH + rowH / 2, rad = Math.min(36, rowH / 2 - 6);
      ctx.fillStyle = p.hex; ctx.beginPath(); ctx.arc(sx + rad, cy, rad, 0, Math.PI * 2); ctx.fill();
      if (chroma.contrast(p.hex, CREAM) < 1.35) { ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.stroke(); }
      var tx = sx + rad * 2 + 22; ctx.textAlign = "left"; ls(ctx, 0); ctx.fillStyle = INK;
      fitFont(ctx, p.name, 500, 34, SERIF, sw - rad * 2 - 22, "italic", 18); ctx.fillText(p.name, tx, cy - 4);
      setFont(ctx, 500, 22, SANS); ls(ctx, 1); ctx.fillStyle = MUTED; ctx.fillText(p.hex.toUpperCase() + "   " + p.rgb.join(", "), tx, cy + 28);
    });
    ctx.restore();
    // bottom colour bar
    var bw = W / n;
    pal.forEach(function (p, i) {
      ctx.fillStyle = p.hex; ctx.fillRect(Math.round(i * bw), H - barH, Math.ceil(bw), barH);
      ctx.save(); ctx.fillStyle = textOn(p.hex); ctx.globalAlpha = 0.9; ctx.textAlign = "center"; setFont(ctx, 500, 24, SANS); ls(ctx, 2); ctx.fillText(p.hex.toUpperCase(), i * bw + bw / 2, H - barH / 2 + 8); ctx.restore();
    });
    ctx.save(); ctx.textAlign = "left"; ctx.fillStyle = INK; ls(ctx, 0); setFont(ctx, 500, 36, SERIF, "italic"); ctx.fillText("Pammy Studios", M, H - barH - 26);
    ctx.textAlign = "right"; ctx.fillStyle = MUTED; setFont(ctx, 400, 20, SANS); ls(ctx, 6); ctx.fillText("PHOTOGRAPHY  ·  SYDNEY", W - M, H - barH - 28); ctx.restore();
  }

  function drawSwatch(ctx, o, W, H) {
    var M = 100, pal = o.palette, n = pal.length;
    var lightest = pal.slice().sort(function (a, b) { return b.L - a.L; })[0];
    var darkest = pal.slice().sort(function (a, b) { return a.L - b.L; })[0];
    var bg = chroma.mix(CREAM, lightest.hex, 0.55, "lab").hex();
    var ink = chroma.mix(darkest.hex, "#1c1613", 0.55, "lab").hex();
    var line = chroma.mix(bg, ink, 0.18, "lab").hex();
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    brandRow(ctx, W, M, 128, null, ink);
    ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, 162); ctx.lineTo(W - M, 162); ctx.stroke();
    var by = titleBlock(ctx, o, M, 320, W - 2 * M, 132, ink);
    clientLine(ctx, o, M, by + 70, W, M, ink);
    var top = by + 120, hasPh = o.photos.length > 0;
    var phH = hasPh ? 330 : 0, bottom = H - 190 - (hasPh ? phH + 50 : 0);
    var cols = 2, rows = Math.ceil(n / cols), g = 22, cw = (W - 2 * M - g) / cols, chh = (bottom - top - g * (rows - 1)) / rows;
    pal.forEach(function (p, i) {
      var r = Math.floor(i / cols), c = i % cols, x = M + c * (cw + g), y = top + r * (chh + g);
      if (n % 2 === 1 && i === n - 1) { cw = W - 2 * M; }
      ctx.fillStyle = p.hex; rr(ctx, x, y, cw, chh, 10); ctx.fill();
      var t = textOn(p.hex);
      ctx.save(); ctx.fillStyle = t; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ls(ctx, 0);
      fitFont(ctx, p.name, 500, 50, SERIF, cw - 60, "italic", 22); ctx.fillText(p.name, x + 32, y + chh - 82);
      setFont(ctx, 500, 28, SANS); ls(ctx, 2); ctx.fillText(p.hex.toUpperCase(), x + 32, y + chh - 42);
      ctx.globalAlpha = 0.8; setFont(ctx, 400, 22, SANS); ls(ctx, 1); ctx.textAlign = "right"; ctx.fillText("RGB " + p.rgb.join(", "), x + cw - 32, y + chh - 42);
      ctx.restore();
      if (n % 2 === 1 && i === n - 1) cw = (W - 2 * M - g) / cols;
    });
    if (hasPh) {
      var k = Math.min(o.photos.length, 4), pg = 18, pw = (W - 2 * M - pg * (k - 1)) / k, py = bottom + 50;
      for (var i = 0; i < k; i++) cover(ctx, o.photos[i], M + i * (pw + pg), py, pw, phH, 6);
    }
    footer(ctx, W, H, M, ink, line);
  }

  PP.renderBoard = async function (canvas, o) {
    var tpl = PP.TEMPLATES.filter(function (t) { return t.id === o.tpl; })[0] || PP.TEMPLATES[0];
    var photos = (o.photos || []).slice(0, tpl.max);
    var id = tpl.id;
    if (!photos.length) { id = "swatch"; tpl = PP.TEMPLATES[2]; }
    try {
      await Promise.all([
        document.fonts.load('500 40px "Cormorant Garamond"'), document.fonts.load('italic 500 40px "Cormorant Garamond"'),
        document.fonts.load('400 22px Jost'), document.fonts.load('500 22px Jost')
      ]);
    } catch (e) {}
    canvas.width = tpl.w; canvas.height = tpl.h;
    var ctx = canvas.getContext("2d");
    ctx.textBaseline = "alphabetic"; ctx.textAlign = "left"; ls(ctx, 0);
    var oo = { title: o.title, client: o.client, palette: o.palette, photos: photos };
    if (id === "gallery") drawGallery(ctx, oo, tpl.w, tpl.h);
    else if (id === "swatch") drawSwatch(ctx, oo, tpl.w, tpl.h);
    else drawEditorial(ctx, oo, tpl.w, tpl.h);
    return canvas;
  };
})();
