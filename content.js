(() => {
  if (window.__keylightLoaded) return;
  window.__keylightLoaded = true;

  // ---------- settings ----------
  // Density slider (Light / Medium / Heavy) shifts the model's saved threshold by these amounts.
  const OFFSETS = [0.12, 0, -0.12];
  // 0 = neural network only. Try 0.2 to 0.4 to also favour words that repeat on the page
  // or appear in headings (helps the model find the page topic).
  const PAGE_WEIGHT = 0;
  // true = log hash values to the page console so you can compare them with the notebook.
  const DEBUG = false;

  const SKIP =
    'nav, footer, aside, form, script, style, noscript, code, pre, button, select, textarea, [contenteditable], [aria-hidden="true"]';
  const TOKEN_RE = /[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu;
  const SENT_RE = /[^.!?\n]+(?:[.!?]+['\u201d\u2019)\]]*|$)\s*/g;

  let on = false;

  // ---------- model loading (only when the person clicks) ----------
  let modelPromise = null;

  function loadModel() {
    if (!modelPromise) {
      modelPromise = fetch(chrome.runtime.getURL('model.json'))
        .then((r) => {
          if (!r.ok) throw new Error('model.json is missing from the extension folder');
          return r.json();
        })
        .then(buildModel)
        .catch((e) => {
          modelPromise = null;
          throw e;
        });
    }
    return modelPromise;
  }

  function buildModel(j) {
    const bin = atob(j.emb_int8_b64);
    const emb = new Int8Array(bin.length);
    for (let i = 0; i < bin.length; i++) emb[i] = bin.charCodeAt(i); // wraps 0..255 to int8
    const layers = j.layers.map((L) => ({
      out: L.b.length,
      inn: L.W[0].length,
      W: Float32Array.from(L.W.flat()),
      b: Float32Array.from(L.b),
    }));
    const M = {
      buckets: j.buckets, dim: j.dim, nf: j.nf, scale: j.scale,
      emb, layers, thr: j.threshold, stop: new Set(j.stop), cache: new Map(),
    };
    if (DEBUG) {
      console.log('KeyLight hashes', ['<s>', '</s>', 'Wii', 'music', '2019'].map((w) => hid(M, w)), 'threshold', M.thr);
    }
    return M;
  }

  // ---------- features (must match the Python notebook exactly) ----------
  const encoder = new TextEncoder();

  function fnv1a(s) {
    let h = 0x811c9dc5;
    for (const b of encoder.encode(s)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
    return h >>> 0;
  }

  function norm(w) {
    w = w.toLowerCase().replace(/\u2019/g, "'");
    return /\p{Nd}/u.test(w) ? '<num>' : w;
  }

  function hid(M, w) {
    let h = M.cache.get(w);
    if (h === undefined) {
      h = fnv1a(norm(w)) % M.buckets;
      M.cache.set(w, h);
    }
    return h;
  }

  function shape(M, w, i) {
    return [
      /^\p{Lu}/u.test(w) && i > 0 ? 1 : 0,
      /\p{Nd}/u.test(w) ? 1 : 0,
      M.stop.has(norm(w)) ? 1 : 0,
      Math.min([...w].length, 12) / 12,
      i === 0 ? 1 : 0,
    ];
  }

  function putEmb(M, x, off, h) {
    const base = h * M.dim;
    for (let k = 0; k < M.dim; k++) x[off + k] = M.emb[base + k] * M.scale;
  }

  function logit(M, x) {
    let a = x;
    for (let li = 0; li < M.layers.length; li++) {
      const L = M.layers[li];
      const y = new Float32Array(L.out);
      for (let o = 0; o < L.out; o++) {
        let s = L.b[o];
        const off = o * L.inn;
        for (let i = 0; i < L.inn; i++) s += L.W[off + i] * a[i];
        y[o] = li < M.layers.length - 1 ? (s > 0 ? s : 0) : s;
      }
      a = y;
    }
    return a[0];
  }

  // One sentence, left to right, feeding the model its own previous decision.
  function runSentence(M, words, thr, boost) {
    const n = words.length, D = M.dim;
    const ids = [hid(M, '<s>'), ...words.map((w) => hid(M, w)), hid(M, '</s>')];
    const x = new Float32Array(3 * D + 1 + M.nf);
    const out = new Array(n).fill(0);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      putEmb(M, x, 0, ids[i]);
      putEmb(M, x, D, ids[i + 1]);
      putEmb(M, x, 2 * D, ids[i + 2]);
      x[3 * D] = prev;
      const f = shape(M, words[i], i);
      for (let k = 0; k < M.nf; k++) x[3 * D + 1 + k] = f[k];
      let p = 1 / (1 + Math.exp(-logit(M, x)));
      if (boost) p += boost(words[i]);
      prev = p > thr ? 1 : 0;
      out[i] = prev;
    }
    return out;
  }

  // ---------- optional page-level boost ----------
  function makePageBoost(M, blocks) {
    const freq = new Map(), head = new Set();
    const lowerOf = (w) => w.toLowerCase().replace(/\u2019/g, "'");
    const key = (lw) => {
      lw = lw.replace(/'s$/, '');
      return lw.length > 4 && lw.endsWith('s') && !lw.endsWith('ss') ? lw.slice(0, -1) : lw;
    };
    const isContent = (lw) => lw.length >= 4 && !M.stop.has(lw) && !/\p{Nd}/u.test(lw);
    for (const b of blocks) {
      for (const m of b.text.matchAll(TOKEN_RE)) {
        const lw = lowerOf(m[0]);
        if (!isContent(lw)) continue;
        const k = key(lw);
        freq.set(k, (freq.get(k) || 0) + 1);
        if (b.heading) head.add(k);
      }
    }
    return (w) => {
      const lw = lowerOf(w);
      if (!isContent(lw)) return 0;
      const k = key(lw);
      let s = Math.min(1, Math.log(1 + (freq.get(k) || 0)) / Math.log(9));
      if (head.has(k)) s = Math.min(1, s + 0.3);
      return PAGE_WEIGHT * s;
    };
  }

  // ---------- collect readable blocks ----------
  function collectBlocks() {
    let root = document.querySelector('article, main, [role="main"]') || document.body;
    if ((root.innerText || '').length < 600) root = document.body;

    const blocks = [];
    const sel = 'p, li, blockquote, dd, figcaption, h1, h2, h3, h4';
    root.querySelectorAll(sel).forEach((el) => {
      if (el.closest(SKIP)) return;
      if (el.querySelector('p, li, blockquote, dd, h1, h2, h3, h4')) return;
      if (!el.getClientRects().length) return;

      const heading = /^H[1-4]$/.test(el.tagName);
      const nodes = [];
      let text = '';
      const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) =>
          n.parentElement && n.parentElement.closest(SKIP + ', mark.sl-mark')
            ? NodeFilter.FILTER_REJECT
            : NodeFilter.FILTER_ACCEPT,
      });
      let n;
      while ((n = tw.nextNode())) {
        const start = text.length;
        text += n.nodeValue;
        nodes.push({ node: n, start, end: text.length });
      }

      const t = text.trim();
      if (heading ? t.length < 3 : t.length < 40) return;

      if (!heading) {
        let linkLen = 0;
        el.querySelectorAll('a').forEach((a) => (linkLen += a.textContent.length));
        if (linkLen > 0.6 * t.length) return; // menus / link lists
      }
      blocks.push({ el, nodes, text, heading });
    });
    return blocks;
  }

  // ---------- run the model over the page ----------
  async function analyze(level) {
    const M = await loadModel();
    const blocks = collectBlocks();
    const boost = PAGE_WEIGHT > 0 ? makePageBoost(M, blocks) : null;
    const thr = Math.min(0.95, Math.max(0.05, M.thr + (OFFSETS[level - 1] ?? 0)));

    let count = 0;
    for (const b of blocks) {
      if (b.heading) continue;
      const ranges = [];
      for (const sm of b.text.matchAll(SENT_RE)) {
        const s = sm.index;
        const toks = [];
        for (const tm of sm[0].matchAll(TOKEN_RE)) {
          const start = s + tm.index;
          const end = start + tm[0].length;
          // skip citation markers like [141]
          if (b.text[start - 1] === '[' && b.text[end] === ']' && /^\d+$/.test(tm[0])) continue;
          toks.push({ w: tm[0], start, end });
        }
        if (toks.length < 3) continue;
        const flags = runSentence(M, toks.map((t) => t.w), thr, boost);
        toks.forEach((t, i) => {
          if (flags[i]) ranges.push([t.start, t.end]);
        });
      }
      if (!ranges.length) continue;

      // join neighbouring highlighted words into one phrase
      const merged = [];
      for (const r of ranges) {
        const last = merged[merged.length - 1];
        if (last && b.text.slice(last[1], r[0]).trim() === '') last[1] = r[1];
        else merged.push([r[0], r[1]]);
      }
      for (const nd of b.nodes) count += wrapInNode(nd, merged);
    }
    return count;
  }

  function wrapInNode(n, ranges) {
    const parts = [];
    for (const [s, e] of ranges) {
      const a = Math.max(s, n.start);
      const z = Math.min(e, n.end);
      if (a < z) parts.push([a - n.start, z - n.start]);
    }
    if (!parts.length) return 0;
    const txt = n.node.nodeValue;
    const frag = document.createDocumentFragment();
    let pos = 0;
    for (const [a, z] of parts) {
      if (a > pos) frag.append(txt.slice(pos, a));
      const m = document.createElement('mark');
      m.className = 'sl-mark';
      m.textContent = txt.slice(a, z);
      frag.append(m);
      pos = z;
    }
    if (pos < txt.length) frag.append(txt.slice(pos));
    n.node.replaceWith(frag);
    return parts.length;
  }

  function clear() {
    const parents = new Set();
    document.querySelectorAll('mark.sl-mark').forEach((m) => {
      parents.add(m.parentNode);
      m.replaceWith(document.createTextNode(m.textContent));
    });
    parents.forEach((p) => p && p.normalize());
    on = false;
  }

  async function apply(level) {
    clear();
    const count = await analyze(level);
    on = count > 0;
    return count;
  }

  const marks = () => document.querySelectorAll('mark.sl-mark').length;

  // ---------- messaging + shortcut ----------
  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg.type === 'kl-apply') {
      apply(msg.level)
        .then(() => sendResponse({ on, count: marks() }))
        .catch((e) => sendResponse({ on: false, count: 0, error: String(e.message || e) }));
      return true; // async response
    }
    if (msg.type === 'kl-clear') {
      clear();
      sendResponse({ on: false, count: 0 });
    } else if (msg.type === 'kl-status') {
      sendResponse({ on, count: marks() });
    }
  });

  // Alt+H toggles on the page
  document.addEventListener('keydown', (e) => {
    if (e.altKey && e.code === 'KeyH' && !e.ctrlKey && !e.metaKey) {
      if (on) return clear();
      chrome.storage.local.get({ level: 2 }, ({ level }) =>
        apply(level).catch((err) => console.warn('KeyLight:', err))
      );
    }
  });
})();
