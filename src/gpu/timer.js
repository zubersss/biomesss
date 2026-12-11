// Times each pass on the GPU itself (WebGPU timestamp queries), every frame, with no effect on the picture.
// Each named slot gets a begin and an end time stamp; the results come back a frame or two later.
// Times are as the GPU ran them: a GPU that the phone has clocked down takes longer over the same work.
export class GpuTimer {
  constructor(device, names) {
    this.device = device; this.names = names; this.n = names.length;
    this.querySet = device.createQuerySet({ label: 'pass times', type: 'timestamp', count: this.n * 2 });
    this.resolveBuf = device.createBuffer({ label: 'pass times', size: this.n * 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
    this.read = [0, 1, 2].map(() => ({ buf: device.createBuffer({ size: this.n * 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }), busy: false, ran: new Uint8Array(this.n), frame: 0, note: 0 }));
    // pass descriptors, made once: a compute pass needs nothing else
    this.desc = names.map((_, i) => ({ timestampWrites: { querySet: this.querySet, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 } }));
    this.ran = new Uint8Array(this.n);
    this.ms = new Float32Array(this.n);       // latest time of each slot (0 if it did not run that frame)
    this.busy = 0;                            // their sum: how long the GPU worked on that frame
    this.frame = 0;                           // which frame the latest values belong to
    this.ranDone = new Uint8Array(this.n);    // which slots ran on that frame (1), whatever their time read
    // a few bits a frame's work may leave with its times (the simulation: which form of a stage ran; see Sim._altRead)
    this.note = 0; this.noteDone = 0;
    // (frameNo, ms, busy, ran) => void: ms, busy and ran are reused each time; copy what is kept. A slot that ran
    // can still read 0 ms (a time stamp pair too close for the GPU's counter), so count runs from ran, not ms > 0.
    this.onResult = null;
    this._pending = null;
    // (a pass read as longer than this is a counter that wrapped or was reset, and is read as 0; the tests' software
    // GPU takes over a second over the picture pass, and they raise it)
    this.maxMs = 1000;
  }
  index(name) { return this.names.indexOf(name); }
  begin() { this.ran.fill(0); this.note = 0; }
  // The descriptor for a compute pass in this slot (also marks the slot as used this frame).
  compute(i) { this.ran[i] = 1; return this.desc[i]; }
  // Adds the time stamps of this slot to a render pass descriptor (done once, while loading).
  attach(passDesc, i) { passDesc.timestampWrites = this.desc[i].timestampWrites; }
  mark(i) { this.ran[i] = 1; }
  resolve(enc, frameNo) {
    enc.resolveQuerySet(this.querySet, 0, this.n * 2, this.resolveBuf, 0);
    this._pending = null;
    for (const r of this.read) if (!r.busy) { enc.copyBufferToBuffer(this.resolveBuf, 0, r.buf, 0, this.n * 16); r.ran.set(this.ran); r.note = this.note; r.frame = frameNo; this._pending = r; break; }
  }
  afterSubmit() {
    const r = this._pending; if (!r) return;
    this._pending = null; r.busy = true;
    r.buf.mapAsync(GPUMapMode.READ).then(() => {
      const t = new BigInt64Array(r.buf.getMappedRange());
      let sum = 0;
      for (let i = 0; i < this.n; i++) {
        const d = r.ran[i] ? Number(t[i * 2 + 1] - t[i * 2]) / 1e6 : 0;
        this.ms[i] = d > 0 && d < this.maxMs ? d : 0; sum += this.ms[i];
      }
      this.ranDone.set(r.ran); this.noteDone = r.note;
      r.buf.unmap(); r.busy = false; this.busy = sum; this.frame = r.frame;
      if (this.onResult) this.onResult(r.frame, this.ms, sum, this.ranDone);
    }, () => { r.busy = false; });
  }
  destroy() { this.querySet.destroy(); this.resolveBuf.destroy(); for (const r of this.read) r.buf.destroy(); }
}
