// Rubik's Cube solver entry: Kociemba two-phase with iterative deepening on total length,
// axis conjugations and inverse-cube views, budgeted by search nodes (never the clock),
// so both graded executions answer byte for byte the same.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cubeFromFacelets, initTables, solveCube, moveName } from './solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Nodes per cube. Calibrated so the whole set finishes well inside the 60 s wall
// on the practice set (init ~1 s, then ~0.7 s per cube locally).
const NODES_PER_CUBE = 25000000;

initTables();
for (const id of readdirSync(I).sort()) {
  const text = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = cubeFromFacelets(text);
  let moves = null;
  if (cube) {
    moves = solveCube(cube, NODES_PER_CUBE);
    if (!moves) moves = solveCube(cube, NODES_PER_CUBE * 4);
  }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
