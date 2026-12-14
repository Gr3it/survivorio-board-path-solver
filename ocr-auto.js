// Automatic board reading: no per-event colors needed.
//
// Grid: finds the 8 vertical + 10 horizontal dark lines between tiles,
// learning the line color from the screenshot itself.
// Chests: a chest is semi-transparent, so the sampled color is
//   BG_WEIGHT * emptyTile + (1 - BG_WEIGHT) * CHEST[type]
// The empty-tile color is measured on each screenshot, so the references
// adapt to the event / party mode automatically.
// Glow: the 4 cells around the player are blended toward GLOW_COLOR with an
// intensity estimated per screenshot.

const AUTO_BG_WEIGHT = 0.613;
const AUTO_CHEST = {
  red: [183, 77, 20],
  purple: [161, 75, 114],
  green: [78, 136, 84], // blue/grey chest (kept as "green" for the rest of the code)
};
const AUTO_GLOW_COLOR = [144, 253, 0];

function autoDist(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function autoMedian(arr) {
  arr.sort((x, y) => x - y);
  return arr[arr.length >> 1];
}

function autoIsAroundCenter(row, col) {
  return (
    (row == 3 && col == 3) ||
    (row == 5 && col == 3) ||
    (row == 4 && col == 2) ||
    (row == 4 && col == 4)
  );
}

// src: cv.Mat RGBA (from cv.imread)
function findBoardCoordinatesAuto(src) {
  const W = src.cols, H = src.rows, D = src.data;
  const lum = (x, y) => {
    const i = 4 * (y * W + x);
    return 0.299 * D[i] + 0.587 * D[i + 1] + 0.114 * D[i + 2];
  };

  // local minima of a profile, deeper than thr compared to +-k px
  const dips = (p, k = Math.max(10, Math.round(W / 60)), thr = 15) => {
    const out = [];
    for (let i = k; i < p.length - k; i++) {
      const depth = Math.min(p[i - k], p[i + k]) - p[i];
      let isMin = true;
      for (let j = i - 3; j <= i + 3; j++) if (p[j] < p[i]) isMin = false;
      if (!isMin || depth <= thr) continue;
      const last = out[out.length - 1];
      if (last && i - last.i < k) {
        if (depth > last.depth) out[out.length - 1] = { i, depth };
        continue;
      }
      out.push({ i, depth });
    }
    return out;
  };

  // best set of n roughly evenly spaced candidates (highest total score)
  const evenRun = (cands, n, smin = 20, smax = 1e9, tol = 0.08) => {
    let best = null;
    for (let a = 0; a < cands.length; a++)
      for (let b = a + 1; b < cands.length; b++) {
        const s = (cands[b].i - cands[a].i) / (n - 1);
        if (s < smin || s > smax) continue;
        const pts = [];
        let score = 0, ok = true;
        for (let j = 0; j < n; j++) {
          const want = cands[a].i + j * s;
          let hit = null;
          for (const v of cands)
            if (Math.abs(v.i - want) <= tol * s && (!hit || v.depth > hit.depth)) hit = v;
          if (!hit) { ok = false; break; }
          pts.push(hit);
          score += hit.depth;
        }
        if (ok && (!best || score > best.score)) best = { pts, score, s };
      }
    return best;
  };

  // runs of a fraction profile above thr -> line groups
  const groups = (p, thr = 0.4) => {
    const g = [];
    let s = -1;
    for (let i = 0; i <= p.length; i++) {
      const on = i < p.length && p[i] > thr;
      if (on && s < 0) s = i;
      if (!on && s >= 0) {
        let sum = 0;
        for (let j = s; j < i; j++) sum += p[j];
        g.push({ i: (s + i - 1) / 2, start: s, end: i - 1, depth: sum });
        s = -1;
      }
    }
    return g;
  };

  const fail = { isValid: false, point1: null, point2: null, ratio: NaN };

  // 1) rough columns: dark vertical lines in the middle band
  const y0 = Math.round(H * 0.3), y1 = Math.round(H * 0.7);
  const cp = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    const v = [];
    for (let y = y0; y < y1; y += 2) v.push(lum(x, y));
    cp[x] = autoMedian(v);
  }
  const c1 = evenRun(dips(cp), 8);
  if (!c1) return { ...fail, stage: "columns", colDips: dips(cp).map((d) => d.i) };

  // 2) learn the line color from those columns
  const R = [], G = [], B = [];
  for (const c of c1.pts)
    for (let y = y0; y < y1; y += 3) {
      const i = 4 * (y * W + c.i);
      R.push(D[i]); G.push(D[i + 1]); B.push(D[i + 2]);
    }
  const gap = [autoMedian(R), autoMedian(G), autoMedian(B)];
  const isGap = (x, y) => {
    const i = 4 * (y * W + x);
    return Math.hypot(D[i] - gap[0], D[i + 1] - gap[1], D[i + 2] - gap[2]) < 30;
  };

  // 3) rows: horizontal lines mostly made of the line color
  const xa = c1.pts[0].i, xb = c1.pts[7].i;
  const rp = new Float32Array(H);
  for (let y = 0; y < H; y++) {
    let n = 0, t = 0;
    for (let x = xa; x <= xb; x += 2) { t++; if (isGap(x, y)) n++; }
    rp[y] = n / t;
  }
  const rows = evenRun(groups(rp), 10, c1.s * 0.95, c1.s * 1.15);
  if (!rows) return { ...fail, stage: "rows", gap, rough: c1.pts.map((d) => d.i), rowGroups: groups(rp).map((g) => g.start + "-" + g.end) };

  // 4) refine columns inside the board rows
  const ya = rows.pts[0].start, yb = rows.pts[9].end;
  const cpf = new Float32Array(W);
  for (let x = 0; x < W; x++) {
    let n = 0, t = 0;
    for (let y = ya; y <= yb; y += 2) { t++; if (isGap(x, y)) n++; }
    cpf[x] = n / t;
  }
  const cols = evenRun(groups(cpf), 8, c1.s * 0.9, c1.s * 1.1);
  if (!cols) return { ...fail, stage: "cols refine", gap, colGroups: groups(cpf).map((g) => g.start + "-" + g.end) };

  const P1x = cols.pts[0].start, P2x = cols.pts[7].end;
  const P1y = rows.pts[0].start, P2y = rows.pts[9].end;
  const ratio = (P2x - P1x) / (P2y - P1y);
  return {
    P1x, P1y, P2x, P2y,
    point1: new cv.Point(P1x, P1y),
    point2: new cv.Point(P2x, P2y),
    ratio,
    isValid: Math.abs(ratio - 0.749) <= 0.1,
    gapColor: gap,
  };
}

// Returns { labels: 9x7 array of "red"|"purple"|"green"|"empty" (null at the
// player cell), emptyColor, glow }
function readBoardAuto(src, board) {
  const W = src.cols, D = src.data;
  const cellWidth = (board.P2x - board.P1x) / 7;
  const cellHeight = (board.P2y - board.P1y) / 9;

  const cells = [];
  for (let row = 0; row < 9; row++)
    for (let col = 0; col < 7; col++) {
      if (row == 4 && col == 3) continue;
      const x0 = Math.trunc(board.P1x + col * cellWidth + cellWidth * 0.2);
      const y0 = Math.trunc(board.P1y + row * cellHeight + cellHeight * 0.3);
      const w = Math.trunc(cellWidth * 0.6), h = Math.trunc(cellHeight * 0.4);
      const s = [0, 0, 0];
      for (let y = y0; y < y0 + h; y++)
        for (let x = x0; x < x0 + w; x++) {
          const i = 4 * (y * W + x);
          s[0] += D[i]; s[1] += D[i + 1]; s[2] += D[i + 2];
        }
      cells.push({ row, col, mean: s.map((v) => v / (w * h)), glow: autoIsAroundCenter(row, col) });
    }

  // empty tile color: brightest plain cell, then median of the cells close to it
  const plain = cells.filter((c) => !c.glow);
  const bright = (c) => c.mean[0] + c.mean[1] + c.mean[2];
  const top = plain.reduce((a, b) => (bright(b) > bright(a) ? b : a));
  const near = plain.filter((c) => autoDist(c.mean, top.mean) < 15);
  const empty = [0, 1, 2].map((i) => autoMedian(near.map((c) => c.mean[i])));

  const refs = { empty };
  for (const [k, v] of Object.entries(AUTO_CHEST))
    refs[k] = v.map((x, i) => AUTO_BG_WEIGHT * empty[i] + (1 - AUTO_BG_WEIGHT) * x);

  const labels = Array.from({ length: 9 }, () => Array(7).fill(null));

  for (const c of plain) {
    let best = null, bd = Infinity;
    for (const [k, ref] of Object.entries(refs)) {
      const x = autoDist(c.mean, ref);
      if (x < bd) { bd = x; best = k; }
    }
    labels[c.row][c.col] = best;
  }

  // glow cells: one shared glow intensity, red excluded (as before)
  const glowCells = cells.filter((c) => c.glow);
  let bestGlow = null;
  for (let g = 0; g <= 0.8; g += 0.005) {
    let total = 0;
    const lab = [];
    for (const c of glowCells) {
      let bk = null, bd = Infinity;
      for (const k of ["empty", "purple", "green"]) {
        const p = refs[k].map((v, i) => (1 - g) * v + g * AUTO_GLOW_COLOR[i]);
        const x = autoDist(c.mean, p);
        if (x < bd) { bd = x; bk = k; }
      }
      total += bd * bd;
      lab.push(bk);
    }
    if (!bestGlow || total < bestGlow.total) bestGlow = { g, total, lab };
  }
  glowCells.forEach((c, i) => (labels[c.row][c.col] = bestGlow.lab[i]));

  return { labels, emptyColor: empty.map(Math.round), glow: bestGlow.g };
}
