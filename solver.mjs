// Two-phase Rubik's Cube solver (Kociemba's algorithm), written for rubiks-cube-solver-01.
// Cubie-level cube, coordinate move/pruning tables built at startup, iterative-deepening search
// over total solution length, axis conjugations + inverse cube views. Deterministic: the search
// budget counts nodes, never the clock.

// ---------------------------------------------------------------- cubie cube
// Corners: URF UFL ULB UBR DFR DLF DBL DRB (0..7). Edges: UR UF UL UB DR DF DL DB FR FL BL BR (0..11).
// A move perm p applies as: new[i] = old[p[i]] for permutations, orientations added mod 3 / mod 2.

export const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
// face index: U=0 R=1 F=2 D=3 L=4 B=5. Move index = face*3 + (power-1), power 1=CW, 2=half, 3=CCW.

const CORNER_MOVE = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1] },
];
const EDGE_MOVE = [
  // U
  { ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export function solvedCube() {
  return {
    cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };
}

export function applyFace(cube, face) {
  const cm = CORNER_MOVE[face], em = EDGE_MOVE[face];
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[i] = cube.cp[cm.cp[i]]; co[i] = (cube.co[cm.cp[i]] + cm.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[i] = cube.ep[em.ep[i]]; eo[i] = (cube.eo[em.ep[i]] + em.eo[i]) % 2; }
  return { cp, co, ep, eo };
}

export function applyMove(cube, move) {
  const face = (move / 3) | 0, power = (move % 3) + 1;
  let c = cube;
  for (let k = 0; k < power; k++) c = applyFace(c, face);
  return c;
}

export function inverseCube(cube) {
  const cp = new Array(8), co = new Array(8), ep = new Array(12), eo = new Array(12);
  for (let i = 0; i < 8; i++) { cp[cube.cp[i]] = i; co[cube.cp[i]] = (3 - cube.co[i]) % 3; }
  for (let i = 0; i < 12; i++) { ep[cube.ep[i]] = i; eo[cube.ep[i]] = cube.eo[i]; }
  return { cp, co, ep, eo };
}

export function isSolved(cube) {
  for (let i = 0; i < 8; i++) if (cube.cp[i] !== i || cube.co[i] !== 0) return false;
  for (let i = 0; i < 12; i++) if (cube.ep[i] !== i || cube.eo[i] !== 0) return false;
  return true;
}

export function moveName(move) {
  const face = (move / 3) | 0, power = (move % 3) + 1;
  return FACES[face] + (power === 2 ? '2' : power === 3 ? "'" : '');
}

// ---------------------------------------------------------------- facelets
// Facelet order: U1..U9 R1..R9 F1..F9 D1..D9 L1..L9 B1..B9 (Kociemba order), 0-based below.
const CORNER_FACELETS = [
  [8, 9, 20],   // URF: U9 R1 F3
  [6, 18, 38],  // UFL: U7 F1 L3
  [0, 36, 47],  // ULB: U1 L1 B3
  [2, 45, 11],  // UBR: U3 B1 R3
  [29, 26, 15], // DFR: D3 F9 R7
  [27, 44, 24], // DLF: D1 L9 F7
  [33, 53, 42], // DBL: D7 B9 L7
  [35, 17, 51], // DRB: D9 R9 B7
];
const CORNER_COLORS = [
  ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
  ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B'],
];
const EDGE_FACELETS = [
  [5, 10],  // UR: U6 R2
  [7, 19],  // UF: U8 F2
  [3, 37],  // UL: U4 L2
  [1, 46],  // UB: U2 B2
  [32, 16], // DR: D6 R8
  [28, 25], // DF: D2 F8
  [30, 43], // DL: D4 L8
  [34, 52], // DB: D8 B8
  [23, 12], // FR: F6 R4
  [21, 41], // FL: F4 L6
  [50, 39], // BL: B6 L4
  [48, 14], // BR: B4 R6
];
const EDGE_COLORS = [
  ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'],
  ['D', 'R'], ['D', 'F'], ['D', 'L'], ['D', 'B'],
  ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R'],
];

export function cubeFromFacelets(s) {
  if (typeof s !== 'string' || s.length !== 54) return null;
  const cube = solvedCube();
  for (let i = 0; i < 8; i++) {
    const f = CORNER_FACELETS[i].map((j) => s[j]);
    let ori = -1;
    for (let k = 0; k < 3; k++) if (f[k] === 'U' || f[k] === 'D') ori = k;
    if (ori < 0) return null;
    const c1 = f[(ori + 1) % 3], c2 = f[(ori + 2) % 3];
    let found = -1;
    for (let j = 0; j < 8; j++) {
      const cc = CORNER_COLORS[j];
      if (cc[1] === c1 && cc[2] === c2) { found = j; break; }
    }
    if (found < 0) return null;
    cube.cp[i] = found; cube.co[i] = ori;
  }
  for (let i = 0; i < 12; i++) {
    const f = EDGE_FACELETS[i].map((j) => s[j]);
    let found = -1, ori = 0;
    for (let j = 0; j < 12; j++) {
      const ec = EDGE_COLORS[j];
      if (ec[0] === f[0] && ec[1] === f[1]) { found = j; ori = 0; break; }
      if (ec[0] === f[1] && ec[1] === f[0]) { found = j; ori = 1; break; }
    }
    if (found < 0) return null;
    cube.ep[i] = found; cube.eo[i] = ori;
  }
  return cube;
}

export function faceletsFromCube(cube) {
  const out = new Array(54);
  const centers = [4, 13, 22, 31, 40, 49];
  for (let f = 0; f < 6; f++) out[centers[f]] = FACES[f];
  for (let i = 0; i < 8; i++) {
    const cubie = cube.cp[i], ori = cube.co[i];
    for (let k = 0; k < 3; k++) out[CORNER_FACELETS[i][(ori + k) % 3]] = CORNER_COLORS[cubie][k];
  }
  for (let i = 0; i < 12; i++) {
    const cubie = cube.ep[i], ori = cube.eo[i];
    out[EDGE_FACELETS[i][ori]] = EDGE_COLORS[cubie][0];
    out[EDGE_FACELETS[i][1 - ori]] = EDGE_COLORS[cubie][1];
  }
  return out.join('');
}

// ---------------------------------------------------------------- coordinates
const Cnk = (n, k) => {
  if (k < 0 || n < k) return 0;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) { s = (s * (n - i)) / (i + 1); }
  return s;
};

function twistCoord(cube) {
  let v = 0;
  for (let i = 0; i < 7; i++) v = v * 3 + cube.co[i];
  return v;
}
function flipCoord(cube) {
  let v = 0;
  for (let i = 0; i < 11; i++) v = v * 2 + cube.eo[i];
  return v;
}
function sliceCoord(cube) {
  // combination index of the positions of the 4 slice cubies (ep >= 8)
  let idx = 0, k = 0;
  for (let i = 0; i < 12; i++) {
    if (cube.ep[i] >= 8) { k++; idx += Cnk(i, k); }
  }
  return idx;
}
function permCoord(perm) {
  // Lehmer code
  const n = perm.length;
  let v = 0;
  const used = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    let cnt = 0;
    for (let j = 0; j < perm[i]; j++) if (!used[j]) cnt++;
    used[perm[i]] = true;
    v = v * (n - i) + cnt;
  }
  return v;
}
function permCoordRange(arr, start, n, offset) {
  // Lehmer code of arr[start..start+n) with values shifted by -offset, allocation-free
  let v = 0;
  let usedMask = 0;
  for (let i = 0; i < n; i++) {
    const val = arr[start + i] - offset;
    let cnt = 0;
    for (let j = 0; j < val; j++) if (!(usedMask & (1 << j))) cnt++;
    usedMask |= 1 << val;
    v = v * (n - i) + cnt;
  }
  return v;
}
function cornerCoord(cube) { return permCoordRange(cube.cp, 0, 8, 0); }
function udEdgeCoord(cube) { return permCoordRange(cube.ep, 0, 8, 0); }
function slicePermCoord(cube) { return permCoordRange(cube.ep, 8, 4, 8); }

function setTwist(cube, v) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { cube.co[i] = v % 3; sum += cube.co[i]; v = (v / 3) | 0; }
  cube.co[7] = (3 - (sum % 3)) % 3;
}
function setFlip(cube, v) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { cube.eo[i] = v % 2; sum += cube.eo[i]; v = (v / 2) | 0; }
  cube.eo[11] = sum % 2;
}
function setSlice(cube, v) {
  const pos = [];
  let k = 4;
  for (let i = 11; i >= 0 && k > 0; i--) {
    const c = Cnk(i, k);
    if (v >= c) { v -= c; pos.unshift(i); k--; }
  }
  const sliceCubies = [8, 9, 10, 11], udCubies = [0, 1, 2, 3, 4, 5, 6, 7];
  let si = 0, ui = 0;
  for (let i = 0; i < 12; i++) cube.ep[i] = pos.includes(i) ? sliceCubies[si++] : udCubies[ui++];
}
function setPerm(arr, v, offset = 0) {
  const n = arr.length;
  const avail = [];
  for (let i = 0; i < n; i++) avail.push(i + offset);
  for (let i = 0; i < n; i++) {
    const f = fact(n - 1 - i);
    const idx = (v / f) | 0;
    v -= idx * f;
    arr[i] = avail.splice(idx, 1)[0];
  }
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const fact = (n) => FACT[n];

// ---------------------------------------------------------------- tables
const SLICE_SOLVED = sliceCoord(solvedCube()); // 494
const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16]; // U U2 U' D D2 D' R2 L2 F2 B2

let twistMove, flipMove, sliceMove, cornerMove, udEdgeMove, slicePermMove;
let twistSlicePrune, flipSlicePrune, cornerSlicePrune, udEdgeSlicePrune, twistFlipPrune;

function buildMoveTable(size, setFn, getFn, moves) {
  const table = new Int32Array(size * moves.length);
  const cube = solvedCube();
  for (let v = 0; v < size; v++) {
    setFn(cube, v);
    for (let mi = 0; mi < moves.length; mi++) {
      table[v * moves.length + mi] = getFn(applyMove(cube, moves[mi]));
    }
    // reset mutated fields by rebuilding a solved cube's arrays in place
    const s = solvedCube();
    cube.cp = s.cp; cube.co = s.co; cube.ep = s.ep; cube.eo = s.eo;
  }
  return table;
}

function buildPrune(sizeA, sizeB, moveA, moveB, nMoves, startA, startB) {
  const table = new Uint8Array(sizeA * sizeB).fill(255);
  const queue = new Int32Array(sizeA * sizeB);
  let head = 0, tail = 0;
  const start = startA * sizeB + startB;
  table[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const cur = queue[head++];
    const a = (cur / sizeB) | 0, b = cur % sizeB;
    const d = table[cur] + 1;
    for (let m = 0; m < nMoves; m++) {
      const na = moveA[a * nMoves + m], nb = moveB[b * nMoves + m];
      const idx = na * sizeB + nb;
      if (table[idx] === 255) { table[idx] = d; queue[tail++] = idx; }
    }
  }
  return table;
}

export function initTables() {
  const all18 = Array.from({ length: 18 }, (_, i) => i);
  twistMove = buildMoveTable(2187, setTwist, twistCoord, all18);
  flipMove = buildMoveTable(2048, setFlip, flipCoord, all18);
  sliceMove = buildMoveTable(495, setSlice, sliceCoord, all18);
  cornerMove = buildMoveTable(40320, (c, v) => setPerm(c.cp, v), cornerCoord, PHASE2_MOVES);
  udEdgeMove = buildMoveTable(40320, (c, v) => setPerm(c.ep.slice(0, 8), v) || (c.ep = [...permOf(v, 8), ...c.ep.slice(8)]), udEdgeCoord, PHASE2_MOVES);
  slicePermMove = buildMoveTable(24, (c, v) => { const p = permOf(v, 4); for (let i = 0; i < 4; i++) c.ep[8 + i] = p[i] + 8; }, slicePermCoord, PHASE2_MOVES);
  twistSlicePrune = buildPrune(2187, 495, twistMove, sliceMove, 18, 0, SLICE_SOLVED);
  twistFlipPrune = buildPrune(2187, 2048, twistMove, flipMove, 18, 0, 0);
  flipSlicePrune = buildPrune(2048, 495, flipMove, sliceMove, 18, 0, SLICE_SOLVED);
  cornerSlicePrune = buildPrune(40320, 24, cornerMove, slicePermMove, 10, 0, 0);
  udEdgeSlicePrune = buildPrune(40320, 24, udEdgeMove, slicePermMove, 10, 0, 0);
}

function permOf(v, n) {
  const arr = new Array(n);
  setPerm(arr, v);
  return arr;
}

// ---------------------------------------------------------------- search
const OPPOSITE = [3, 4, 5, 0, 1, 2]; // face -> opposite face (U<->D, R<->L, F<->B)

class BudgetExceeded extends Error {}

function phase1LB(twist, flip, slice) {
  const a = twistSlicePrune[twist * 495 + slice];
  const b = flipSlicePrune[flip * 495 + slice];
  const c = twistFlipPrune[twist * 2048 + flip];
  const m = a > b ? a : b;
  return m > c ? m : c;
}
function phase2LB(corner, udEdge, slicePerm) {
  const a = cornerSlicePrune[corner * 24 + slicePerm];
  const b = udEdgeSlicePrune[udEdge * 24 + slicePerm];
  return a > b ? a : b;
}

// Phase 2 IDA* with move ordering: first solution of length <= limit, or null.
// Throws BudgetExceeded when the node budget (down to budget.floor) runs out.
function searchPhase2(corner0, udEdge0, slicePerm0, limit, lastFace0, budget) {
  const lb = phase2LB(corner0, udEdge0, slicePerm0);
  if (lb > limit) return null;
  const path = [];
  let result = null;
  function dfs(corner, udEdge, slicePerm, remaining, lastFace) {
    if (result) return;
    if (--budget.nodes < (budget.floor ?? 0)) throw new BudgetExceeded();
    if (remaining === 0) {
      if (corner === 0 && udEdge === 0 && slicePerm === 0) result = path.slice();
      return;
    }
    if (phase2LB(corner, udEdge, slicePerm) > remaining) return;
    for (let mi = 0; mi < 10; mi++) {
      const move = PHASE2_MOVES[mi];
      const face = (move / 3) | 0;
      if (face === lastFace) continue;
      if (lastFace >= 0 && OPPOSITE[face] === lastFace && face < lastFace) continue;
      const nc = cornerMove[corner * 10 + mi], nu = udEdgeMove[udEdge * 10 + mi], ns = slicePermMove[slicePerm * 10 + mi];
      if (phase2LB(nc, nu, ns) > remaining - 1) continue;
      path.push(move);
      dfs(nc, nu, ns, remaining - 1, face);
      path.pop();
      if (result) return;
    }
  }
  for (let lim = lb; lim <= limit && !result; lim++) dfs(corner0, udEdge0, slicePerm0, lim, lastFace0);
  return result;
}

// Single-pass best-tracking two-phase search on one cube view.
// Enumerates phase-1 depths ascending; at each G1 state solves phase 2 with the
// remaining allowance (bestLen-1-d1). Returns {moves, complete}: complete=true
// means the search space up to maxTotal was exhausted (no better solution exists
// in this view; by conjugation invariance, none exists at all below bestLen).
function solveView2(cube, budget, maxTotal) {
  if (isSolved(cube)) return { moves: [], complete: true };
  const twist0 = twistCoord(cube), flip0 = flipCoord(cube), slice0 = sliceCoord(cube);
  const lb1 = phase1LB(twist0, flip0, slice0);
  let best = null;
  let bestLen = maxTotal + 1;
  const path1 = [];
  let complete = true;

  function tryPhase2(cubeState, lastFace) {
    const corner = cornerCoord(cubeState), udEdge = udEdgeCoord(cubeState), sp = slicePermCoord(cubeState);
    const limit = bestLen - 1 - path1.length;
    if (limit < 0) return;
    if (phase2LB(corner, udEdge, sp) > limit) return;
    const r = searchPhase2(corner, udEdge, sp, limit, lastFace, budget);
    if (r) {
      const total = path1.concat(r);
      if (total.length < bestLen) { best = total; bestLen = total.length; }
    }
  }

  function dfs1(twist, flip, slice, remaining, lastFace) {
    if (--budget.nodes < (budget.floor ?? 0)) throw new BudgetExceeded();
    if (remaining === 0) {
      if (twist === 0 && flip === 0 && slice === SLICE_SOLVED) {
        let cubeState = cube;
        for (const m of path1) cubeState = applyMove(cubeState, m);
        tryPhase2(cubeState, lastFace);
      }
      return;
    }
    const lb = phase1LB(twist, flip, slice);
    if (lb > remaining) return;
    if (path1.length + lb >= bestLen) return;
    for (let move = 0; move < 18; move++) {
      const face = (move / 3) | 0;
      if (face === lastFace) continue;
      if (lastFace >= 0 && OPPOSITE[face] === lastFace && face < lastFace) continue;
      const nt = twistMove[twist * 18 + move], nf = flipMove[flip * 18 + move], ns = sliceMove[slice * 18 + move];
      const clb = phase1LB(nt, nf, ns);
      if (clb > remaining - 1) continue;
      if (path1.length + 1 + clb >= bestLen) continue;
      path1.push(move);
      dfs1(nt, nf, ns, remaining - 1, face);
      path1.pop();
    }
  }

  try {
    for (let d1 = lb1; d1 < bestLen && d1 <= maxTotal; d1++) {
      dfs1(twist0, flip0, slice0, d1, -1);
    }
  } catch (e) {
    if (!(e instanceof BudgetExceeded)) throw e;
    complete = false;
  }
  return { moves: best, complete };
}

// Post-shortening: merge adjacent same-face moves and commute opposite faces
// (which commute) to enable further merges. Purely syntactic; callers verify by replay.
export function simplifyMoves(moves) {
  const ms = moves.slice();
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i + 1 < ms.length; i++) {
      const f1 = (ms[i] / 3) | 0, f2 = (ms[i + 1] / 3) | 0;
      if (f1 === f2) {
        const p = ((ms[i] % 3) + 1 + (ms[i + 1] % 3) + 1) % 4;
        ms.splice(i, 2, ...(p === 0 ? [] : [f1 * 3 + (p - 1)]));
        changed = true; break;
      }
    }
    if (changed) continue;
    for (let i = 0; i + 2 < ms.length; i++) {
      const f1 = (ms[i] / 3) | 0, f2 = (ms[i + 1] / 3) | 0, f3 = (ms[i + 2] / 3) | 0;
      if (f1 === f3 && OPPOSITE[f1] === f2) {
        const p = ((ms[i] % 3) + 1 + (ms[i + 2] % 3) + 1) % 4;
        ms.splice(i, 3, ...(p === 0 ? [ms[i + 1]] : [ms[i + 1], f1 * 3 + (p - 1)]));
        changed = true; break;
      }
    }
  }
  return ms;
}

// ---------------------------------------------------------------- conjugations (facelet rotations)
const FACELET_POS = [];
const FACELET_NORM = [];
{
  // positions (x,y,z) and normals for the 54 facelets, Kociemba order
  const facesDef = [
    { n: [0, 1, 0], gen: () => { const a = []; for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) a.push([x, 1, z]); return a; } }, // U: B row first
    { n: [1, 0, 0], gen: () => { const a = []; for (let y = 1; y >= -1; y--) for (let z = 1; z >= -1; z--) a.push([1, y, z]); return a; } }, // R: F col first
    { n: [0, 0, 1], gen: () => { const a = []; for (let y = 1; y >= -1; y--) for (let x = -1; x <= 1; x++) a.push([x, y, 1]); return a; } }, // F
    { n: [0, -1, 0], gen: () => { const a = []; for (let z = 1; z >= -1; z--) for (let x = -1; x <= 1; x++) a.push([x, -1, z]); return a; } }, // D: F row first
    { n: [-1, 0, 0], gen: () => { const a = []; for (let y = 1; y >= -1; y--) for (let z = -1; z <= 1; z++) a.push([-1, y, z]); return a; } }, // L: B col first
    { n: [0, 0, -1], gen: () => { const a = []; for (let y = 1; y >= -1; y--) for (let x = 1; x >= -1; x--) a.push([x, y, -1]); return a; } }, // B: R col first
  ];
  for (const fd of facesDef) for (const p of fd.gen()) { FACELET_POS.push(p); FACELET_NORM.push(fd.n); }
}
const FACE_NORMALS = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const ROTATIONS = [
  (v) => [v[2], v[1], -v[0]],  // around U-D axis
  (v) => [v[0], -v[2], v[1]],  // around R-L axis
  (v) => [-v[1], v[0], v[2]],  // around F-B axis
];

function rotateFacelets(s, rot) {
  const key = (p, n) => p.join(',') + '|' + n.join(',');
  const index = new Map();
  for (let i = 0; i < 54; i++) index.set(key(FACELET_POS[i], FACELET_NORM[i]), i);
  const out = new Array(54);
  for (let i = 0; i < 54; i++) {
    const j = index.get(key(rot(FACELET_POS[i]), rot(FACELET_NORM[i])));
    out[j] = s[i];
  }
  // relabel colors so centers match their faces
  const centers = [4, 13, 22, 31, 40, 49];
  const map = {};
  for (let f = 0; f < 6; f++) map[out[centers[f]]] = FACES[f];
  return out.map((c) => map[c]).join('');
}

function faceMapForRotation(rot) {
  // rotated-frame face X -> original face Y with rot(normal(Y)) == normal(X)
  const map = [];
  for (let x = 0; x < 6; x++) {
    for (let y = 0; y < 6; y++) {
      const r = rot(FACE_NORMALS[y]);
      if (r[0] === FACE_NORMALS[x][0] && r[1] === FACE_NORMALS[x][1] && r[2] === FACE_NORMALS[x][2]) { map[x] = y; break; }
    }
  }
  return map;
}

// ---------------------------------------------------------------- top-level solve
// Stage A: quick pass over every view (identity, inverse, 3 axis conjugations and
// their inverses) with a small per-view node slice; keep the shortest solution.
// Stage B: improvement passes with larger slices, views ordered by stage-A length,
// each searching for a total below the current best. A view that exhausts its
// space (complete) proves the best is optimal (length is conjugation-invariant),
// so the search stops. Deterministic: node budgets only, fixed view order.
export function solveCube(cube, nodeBudget) {
  const budget = { nodes: nodeBudget, floor: 0 };
  const invertSol = (moves) => moves.slice().reverse().map((m) => ((m / 3) | 0) * 3 + (2 - (m % 3)));
  const views = [{ cube, mapBack: (m) => m }];
  views.push({ cube: inverseCube(cube), mapBack: invertSol });
  const facelets = faceletsFromCube(cube);
  for (const rot of ROTATIONS) {
    const rotated = cubeFromFacelets(rotateFacelets(facelets, rot));
    if (!rotated) continue;
    const fmap = faceMapForRotation(rot);
    const mapBack = (moves) => moves.map((m) => fmap[(m / 3) | 0] * 3 + (m % 3));
    views.push({ cube: rotated, mapBack });
    views.push({ cube: inverseCube(rotated), mapBack: (moves) => mapBack(invertSol(moves)) });
  }
  let best = null;
  const consider = (moves) => {
    if (!moves) return;
    const sm = simplifyMoves(moves);
    const cand = sm.length <= moves.length ? sm : moves;
    // verify by replay before accepting a shortened form
    let c = cube;
    for (const m of cand) c = applyMove(c, m);
    if (!isSolved(c)) return;
    if (!best || cand.length < best.length) best = cand;
  };
  const runSlice = (view, maxTotal, slice) => {
    if (budget.nodes <= 0) return { moves: null, complete: false };
    budget.floor = Math.max(0, budget.nodes - slice);
    try {
      const r = solveView2(view.cube, budget, maxTotal);
      return { moves: r.moves ? view.mapBack(r.moves) : null, complete: r.complete };
    } finally {
      budget.floor = 0;
    }
  };
  // Stage A: quick pass
  const quickSlice = Math.max(400000, (nodeBudget / 24) | 0);
  const stageA = [];
  for (const v of views) {
    const r = runSlice(v, 22, quickSlice);
    if (r.moves) { consider(r.moves); stageA.push({ v, len: r.moves.length }); }
    else stageA.push({ v, len: 99 });
    if (r.complete && r.moves) return best;
  }
  if (!best) {
    // No view found anything within its slice: spend the rest on the identity view.
    const r = runSlice(views[0], 22, budget.nodes);
    consider(r.moves);
    return best;
  }
  // Stage B: improvement passes, best views first
  stageA.sort((a, b) => a.len - b.len);
  let improved = true;
  while (improved && budget.nodes > 0) {
    improved = false;
    for (const { v } of stageA) {
      if (budget.nodes <= 0) break;
      const before = best.length;
      const slice = Math.max(2000000, (budget.nodes / 3) | 0);
      const r = runSlice(v, before - 1, slice);
      if (r.moves) { consider(r.moves); if (best.length < before) improved = true; }
      if (r.complete) return best; // proven optimal
    }
  }
  return best;
}
