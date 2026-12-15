/* Pammy Palette - colour extraction (k-means in Lab) + palette curation + friendly names */
(function () {
  var PP = (window.PP = window.PP || {});

  var NAMED = [
    ["Snow","#fbf8f5"],["Ivory","#f5efe3"],["Linen","#ede3d3"],["Oat","#d9ccb6"],["Sand","#cdb99a"],["Taupe","#a89886"],["Stone","#8d857b"],["Pebble","#b8b2aa"],["Mist","#d5d9dc"],["Silver","#c3c6c9"],["Slate","#5f6770"],["Graphite","#3b3f45"],["Charcoal","#2a2c30"],["Ink","#14161a"],["Onyx","#0c0c0e"],["Cloud","#e9ecee"],["Pearl","#ece8e6"],
    ["Blush","#f2d4cf"],["Petal","#f4c2c2"],["Rose","#e4a0a8"],["Dusty Rose","#c88a8f"],["Coral","#f08a74"],["Salmon","#f4a08a"],["Terracotta","#c46a4a"],["Brick","#9d4a3b"],["Rust","#a8532f"],["Cherry","#b2243a"],["Crimson","#8e1b2e"],["Wine","#5e1f2f"],["Burgundy","#6b1d34"],["Raspberry","#b83a64"],["Fuchsia","#c8479b"],["Mauve","#b58a9f"],["Plum","#5a2d4d"],["Orchid","#b07cc0"],
    ["Peach","#f6c4a0"],["Apricot","#f1a66d"],["Tangerine","#ee8a2c"],["Amber","#d8962b"],["Caramel","#b97a3f"],["Cinnamon","#8c5530"],["Chestnut","#6b4129"],["Mocha","#4e3629"],["Espresso","#2f211b"],["Cocoa","#7b5a4b"],["Clay","#b98b6e"],["Latte","#c9a889"],["Biscuit","#e0c3a0"],["Honey","#e3b04b"],["Mustard","#c9a227"],["Gold","#d4af37"],["Butter","#f4e3a0"],["Lemon","#f2e05c"],["Straw","#e6d58c"],
    ["Sage","#a3b09a"],["Eucalyptus","#8fa595"],["Fern","#6b8e5a"],["Moss","#6f7d3f"],["Olive","#7a7a3a"],["Pistachio","#bfd3a0"],["Mint","#bfe3d0"],["Seafoam","#9ed2c0"],["Forest","#2f4f3a"],["Pine","#1f3d34"],["Emerald","#2a8a64"],["Jade","#3a9b7a"],["Lime","#b5d33d"],["Khaki","#a39b6a"],["Lichen","#9ba58a"],["Bottle Green","#1d3b2c"],
    ["Sky","#a8d0ee"],["Powder Blue","#c3d8e8"],["Ice","#d6e8f2"],["Baby Blue","#9fc6e6"],["Cornflower","#7d9fd6"],["Azure","#3d8fd6"],["Cobalt","#2a56b0"],["Denim","#4a6a8c"],["Steel Blue","#6f8aa3"],["Navy","#1b2a4a"],["Midnight","#12192e"],["Teal","#2a7a82"],["Lagoon","#3aa3b0"],["Turquoise","#46c1c4"],["Aqua","#7fd6d6"],["Petrol","#1f4e5a"],["Dusk Blue","#5d6f8f"],["Ocean","#206a9a"],
    ["Lavender","#c9b8e0"],["Lilac","#c8a2c8"],["Periwinkle","#8e94d6"],["Violet","#7a4fb0"],["Grape","#5b3a7a"],["Amethyst","#8a62b3"],["Heather","#9a85a6"],["Mulberry","#7a3b5c"],
    ["Cream","#f7ecd0"],["Champagne","#ecd9b5"],["Buttermilk","#f6e9c9"],["Wheat","#d9bf8c"],["Driftwood","#a58d73"],["Walnut","#5a4232"],["Umber","#6e4b32"],["Sienna","#a0522d"],["Paprika","#b8432f"],["Poppy","#d9432f"],["Flamingo","#f08ca0"],["Bubblegum","#f5a9c8"],["Marigold","#f0b429"],["Sunflower","#f2c52c"],["Sunset","#f2784b"],["Seaweed","#4a5a3a"],["Shadow","#3a3532"],["Smoke","#7c7a78"],["Ash","#a9a7a4"],["Bone","#e6dccb"]
  ];
  var NAMED_COL = null;
  function nameFor(hex) {
    if (!NAMED_COL) NAMED_COL = NAMED.map(function (n) { return { n: n[0], c: chroma(n[1]) }; });
    var c = chroma(hex), best = "Colour", bd = 1e9;
    for (var i = 0; i < NAMED_COL.length; i++) {
      var d = chroma.deltaE(c, NAMED_COL[i].c);
      if (d < bd) { bd = d; best = NAMED_COL[i].n; }
    }
    return best;
  }

  // --- sRGB -> Lab (D65), fast ---
  var LIN = new Float32Array(256);
  for (var i = 0; i < 256; i++) { var c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
  function f(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
  function rgb2lab(r, g, b, out, o) {
    var R = LIN[r], G = LIN[g], B = LIN[b];
    var fx = f((R * 0.4124564 + G * 0.3575761 + B * 0.1804375) / 0.95047);
    var fy = f(R * 0.2126729 + G * 0.7151522 + B * 0.072175);
    var fz = f((R * 0.0193339 + G * 0.119192 + B * 0.9503041) / 1.08883);
    out[o] = 116 * fy - 16; out[o + 1] = 500 * (fx - fy); out[o + 2] = 200 * (fy - fz);
  }
  // ImageData -> Float32Array of Lab triples (skips transparent pixels)
  function labFromImageData(img) {
    var d = img.data, n = d.length / 4, tmp = new Float32Array(n * 3), k = 0;
    for (var p = 0; p < n; p++) {
      if (d[p * 4 + 3] < 128) continue;
      rgb2lab(d[p * 4], d[p * 4 + 1], d[p * 4 + 2], tmp, k); k += 3;
    }
    return tmp.slice(0, k);
  }
  function subsample(pts, max) {
    var n = pts.length / 3;
    if (n <= max) return pts;
    var out = new Float32Array(max * 3), step = n / max;
    for (var i = 0; i < max; i++) { var s = Math.floor(i * step) * 3; out[i * 3] = pts[s]; out[i * 3 + 1] = pts[s + 1]; out[i * 3 + 2] = pts[s + 2]; }
    return out;
  }
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; var t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function kmeans(pts, k, iters, seed) {
    var n = pts.length / 3, rng = mulberry32(seed || 7);
    if (n === 0) return [];
    k = Math.min(k, n);
    var C = new Float32Array(k * 3), dist = new Float32Array(n).fill(Infinity), s = Math.floor(rng() * n);
    C[0] = pts[s * 3]; C[1] = pts[s * 3 + 1]; C[2] = pts[s * 3 + 2];
    for (var c = 1; c < k; c++) {
      var sum = 0, px = C[(c - 1) * 3], py = C[(c - 1) * 3 + 1], pz = C[(c - 1) * 3 + 2];
      for (var i = 0; i < n; i++) {
        var dx = pts[i * 3] - px, dy = pts[i * 3 + 1] - py, dz = pts[i * 3 + 2] - pz, d = dx * dx + dy * dy + dz * dz;
        if (d < dist[i]) dist[i] = d; sum += dist[i];
      }
      var r = rng() * sum, acc = 0, pick = n - 1;
      for (var j = 0; j < n; j++) { acc += dist[j]; if (acc >= r) { pick = j; break; } }
      C[c * 3] = pts[pick * 3]; C[c * 3 + 1] = pts[pick * 3 + 1]; C[c * 3 + 2] = pts[pick * 3 + 2];
    }
    var assign = new Int32Array(n), cnt, sums;
    for (var it = 0; it < iters; it++) {
      cnt = new Float64Array(k); sums = new Float64Array(k * 3);
      for (var p = 0; p < n; p++) {
        var L = pts[p * 3], A = pts[p * 3 + 1], B = pts[p * 3 + 2], best = 0, bd = Infinity;
        for (var q = 0; q < k; q++) {
          var ex = L - C[q * 3], ey = A - C[q * 3 + 1], ez = B - C[q * 3 + 2], dd = ex * ex + ey * ey + ez * ez;
          if (dd < bd) { bd = dd; best = q; }
        }
        assign[p] = best; cnt[best]++; sums[best * 3] += L; sums[best * 3 + 1] += A; sums[best * 3 + 2] += B;
      }
      for (var m = 0; m < k; m++) if (cnt[m] > 0) { C[m * 3] = sums[m * 3] / cnt[m]; C[m * 3 + 1] = sums[m * 3 + 1] / cnt[m]; C[m * 3 + 2] = sums[m * 3 + 2] / cnt[m]; }
    }
    var out = [];
    for (var z = 0; z < k; z++) if (cnt[z] > 0) out.push({ L: C[z * 3], a: C[z * 3 + 1], b: C[z * 3 + 2], count: cnt[z] });
    return out;
  }

  function col(cl) { return chroma.lab(cl.L, cl.a, cl.b); }
  function chromaOf(cl) { return Math.sqrt(cl.a * cl.a + cl.b * cl.b); }
  function de(x, y) { return chroma.deltaE(col(x), col(y)); }

  function mergeClose(cls, thr) {
    cls = cls.slice();
    for (;;) {
      var bi = -1, bj = -1, bd = thr;
      for (var i = 0; i < cls.length; i++) for (var j = i + 1; j < cls.length; j++) {
        var d = de(cls[i], cls[j]); if (d < bd) { bd = d; bi = i; bj = j; }
      }
      if (bi < 0) break;
      var A = cls[bi], B = cls[bj], t = A.count + B.count;
      cls[bi] = { L: (A.L * A.count + B.L * B.count) / t, a: (A.a * A.count + B.a * B.count) / t, b: (A.b * A.count + B.b * B.count) / t, count: t };
      cls.splice(bj, 1);
    }
    return cls;
  }

  function score(cl, total) {
    var share = cl.count / total, C = chromaOf(cl), s = Math.pow(share, 0.6) * (1 + C / 55);
    // avoid muddy mid-grey / murky brown picks unless they dominate
    if (C < 11 && cl.L > 25 && cl.L < 68) s *= 0.6;
    var h = (Math.atan2(cl.b, cl.a) * 180) / Math.PI;
    if (h > 45 && h < 85 && C < 26 && cl.L > 22 && cl.L < 55) s *= 0.7;
    return s;
  }

  function curate(clusters, size) {
    var total = clusters.reduce(function (s, c) { return s + c.count; }, 0);
    var merged = mergeClose(clusters, 8);
    merged.forEach(function (c) { c.score = score(c, total); c.share = c.count / total; });
    var cand = merged.filter(function (c) { return c.share >= 0.004; });
    if (!cand.length) cand = merged;
    cand.sort(function (x, y) { return y.score - x.score; });
    var picked = [];
    [16, 12, 8, 4, 0].forEach(function (thr) {
      cand.forEach(function (c) {
        if (picked.length >= size || picked.indexOf(c) >= 0) return;
        if (picked.every(function (p) { return de(p, c) >= thr; })) picked.push(c);
      });
    });
    var dom = picked.slice().sort(function (x, y) { return y.share - x.share; })[0] || { a: 4, b: 8 };
    function replaceWeakest(newC, protect) {
      var idx = -1, ws = Infinity;
      picked.forEach(function (p, i) { if (p !== protect && p.score < ws) { ws = p.score; idx = i; } });
      if (idx >= 0 && picked.length >= size) picked[idx] = newC; else picked.push(newC);
    }
    var maxL = Math.max.apply(null, picked.map(function (p) { return p.L; }));
    if (maxL < 78) {
      var lc = merged.filter(function (m) { return picked.indexOf(m) < 0 && m.L >= 74 && m.share >= 0.004; }).sort(function (x, y) { return y.L - x.L; })[0];
      var lightest = picked.slice().sort(function (x, y) { return y.L - x.L; })[0];
      replaceWeakest(lc || { L: 93, a: dom.a * 0.14, b: dom.b * 0.14, count: 1, score: 0.01, share: 0.01, synth: true }, lightest);
    }
    var minL = Math.min.apply(null, picked.map(function (p) { return p.L; }));
    if (minL > 30) {
      var dc = merged.filter(function (m) { return picked.indexOf(m) < 0 && m.L <= 26 && m.share >= 0.004; }).sort(function (x, y) { return x.L - y.L; })[0];
      var darkest = picked.slice().sort(function (x, y) { return x.L - y.L; })[0];
      var lightestNow = picked.slice().sort(function (x, y) { return y.L - x.L; })[0];
      var dk = dc || { L: 17, a: dom.a * 0.2, b: dom.b * 0.2, count: 1, score: 0.01, share: 0.01, synth: true };
      var idx = -1, ws = Infinity;
      picked.forEach(function (p, i) { if (p !== lightestNow && p !== darkest && p.score < ws) { ws = p.score; idx = i; } });
      if (idx >= 0 && picked.length >= size) picked[idx] = dk; else if (picked.length < size) picked.push(dk); else picked[picked.indexOf(darkest)] = dk;
    }
    picked.sort(function (x, y) { return y.L - x.L; });
    var out = picked.map(function (p) {
      var c = col(p), rgb = c.rgb(), hex = c.hex();
      return { hex: hex, rgb: rgb, name: nameFor(hex), L: p.L, share: p.share || 0 };
    });
    // unique names
    var seen = {};
    out.forEach(function (o, i) {
      if (seen[o.name]) {
        var prev = seen[o.name];
        o.name = (o.L < prev.L ? "Deep " : "Soft ") + o.name;
      } else seen[o.name] = o;
    });
    return out;
  }

  PP.palette = {
    labFromImageData: labFromImageData,
    subsample: subsample,
    fromLab: function (pts, size) {
      var cl = kmeans(pts, Math.max(10, size * 2 + 2), 12, 11);
      return curate(cl, size);
    },
    fromHexes: function (hexes) {
      return hexes.map(function (h) { var c = chroma(h); return { hex: c.hex(), rgb: c.rgb(), name: nameFor(c.hex()), L: c.lab()[0] }; })
        .map(function (o, i, a) { return o; });
    },
    nameFor: nameFor
  };
})();
