// Retain one download per URL. For gzip assets only the smaller source
// needs to survive memory pressure. Refill from it without another fetch.
async function inflate(bytes) {
  // Hand the stream a view of the downloaded bytes, avoiding a second,
  // immutable Blob copy of a large volume.
  const source = new ReadableStream({
    start(controller) { controller.enqueue(bytes); controller.close(); },
  });
  const body = source.pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export class PackCache {
  constructor(decode = bytes => bytes) {
    this.decode = decode;
    this.entries = new Map();
    this.pending = new Map();
  }

  read(url, gunzip = true, reload = false) {
    const active = this.pending.get(url);
    if (active) return active;
    const entry = reload ? null : this.entries.get(url);
    const ready = entry?.value ?? entry?.weak?.deref();
    if (ready) return Promise.resolve(ready);
    const task = this.load(url, gunzip, reload, entry?.source)
      .finally(() => this.pending.delete(url));
    this.pending.set(url, task);
    return task;
  }

  async load(url, gunzip, reload, source) {
    if (!source) {
      const res = await fetch(url, reload ? { cache: 'reload' } : undefined);
      if (!res.ok) {
        const error = new Error('HTTP ' + (res.status || 'error'));
        error.status = res.status || 0;
        error.retryAfter = res.headers?.has('retry-after');
        throw error;
      }
      source = new Uint8Array(await res.arrayBuffer());
    }
    const zipped = gunzip && source[0] === 0x1f && source[1] === 0x8b;
    const value = this.decode(zipped ? await inflate(source) : source);
    if (value) {
      this.entries.set(url, zipped && typeof WeakRef === 'function'
        ? { source, weak: new WeakRef(value) } : { value });
    }
    return value;
  }

  discard(url, bytes) {
    // A second load may already have repaired this URL.
    if (this.entries.get(url)?.value === bytes) this.entries.delete(url);
  }
}
