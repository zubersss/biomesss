// Texture loads of the terrain's vertex shader, counted from its WGSL (WebGPU has no storage writes in a vertex
// shader, so they cannot be counted as ground-gates counts a pixel's). The vertex shader `vs` of TERRAIN_PAINTED is
// walked statement by statement with every function it calls expanded, for three kinds of vertex:
//   near: inside the window, more than 64 m from its edge (the window's own heights only)
//   band: the window's last 64 m, where the coarse world's land comes in
//   far:  beyond the window of a world
// and the loads of tWorld (the coarse world), tH (heights) and tD (water) are summed: fieldBilinear(t, ...) is 4
// loads of t. A branch whose condition the path decides is followed one way; any other branch (the noise's own, which
// read none of the three) counts the larger of its two ways. Prints this checkout's counts, and another revision's
// (--from <git rev>, default the development branch) for comparison:
//   node tools/tests/vs-count.mjs [--from <rev>] [--json]
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const from = arg('from', 'origin/ccr-b27f577a-uc4k9k');
const TEX = ['tWorld', 'tH', 'tD'];

// ---- the paths: how each condition the vertex's path decides goes (conditions as written, whitespace squeezed)
const COMMON = { 'F.world.z > 0.0': true, 'all(i >= vec2i(0)) && all(i < vec2i(n))': true };
const PATHS = {
  near: { ...COMMON, 'o < -64.0': true, 'o > 0.0': false, 'o >= 0.0': false, 'wb >= 1.0': false, 'wb > 0.0': false,
    '!(out && F.farLand.z > 0.0)': true, '!out': true },
  band: { ...COMMON, 'o < -64.0': false, 'o > 0.0': false, 'o >= 0.0': false, 'wb >= 1.0': false, 'wb > 0.0': true,
    '!(out && F.farLand.z > 0.0)': true, '!out': true },
  far: { ...COMMON, 'o < -64.0': false, 'o > 0.0': true, 'o >= 0.0': true, 'wb >= 1.0': true, 'wb > 0.0': true,
    '!(out && F.farLand.z > 0.0)': false, '!out': false },
};

// ---- a small reader of WGSL function bodies: statements, if / else if / else, return
function functions(src) {
  const fns = {};
  for (const m of src.matchAll(/\bfn\s+(\w+)\s*\(/g)) {
    let i = src.indexOf('{', m.index); if (i < 0) continue;
    // (the body: from its opening brace to the matching one)
    let d = 0, j = i;
    for (; j < src.length; j++) { if (src[j] === '{') d++; else if (src[j] === '}') { d--; if (!d) break; } }
    fns[m[1]] = src.slice(i + 1, j);
  }
  return fns;
}
function parseBlock(s) {
  const out = []; let i = 0;
  const ws = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  const comment = () => { if (s.startsWith('//', i)) { const e = s.indexOf('\n', i); i = e < 0 ? s.length : e + 1; return true; } return false; };
  const parens = () => { let d = 0; const a = i; for (; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') { d--; if (!d) { i++; break; } } } return s.slice(a + 1, i - 1); };
  const braces = () => { let d = 0; const a = i; for (; i < s.length; i++) { if (s[i] === '{') d++; else if (s[i] === '}') { d--; if (!d) { i++; break; } } } return s.slice(a + 1, i - 1); };
  const stmtOrBlock = () => { ws(); if (s[i] === '{') return parseBlock(braces()); const a = i; let d = 0; for (; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ';' && !d) break; } i++; return [{ stmt: s.slice(a, i - 1) }]; };
  while (true) {
    ws(); if (i >= s.length) break;
    if (comment()) continue;
    if (/^if\s*\(/.test(s.slice(i, i + 6))) {
      i = s.indexOf('(', i); const cond = parens(); const then = stmtOrBlock(); let els = null;
      ws(); while (comment()) ws();
      if (s.startsWith('else', i) && !/\w/.test(s[i + 4])) { i += 4; ws(); els = /^if\s*\(/.test(s.slice(i, i + 6)) ? parseBlock(ifChain()) : stmtOrBlock(); }
      out.push({ cond: cond.replace(/\s+/g, ' ').trim(), then, els });
      continue;
    }
    if (s[i] === '{') { out.push({ block: parseBlock(braces()) }); continue; }
    if (/^for\s*\(/.test(s.slice(i, i + 5))) throw new Error('a loop on the counted path: ' + s.slice(i, i + 60));
    const a = i; let d = 0; for (; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === ';' && !d) break; }
    out.push({ stmt: s.slice(a, i).trim() }); i++;
  }
  return out;
  // (an `else if` chain read as the text of one if statement, handed back to parseBlock)
  function ifChain() { const a = i; i = s.indexOf('(', i); parens(); stmtOrBlock(); ws(); while (comment()) ws(); if (s.startsWith('else', i) && !/\w/.test(s[i + 4])) { i += 4; ws(); if (/^if\s*\(/.test(s.slice(i, i + 6))) ifChain(); else stmtOrBlock(); } return s.slice(a, i); }
}

function counter(src) {
  const fns = functions(src);
  // (parsed when first called: only what the vertex shader reaches)
  const parsed = {}; const bodies = new Proxy({}, { get: (_, k) => parsed[k] || (parsed[k] = parseBlock(fns[k])) });
  const names = Object.keys(fns).filter(n => n !== 'fieldBilinear');
  const zero = () => Object.fromEntries(TEX.map(t => [t, 0]));
  const add = (a, b) => { for (const t of TEX) a[t] += b[t]; return a; };
  const unknown = new Set();
  // loads in one expression: direct reads, fieldBilinear's four, and every user function it calls
  function expr(e, P) {
    const c = zero();
    for (const t of TEX) {
      c[t] += (e.match(new RegExp(`\\btexture(Load|SampleLevel|Sample)\\(\\s*${t}\\b`, 'g')) || []).length;
      c[t] += 4 * (e.match(new RegExp(`\\bfieldBilinear\\(\\s*${t}\\b`, 'g')) || []).length;
    }
    for (const n of names) { const k = (e.match(new RegExp(`\\b${n}\\s*\\(`, 'g')) || []).length; for (let j = 0; j < k; j++) add(c, call(n, P)); }
    return c;
  }
  const memo = new Map();
  function call(n, P) { const key = n + '|' + P.name; if (!memo.has(key)) memo.set(key, run(bodies[n], P).c); return memo.get(key); }
  const max = (a, b) => { const o = zero(); for (const t of TEX) o[t] = Math.max(a[t], b[t]); return o; };
  function run(block, P) {
    const c = zero();
    for (const s of block) {
      if (s.stmt !== undefined) { add(c, expr(s.stmt, P)); if (/^return\b/.test(s.stmt)) return { c, ret: true }; continue; }
      if (s.block) { const r = run(s.block, P); add(c, r.c); if (r.ret) return { c, ret: true }; continue; }
      add(c, expr(s.cond, P));
      if (s.cond in P) {
        const r = P[s.cond] ? run(s.then, P) : s.els ? run(s.els, P) : { c: zero(), ret: false };
        add(c, r.c); if (r.ret) return { c, ret: true };
      } else {
        unknown.add(s.cond);
        const a = run(s.then, P), b = s.els ? run(s.els, P) : { c: zero(), ret: false };
        add(c, max(a.c, b.c));
        if (a.ret && b.ret) return { c, ret: true };
      }
    }
    return { c, ret: false };
  }
  const out = {};
  for (const [name, P] of Object.entries(PATHS)) { out[name] = run(bodies.vs, { ...P, name }).c; }
  return { out, unknown: [...unknown] };
}

// the source: the vertex shader is TERRAIN_PAINTED's `vs`, and LAND_WGSL (in the same file) holds what it calls
const cur = readFileSync(path.join(root, 'src/gpu/wgsl/painted.js'), 'utf8');
let base = null;
try { base = execFileSync('git', ['show', `${from}:src/gpu/wgsl/painted.js`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { base = null; }
const B = base ? counter(base) : null, C = counter(cur);
if (args.includes('--json')) { console.log(JSON.stringify({ from, base: B && B.out, branch: C.out }, null, 1)); process.exit(0); }
const row = (k, o) => `${k.padEnd(6)} ` + TEX.map(t => `${t} ${String(o[t]).padStart(3)}`).join('  ') + `  (all ${TEX.reduce((s, t) => s + o[t], 0)})`;
console.log('Texture loads per terrain vertex (TERRAIN_PAINTED vs, from the WGSL):');
if (B) { console.log(`base (${from}):`); for (const k of Object.keys(PATHS)) console.log('  ' + row(k, B.out[k])); }
else console.log(`base: ${from} could not be read`);
console.log('this checkout:'); for (const k of Object.keys(PATHS)) console.log('  ' + row(k, C.out[k]));
if (B) { console.log('change:'); for (const k of Object.keys(PATHS)) console.log('  ' + k.padEnd(6) + ' ' + TEX.map(t => `${t} ${String(C.out[k][t] - B.out[k][t]).padStart(3)}`).join('  ')); }
