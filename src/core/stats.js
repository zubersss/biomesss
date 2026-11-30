// Frame statistics with no per-frame garbage: fixed typed arrays, written in a ring.
export class Ring {
  constructor(n) { this.a = new Float32Array(n); this.n = n; this.i = 0; this.count = 0; this._scratch = new Float32Array(n); }
  push(v) { this.a[this.i] = v; this.i = (this.i + 1) % this.n; if (this.count < this.n) this.count++; }
  clear() { this.i = 0; this.count = 0; }
  last(k = 0) { return this.a[(this.i - 1 - k + this.n * 2) % this.n]; }
  // Largest of the newest k values.
  max(k = this.count) { k = Math.min(k, this.count); let m = -Infinity; for (let j = 0; j < k; j++) { const v = this.last(j); if (v > m) m = v; } return k ? m : 0; }
  mean(k = this.count) { k = Math.min(k, this.count); let s = 0; for (let j = 0; j < k; j++) s += this.last(j); return k ? s / k : 0; }
  // q in 0..1 over the newest k values (sorts a scratch copy; no allocation).
  quantile(q, k = this.count) {
    k = Math.min(k, this.count); if (!k) return 0;
    const s = this._scratch.subarray(0, k);        // a view: allocates a small object, used only in slow paths
    for (let j = 0; j < k; j++) s[j] = this.last(j);
    s.sort();
    return s[Math.min(k - 1, Math.floor(q * k))];
  }
}

// A log of things that happened (a setting changed, a power first used...), to explain hitches afterwards.
export class EventLog {
  constructor(n = 256) { this.t = new Float64Array(n); this.label = new Array(n).fill(''); this.n = n; this.i = 0; this.count = 0; }
  mark(label, t = performance.now()) { this.t[this.i] = t; this.label[this.i] = label; this.i = (this.i + 1) % this.n; if (this.count < this.n) this.count++; }
  // Labels of events within `window` ms before time t.
  near(t, window = 250) {
    const out = [];
    for (let j = 0; j < this.count; j++) { const k = (this.i - 1 - j + this.n * 2) % this.n; const dt = t - this.t[k]; if (dt >= -20 && dt <= window) out.push(this.label[k]); }
    return out.reverse();
  }
}

export function summarize(values) {
  const n = values.length; if (!n) return { n: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0, min: 0 };
  const s = Float64Array.from(values).sort();
  let sum = 0; for (let i = 0; i < n; i++) sum += s[i];
  const q = p => s[Math.min(n - 1, Math.floor(p * n))];
  return { n, mean: sum / n, min: s[0], p50: q(0.5), p95: q(0.95), p99: q(0.99), max: s[n - 1] };
}
