// A loop in a shader, written out once for each turn (round 5 of the physics task, after the phone's benchmark of
// build 1076).
//
// Why: the sand and snow stage cost 8.6 ms a run at full clock on the phone (Adreno 7xx), more than everything else
// in the simulation together. Its slides run over the four neighbours in a loop that indexes small arrays (the
// neighbours' heights, layers, slides, grip, gravity) by the loop's counter. A phone's compiler that does not unroll
// that loop has to keep those arrays in slow scratch memory instead of registers; the note in GRANULAR ("reads
// inside a loop cost far more on the phone") points the same way. Written out with fixed indices the arrays can
// live in registers. The arithmetic is the same, in the same order, so the physics is the same.
//
// But a change of a shader's shape once cost six times on the phone and nothing here could show it (NOTES.md,
// "Sand and snow back to 5 ms"). So the written-out form is not trusted blind: the simulation keeps both, times
// both on the phone's own GPU stopwatch while the game loads, and keeps whichever is faster (Sim._altRead).
//
// unrollLoop(code, head, from): finds the first loop that begins with the exact text `head`, e.g.
// 'for (var i = 1; i < 5; i++) {', after `from` (a text that must be in the code exactly once), and returns the code
// with that loop written out. Returns null (and the caller keeps the loop) if either is missing, or its body uses the
// counter other than as an index `[i]`, or breaks or continues anywhere but in a first line of the form
// `if (COND) { continue; }`, which becomes `if (!(COND)) { ...the rest... }`.
const stripComments = s => s.replace(/\/\/[^\n]*/g, '');

export function unrollLoop(code, head, from = '') {
  const m = /^for \(var (\w+) = (\d+); (\w+) < (\d+); (\w+)\+\+\) \{$/.exec(head);
  if (!m || m[1] !== m[3] || m[1] !== m[5]) return null;
  const v = m[1], lo = +m[2], hi = +m[4];
  if (hi - lo < 1 || hi - lo > 16) return null;
  const base = from ? code.indexOf(from) : 0;
  if (base < 0 || (from && code.indexOf(from, base + 1) >= 0)) return null;
  const at = code.indexOf(head, base);
  if (at < 0) return null;
  // the loop's closing brace (comments may hold braces: skipped)
  let depth = 1, i = at + head.length;
  while (i < code.length && depth > 0) {
    if (code[i] === '/' && code[i + 1] === '/') { const nl = code.indexOf('\n', i); i = nl < 0 ? code.length : nl; continue; }
    if (code[i] === '{') depth++;
    else if (code[i] === '}') depth--;
    i++;
  }
  if (depth !== 0) return null;
  const end = i;                                   // just past the closing brace
  let body = code.slice(at + head.length, end - 1);
  // a first line `if (COND) { continue; }` guards the rest
  let guard = null;
  const g = /^\s*if \((.+)\) \{ continue; \}[ \t]*\n/.exec(body);
  if (g) { guard = g[1]; body = body.slice(g[0].length); }
  const bare = stripComments(body) + '\n' + (guard || '');
  if (/\b(continue|break|return)\b/.test(bare)) return null;
  const idx = new RegExp('\\[' + v + '\\]', 'g'), anyUse = new RegExp('\\b' + v + '\\b');
  if (anyUse.test(bare.replace(idx, '[]'))) return null;
  let out = '';
  for (let k = lo; k < hi; k++) {
    const b = body.replace(idx, '[' + k + ']');
    out += guard ? `if (!(${guard.replace(idx, '[' + k + ']')})) {      // (${v} = ${k})\n${b}  }\n  ` : `{      // (${v} = ${k})\n${b}  }\n  `;
  }
  return code.slice(0, at) + out.trimEnd() + code.slice(end);
}

// Writes out each of the loops (a list of [head, from]); null if any of them cannot be.
export function unrollAll(code, loops) {
  let c = code;
  for (const [head, from] of loops) { c = unrollLoop(c, head, from); if (c === null) return null; }
  return c;
}
