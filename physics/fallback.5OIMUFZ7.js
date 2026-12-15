import {
  AttachedBindMode,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  ColorManagement,
  DataTexture,
  DetachedBindMode,
  DirectionalLight,
  DoubleSide,
  Euler,
  Float32BufferAttribute,
  FloatType,
  FogExp2,
  Frustum,
  GLBufferAttribute,
  HemisphereLight,
  InstancedBufferAttribute,
  IntType,
  LinearFilter,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  NoColorSpace,
  PALETTE_OFFSET,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RGBAFormat,
  RGBAIntegerFormat,
  RGFormat,
  RGIntegerFormat,
  Ray,
  RedFormat,
  RedIntegerFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  Sphere,
  TRAVELLER_FLOATS,
  TravellerMotion,
  UnsignedIntType,
  Vector3,
  WebGLRenderer,
  WebGLUtils,
  define_TREES_default,
  lowLod,
  phaseOn,
  terrainDetail
} from "./chunk.MP3BOSKC.js";

// node_modules/bvh.js/build/index.js
function E(e, t, i) {
  i[0] = e[0] > t[0] ? t[0] : e[0], i[1] = e[1] < t[1] ? t[1] : e[1], i[2] = e[2] > t[2] ? t[2] : e[2], i[3] = e[3] < t[3] ? t[3] : e[3], i[4] = e[4] > t[4] ? t[4] : e[4], i[5] = e[5] < t[5] ? t[5] : e[5];
}
function Z(e, t, i) {
  let n = false;
  const r = e[0] > t[0] ? t[0] : e[0], f2 = e[1] < t[1] ? t[1] : e[1], s = e[2] > t[2] ? t[2] : e[2], o = e[3] < t[3] ? t[3] : e[3], l = e[4] > t[4] ? t[4] : e[4], c = e[5] < t[5] ? t[5] : e[5];
  return i[0] > r && (i[0] = r, n = true), i[1] < f2 && (i[1] = f2, n = true), i[2] > s && (i[2] = s, n = true), i[3] < o && (i[3] = o, n = true), i[4] > l && (i[4] = l, n = true), i[5] < c && (i[5] = c, n = true), n;
}
function g(e, t) {
  return !(t[0] > e[0] || t[1] < e[1] || t[2] > e[2] || t[3] < e[3] || t[4] > e[4] || t[5] < e[5]);
}
function v(e, t) {
  let i = false;
  return t[0] > e[0] && (t[0] = e[0], i = true), t[1] < e[1] && (t[1] = e[1], i = true), t[2] > e[2] && (t[2] = e[2], i = true), t[3] < e[3] && (t[3] = e[3], i = true), t[4] > e[4] && (t[4] = e[4], i = true), t[5] < e[5] && (t[5] = e[5], i = true), i;
}
function w(e, t) {
  e[0] -= t, e[1] += t, e[2] -= t, e[3] += t, e[4] -= t, e[5] += t;
}
function S(e) {
  const t = e[1] - e[0], i = e[3] - e[2], n = e[5] - e[4];
  return 2 * (t * i + i * n + n * t);
}
function _(e, t) {
  const i = e[0] > t[0] ? t[0] : e[0], n = e[1] < t[1] ? t[1] : e[1], r = e[2] > t[2] ? t[2] : e[2], f2 = e[3] < t[3] ? t[3] : e[3], s = e[4] > t[4] ? t[4] : e[4], o = e[5] < t[5] ? t[5] : e[5], l = n - i, c = f2 - r, u = o - s;
  return 2 * (l * c + c * u + u * l);
}
function H(e) {
  const t = e[1] - e[0], i = e[3] - e[2], n = e[5] - e[4];
  return t > i ? t > n ? 0 : 2 : i > n ? 1 : 2;
}
function D(e, t) {
  const i = e[0] - t[0], n = t[0] - e[1];
  let r = i > n ? i : n;
  r < 0 && (r = 0);
  const f2 = e[2] - t[1], s = t[1] - e[3];
  let o = f2 > s ? f2 : s;
  o < 0 && (o = 0);
  const l = e[4] - t[2], c = t[2] - e[5];
  let u = l > c ? l : c;
  return u < 0 && (u = 0), r * r + o * o + u * u;
}
function Y(e, t) {
  let i, n, r, f2, s, o;
  const l = e[0] - t[0], c = t[0] - e[1];
  l > c ? (i = l, n = c) : (i = c, n = l), i < 0 && (i = 0);
  const u = e[2] - t[1], a = t[1] - e[3];
  u > a ? (r = u, f2 = a) : (r = a, f2 = u), r < 0 && (r = 0);
  const y = e[4] - t[2], x = t[2] - e[5];
  return y > x ? (s = y, o = x) : (s = x, o = y), s < 0 && (s = 0), {
    min: i * i + r * r + s * s,
    max: n * n + f2 * f2 + o * o
  };
}
var G = class {
  constructor() {
    this.array = [];
  }
  clear() {
    this.array = [];
  }
  push(t) {
    const i = this.array, n = t.inheritedCost, r = i.length > 6 ? i.length - 6 : 0;
    let f2;
    for (f2 = i.length - 1; f2 >= r && !(n <= i[f2].inheritedCost); f2--)
      ;
    f2 > i.length - 7 && i.splice(f2 + 1, 0, t);
  }
  pop() {
    return this.array.pop();
  }
};
var $ = class {
  constructor(t = false) {
    this.root = null, this._sortedList = new G(), this.count = 0, this.highPrecision = t, this._typeArray = t ? Float64Array : Float32Array;
  }
  createFromArray(t, i, n, r = 0) {
    const f2 = i.length, s = this._typeArray;
    s !== (i[0].BYTES_PER_ELEMENT === 4 ? Float32Array : Float64Array) && console.warn("Different precision.");
    const o = new s(6);
    let l, c;
    this.root = u(0, f2, null);
    function u(d, M2, h) {
      if (M2 === 1) {
        const C = i[d];
        r > 0 && w(C, r);
        const L = { box: C, object: t[d], parent: h };
        return n && n(L), L;
      }
      const p = a(d, M2);
      y();
      let I = x(d, M2);
      (I === d || I === d + M2) && (I = d + (M2 >> 1));
      const b = { box: p, parent: h };
      return b.left = u(d, I - d, b), b.right = u(I, M2 - I + d, b), b;
    }
    function a(d, M2) {
      const h = new s(6), p = d + M2;
      h[0] = 1 / 0, h[1] = -1 / 0, h[2] = 1 / 0, h[3] = -1 / 0, h[4] = 1 / 0, h[5] = -1 / 0, o[0] = 1 / 0, o[1] = -1 / 0, o[2] = 1 / 0, o[3] = -1 / 0, o[4] = 1 / 0, o[5] = -1 / 0;
      for (let I = d; I < p; I++) {
        const b = i[I], C = b[0], L = b[1], P = b[2], j2 = b[3], F = b[4], T = b[5];
        h[0] > C && (h[0] = C), h[1] < L && (h[1] = L), h[2] > P && (h[2] = P), h[3] < j2 && (h[3] = j2), h[4] > F && (h[4] = F), h[5] < T && (h[5] = T);
        const N2 = (L + C) * 0.5, R2 = (j2 + P) * 0.5, z = (T + F) * 0.5;
        o[0] > N2 && (o[0] = N2), o[1] < N2 && (o[1] = N2), o[2] > R2 && (o[2] = R2), o[3] < R2 && (o[3] = R2), o[4] > z && (o[4] = z), o[5] < z && (o[5] = z);
      }
      return h[0] -= r, h[1] += r, h[2] -= r, h[3] += r, h[4] -= r, h[5] += r, h;
    }
    function y() {
      l = H(o) * 2, c = (o[l] + o[l + 1]) * 0.5;
    }
    function x(d, M2) {
      let h = d, p = d + M2 - 1;
      for (; h <= p; ) {
        const I = i[h];
        if ((I[l + 1] + I[l]) * 0.5 >= c)
          for (; ; ) {
            const b = i[p];
            if ((b[l + 1] + b[l]) * 0.5 < c) {
              const C = t[h];
              t[h] = t[p], t[p] = C;
              const L = i[h];
              i[h] = i[p], i[p] = L, p--;
              break;
            }
            if (p--, p <= h) return h;
          }
        h++;
      }
      return h;
    }
  }
  insert(t, i, n) {
    n > 0 && w(i, n);
    const r = this.createLeafNode(t, i);
    return this.root === null ? this.root = r : this.insertLeaf(r), this.count++, r;
  }
  insertRange(t, i, n, r) {
    console.warn("Method not optimized yet. It just calls 'insert' N times.");
    const f2 = t.length, s = n > 0 ? n : n ? null : 0;
    for (let o = 0; o < f2; o++) {
      const l = this.insert(t[o], i[o], s ?? n[o]);
      r && r(l);
    }
  }
  // update node.box before calling this function
  move(t, i) {
    if (!t.parent || g(t.box, t.parent.box)) {
      i > 0 && w(t.box, i);
      return;
    }
    i > 0 && w(t.box, i);
    const n = this.delete(t);
    this.insertLeaf(t, n), this.count++;
  }
  delete(t) {
    const i = t.parent;
    if (i === null)
      return this.root = null, null;
    const n = i.parent, r = i.left === t ? i.right : i.left;
    return r.parent = n, t.parent = null, n === null ? (this.root = r, i) : (n.left === i ? n.left = r : n.right = r, this.refit(n), this.count--, i);
  }
  clear() {
    this.root = null;
  }
  insertLeaf(t, i) {
    const n = this.findBestSibling(t.box), r = n.parent;
    i === void 0 ? i = this.createInternalNode(r, n, t) : (i.parent = r, i.left = n, i.right = t), n.parent = i, t.parent = i, r === null ? this.root = i : r.left === n ? r.left = i : r.right = i, this.refitAndRotate(t, n);
  }
  createLeafNode(t, i) {
    return { box: i, object: t, parent: null };
  }
  createInternalNode(t, i, n) {
    return { parent: t, left: i, right: n, box: new this._typeArray(6) };
  }
  findBestSibling(t) {
    const i = this.root;
    let n = i, r = _(t, i.box);
    const f2 = S(t);
    if (i.object !== void 0) return i;
    const s = this._sortedList;
    s.clear();
    let o = { node: i, inheritedCost: r - S(i.box) };
    do {
      const { node: l, inheritedCost: c } = o;
      if (f2 + c >= r) break;
      const u = l.left, a = l.right, x = _(t, u.box) + c, d = x - S(u.box), h = _(t, a.box) + c, p = h - S(a.box);
      if (x > h ? r > h && (n = a, r = h) : r > x && (n = u, r = x), p > d) {
        if (f2 + d >= r || (u.object === void 0 && s.push({ node: u, inheritedCost: d }), f2 + p >= r)) continue;
        a.object === void 0 && s.push({ node: a, inheritedCost: p });
      } else {
        if (f2 + p >= r || (a.object === void 0 && s.push({ node: a, inheritedCost: p }), f2 + d >= r)) continue;
        u.object === void 0 && s.push({ node: u, inheritedCost: d });
      }
    } while (o = s.pop());
    return n;
  }
  refit(t) {
    for (E(t.left.box, t.right.box, t.box); t = t.parent; )
      if (!Z(t.left.box, t.right.box, t.box)) return;
  }
  refitAndRotate(t, i) {
    const n = t.box;
    t = t.parent;
    const r = t.box;
    for (E(n, i.box, r); t = t.parent; ) {
      const f2 = t.box;
      if (!v(n, f2)) return;
      const s = t.left, o = t.right, l = s.box, c = o.box;
      let u = null, a = null, y = 0;
      if (o.object === void 0) {
        const x = o.left, d = o.right, M2 = S(o.box), h = M2 - _(l, x.box), p = M2 - _(l, d.box);
        h > p ? h > 0 && (u = s, a = d, y = h) : p > 0 && (u = s, a = x, y = p);
      }
      if (s.object === void 0) {
        const x = s.left, d = s.right, M2 = S(s.box), h = M2 - _(c, x.box), p = M2 - _(c, d.box);
        h > p ? h > y && (u = o, a = d) : p > y && (u = o, a = x);
      }
      u !== null && this.swap(u, a);
    }
  }
  // this works only for rotation
  swap(t, i) {
    const n = t.parent, r = i.parent, f2 = r.box;
    n.left === t ? n.left = i : n.right = i, r.left === i ? r.left = t : r.right = t, t.parent = r, i.parent = n, E(r.left.box, r.right.box, f2);
  }
};
var X = 0;
var U = 1;
var V = class {
  constructor(t, i) {
    this.coordinateSystem = i, this.array = t ? new Float64Array(24) : new Float32Array(24);
  }
  setFromProjectionMatrix(t) {
    if (this.updatePlane(0, t[3] + t[0], t[7] + t[4], t[11] + t[8], t[15] + t[12]), this.updatePlane(1, t[3] - t[0], t[7] - t[4], t[11] - t[8], t[15] - t[12]), this.updatePlane(2, t[3] - t[1], t[7] - t[5], t[11] - t[9], t[15] - t[13]), this.updatePlane(3, t[3] + t[1], t[7] + t[5], t[11] + t[9], t[15] + t[13]), this.updatePlane(4, t[3] - t[2], t[7] - t[6], t[11] - t[10], t[15] - t[14]), this.coordinateSystem === X)
      this.updatePlane(5, t[3] + t[2], t[7] + t[6], t[11] + t[10], t[15] + t[14]);
    else if (this.coordinateSystem === U)
      this.updatePlane(5, t[2], t[6], t[10], t[14]);
    else throw new Error("Invalid coordinate system: " + this.coordinateSystem);
    return this;
  }
  updatePlane(t, i, n, r, f2) {
    const s = this.array, o = t * 4, l = Math.sqrt(i * i + n * n + r * r);
    s[o + 0] = i / l, s[o + 1] = n / l, s[o + 2] = r / l, s[o + 3] = f2 / l;
  }
  /** @internal returns -1 = OUT, 0 = IN, > 0 = INTERSECT. */
  intersectsBoxMask(t, i) {
    const n = this.array;
    let r, f2, s, o, l, c;
    for (let u = 0; u < 6; u++) {
      if (!(i & 32 >> u)) continue;
      const a = u * 4, y = n[a + 0], x = n[a + 1], d = n[a + 2], M2 = n[a + 3];
      if (y > 0 ? (r = t[1], o = t[0]) : (r = t[0], o = t[1]), x > 0 ? (f2 = t[3], l = t[2]) : (f2 = t[2], l = t[3]), d > 0 ? (s = t[5], c = t[4]) : (s = t[4], c = t[5]), y * r + x * f2 + d * s < -M2)
        return -1;
      y * o + x * l + d * c > -M2 && (i ^= 32 >> u);
    }
    return i;
  }
  /** @internal */
  isIntersected(t, i) {
    const n = this.array;
    for (let r = 0; r < 6; r++) {
      if (!(i & 32 >> r)) continue;
      const f2 = r * 4, s = n[f2 + 0], o = n[f2 + 1], l = n[f2 + 2], c = n[f2 + 3], u = s > 0 ? t[1] : t[0], a = o > 0 ? t[3] : t[2], y = l > 0 ? t[5] : t[4];
      if (s * u + o * a + l * y < -c) return false;
    }
    return true;
  }
  // use it only in 'onFrustumIntersectionCallback' if you have margin > 0.
  isIntersectedMargin(t, i, n) {
    if (i === 0) return true;
    const r = this.array;
    for (let f2 = 0; f2 < 6; f2++) {
      if (!(i & 32 >> f2)) continue;
      const s = f2 * 4, o = r[s + 0], l = r[s + 1], c = r[s + 2], u = r[s + 3], a = o > 0 ? t[1] - n : t[0] + n, y = l > 0 ? t[3] - n : t[2] + n, x = c > 0 ? t[5] - n : t[4] + n;
      if (o * a + l * y + c * x < -u) return false;
    }
    return true;
  }
};
function q(e, t, i, n, r, f2) {
  let s = n[0], o = t[0], l = i[0], c = (e[s] - o) * l, u = (e[s ^ 1] - o) * l, a = c > 0 ? c : 0, y = u < 1 / 0 ? u : 1 / 0;
  return s = n[1], o = t[1], l = i[1], c = (e[s + 2] - o) * l, c > y || (u = (e[s ^ 3] - o) * l, a > u) || (a = c > a ? c : a, y = u < y ? u : y, s = n[2], o = t[2], l = i[2], c = (e[s + 4] - o) * l, c > y) || (u = (e[s ^ 5] - o) * l, a > u) ? false : (a = c > a ? c : a, y = u < y ? u : y, a <= f2 && y >= r);
}
function O(e, t) {
  return e[1] >= t[0] && t[1] >= e[0] && e[3] >= t[2] && t[3] >= e[2] && e[5] >= t[4] && t[5] >= e[4];
}
function W(e, t, i) {
  return D(i, e) <= t * t;
}
var k = class {
  constructor(t, i = X) {
    this._sign = new Uint8Array(3), this.builder = t;
    const n = t.highPrecision;
    this.frustum = new V(n, i), this._dirInv = n ? new Float64Array(3) : new Float32Array(3);
  }
  get root() {
    return this.builder.root;
  }
  createFromArray(t, i, n, r) {
    (t == null ? void 0 : t.length) > 0 && this.builder.createFromArray(t, i, n, r);
  }
  insert(t, i, n) {
    return this.builder.insert(t, i, n);
  }
  insertRange(t, i, n, r) {
    (t == null ? void 0 : t.length) > 0 && this.builder.insertRange(t, i, n, r);
  }
  move(t, i) {
    this.builder.move(t, i);
  }
  delete(t) {
    return this.builder.delete(t);
  }
  clear() {
    this.builder.clear();
  }
  traverse(t) {
    if (this.root === null) return;
    i(this.root, 0);
    function i(n, r) {
      if (n.object !== void 0) {
        t(n, r);
        return;
      }
      t(n, r) || (i(n.left, r + 1), i(n.right, r + 1));
    }
  }
  intersectsRay(t, i, n, r = 0, f2 = 1 / 0) {
    if (this.root === null) return false;
    const s = this._dirInv, o = this._sign;
    return s[0] = 1 / t[0], s[1] = 1 / t[1], s[2] = 1 / t[2], o[0] = s[0] < 0 ? 1 : 0, o[1] = s[1] < 0 ? 1 : 0, o[2] = s[2] < 0 ? 1 : 0, l(this.root);
    function l(c) {
      return q(c.box, i, s, o, r, f2) ? c.object !== void 0 ? n(c.object) : l(c.left) || l(c.right) : false;
    }
  }
  intersectsBox(t, i) {
    if (this.root === null) return false;
    return n(this.root);
    function n(r) {
      return O(t, r.box) ? r.object !== void 0 ? i(r.object) : n(r.left) || n(r.right) : false;
    }
  }
  intersectsSphere(t, i, n) {
    if (this.root === null) return false;
    return r(this.root);
    function r(f2) {
      return W(t, i, f2.box) ? f2.object !== void 0 ? n(f2.object) : r(f2.left) || r(f2.right) : false;
    }
  }
  isNodeIntersected(t, i) {
    const n = t.box;
    let r;
    for (; r = t.parent; ) {
      const s = r.left === t ? r.right : r.left;
      if (f2(s)) return true;
      t = r;
    }
    return false;
    function f2(s) {
      return O(n, s.box) ? s.object !== void 0 ? i(s.object) : f2(s.left) || f2(s.right) : false;
    }
  }
  rayIntersections(t, i, n, r = 0, f2 = 1 / 0) {
    if (this.root === null) return;
    const s = this._dirInv, o = this._sign;
    s[0] = 1 / t[0], s[1] = 1 / t[1], s[2] = 1 / t[2], o[0] = s[0] < 0 ? 1 : 0, o[1] = s[1] < 0 ? 1 : 0, o[2] = s[2] < 0 ? 1 : 0, l(this.root);
    function l(c) {
      if (q(c.box, i, s, o, r, f2)) {
        if (c.object !== void 0) {
          n(c.object);
          return;
        }
        l(c.left), l(c.right);
      }
    }
  }
  frustumCulling(t, i) {
    if (this.root === null) return;
    const n = this.frustum.setFromProjectionMatrix(t);
    r(this.root, 63);
    function r(s, o) {
      if (s.object !== void 0) {
        n.isIntersected(s.box, o) && i(s, n, o);
        return;
      }
      if (o = n.intersectsBoxMask(s.box, o), !(o < 0)) {
        if (o === 0) {
          f2(s.left), f2(s.right);
          return;
        }
        r(s.left, o), r(s.right, o);
      }
    }
    function f2(s) {
      if (s.object !== void 0) {
        i(s, n, 0);
        return;
      }
      f2(s.left), f2(s.right);
    }
  }
  frustumCullingLOD(t, i, n, r) {
    if (this.root === null) return;
    const f2 = this.frustum.setFromProjectionMatrix(t);
    s(this.root, 63, null);
    function s(c, u, a) {
      const y = c.box;
      if (a === null && (a = l(y)), c.object !== void 0) {
        f2.isIntersected(y, u) && r(c, a, f2, u);
        return;
      }
      if (u = f2.intersectsBoxMask(y, u), !(u < 0)) {
        if (u === 0) {
          o(c.left, a), o(c.right, a);
          return;
        }
        s(c.left, u, a), s(c.right, u, a);
      }
    }
    function o(c, u) {
      if (u === null && (u = l(c.box)), c.object !== void 0) {
        r(c, u, f2, 0);
        return;
      }
      o(c.left, u), o(c.right, u);
    }
    function l(c) {
      const { min: u, max: a } = Y(c, i);
      for (let y = n.length - 1; y > 0; y--)
        if (a >= n[y])
          return u >= n[y] ? y : null;
      return 0;
    }
  }
  // onClosestDistance callback should return SQUARED distance
  closestPointToPoint(t, i) {
    if (this.root === null) return;
    let n = 1 / 0;
    return r(this.root), Math.sqrt(n);
    function r(f2) {
      if (f2.object !== void 0) {
        if (i) {
          const l = i(f2.object) ?? D(f2.box, t);
          l < n && (n = l);
        } else
          n = D(f2.box, t);
        return;
      }
      const s = D(f2.left.box, t), o = D(f2.right.box, t);
      s < o ? s < n && (r(f2.left), o < n && r(f2.right)) : o < n && (r(f2.right), s < n && r(f2.left));
    }
  }
};
function m(e, t) {
  return t[0] = e.x, t[1] = e.y, t[2] = e.z, t;
}
function B(e, t) {
  const i = e.min, n = e.max;
  return t[0] = i.x, t[1] = n.x, t[2] = i.y, t[3] = n.y, t[4] = i.z, t[5] = n.z, t;
}

// node_modules/@three.ez/instanced-mesh/build/index.js
var Lt = class {
  /**
   * This object is instantiated automatically by setting `createEntities` to `true` in the `InstancedMesh2` constructor parameters.
   * Dont instantiate this manually.
   * @param owner The `InstancedMesh2` that owns this instance.
   * @param id The unique identifier for this instance within the `InstancedMesh2`.
   * @param useEuler Whether to use Euler rotations in addition to quaternion rotations.
   */
  constructor(t, e, n) {
    if (this.isInstanceEntity = true, this.position = new Vector3(), this.scale = new Vector3(1, 1, 1), this.quaternion = new Quaternion(), this.id = e, this.owner = t, n) {
      const i = this.quaternion, s = this.rotation = new Euler();
      s._onChange(() => i.setFromEuler(s, false)), i._onChange(() => s.setFromQuaternion(i, void 0, false));
    }
  }
  /**
   * The visibility state set and got from `owner.availabilityArray`.
   */
  get visible() {
    return this.owner.getVisibilityAt(this.id);
  }
  set visible(t) {
    this.owner.setVisibilityAt(this.id, t);
  }
  /**
   * The availability set and got from `owner.availabilityArray`.
   */
  get active() {
    return this.owner.getActiveAt(this.id);
  }
  set active(t) {
    this.owner.setActiveAt(this.id, t);
  }
  /**
   * Color set and got from `owner.colorsTexture`.
   */
  get color() {
    return this.owner.getColorAt(this.id);
  }
  set color(t) {
    this.owner.setColorAt(this.id, t);
  }
  /**
   * Opacity set and got from `owner.colorsTexture`.
   */
  get opacity() {
    return this.owner.getOpacityAt(this.id);
  }
  set opacity(t) {
    this.owner.setOpacityAt(this.id, t);
  }
  /**
   * Morph target influences set and got from `owner.morphTexture`.
   */
  get morph() {
    return this.owner.getMorphAt(this.id);
  }
  set morph(t) {
    this.owner.setMorphAt(this.id, t);
  }
  /**
   * The local transform matrix got from `owner.matricesTexture`.
   */
  get matrix() {
    return this.owner.getMatrixAt(this.id);
  }
  /**
   * The world transform matrix got by multiplying the matrix got from `owner.matricesTexture` and `this.owner.matrixWorld`.
   */
  get matrixWorld() {
    return this.matrix.premultiply(this.owner.matrixWorld);
  }
  /**
   * @internal
   */
  setMatrixIdentity() {
    const t = this.owner, e = t.matricesTexture._data, n = this.id, i = n * 16;
    e[i + 0] = 1, e[i + 1] = 0, e[i + 2] = 0, e[i + 3] = 0, e[i + 4] = 0, e[i + 5] = 1, e[i + 6] = 0, e[i + 7] = 0, e[i + 8] = 0, e[i + 9] = 0, e[i + 10] = 1, e[i + 11] = 0, e[i + 12] = 0, e[i + 13] = 0, e[i + 14] = 0, e[i + 15] = 1, t.matricesTexture.enqueueUpdate(n);
  }
  /**
   * Updates the transformation matrix with its current position, quaternion, and scale.
   * The updated matrix is stored in the `owner.matricesTexture`.
   */
  updateMatrix() {
    const t = this.owner, e = this.position, n = this.quaternion, i = this.scale, s = t.matricesTexture._data, o = this.id, a = o * 16, c = n._x, h = n._y, u = n._z, l = n._w, d = c + c, p = h + h, m2 = u + u, x = c * d, g2 = c * p, y = c * m2, w2 = h * p, I = h * m2, O2 = u * m2, L = l * d, U2 = l * p, C = l * m2, A = i.x, b = i.y, v2 = i.z;
    s[a + 0] = (1 - (w2 + O2)) * A, s[a + 1] = (g2 + C) * A, s[a + 2] = (y - U2) * A, s[a + 3] = 0, s[a + 4] = (g2 - C) * b, s[a + 5] = (1 - (x + O2)) * b, s[a + 6] = (I + L) * b, s[a + 7] = 0, s[a + 8] = (y + U2) * v2, s[a + 9] = (I - L) * v2, s[a + 10] = (1 - (x + w2)) * v2, s[a + 11] = 0, s[a + 12] = e.x, s[a + 13] = e.y, s[a + 14] = e.z, s[a + 15] = 1, t.matricesTexture.enqueueUpdate(o), t.bvh && t.autoUpdateBVH && t.bvh.move(o);
  }
  /**
   * Updates only the position component of the transformation matrix.
   * This is useful if only position changes, avoiding recalculating the full matrix.
   * The updated matrix is stored in the `owner.matricesTexture`.
   */
  updateMatrixPosition() {
    const t = this.owner, e = this.position, n = t.matricesTexture._data, i = this.id, s = i * 16;
    n[s + 12] = e.x, n[s + 13] = e.y, n[s + 14] = e.z, t.matricesTexture.enqueueUpdate(i), t.bvh && t.autoUpdateBVH && t.bvh.move(i);
  }
  /**
   * Retrieves the uniform value associated with the given name.
   * @param name The name of the uniform to retrieve.
   * @param target Optional target object where the uniform value will be written.
   * @returns The retrieved uniform value.
   */
  getUniform(t, e) {
    return this.owner.getUniformAt(this.id, t, e);
  }
  /**
   * Updates the bones of the skeleton to the instance.
   * @param updateBonesMatrices Whether to update the matrices of the bones. Default is `true`.
   * @param excludeBonesSet An optional set of bone names to exclude from updates, skipping their local matrix updates.
  */
  updateBones(t = true, e) {
    this.owner.setBonesAt(this.id, t, e);
  }
  /**
   * Sets the uniform value for the given name
   * @param name The name of the uniform to set.
   * @param value The new value for the uniform.
   */
  setUniform(t, e) {
    this.owner.setUniformAt(this.id, t, e);
  }
  /**
   * Copies the transformation properties (`position`, `scale`, `quaternion`) of this instance to the specified `Object3D`.
   * @param target The `Object3D` where the transformation properties will be copied.
   */
  copyTo(t) {
    t.position.copy(this.position), t.scale.copy(this.scale), t.quaternion.copy(this.quaternion), this.rotation && t.rotation.copy(this.rotation);
  }
  /**
   * Applies the matrix transform to the object and updates the object's position, rotation and scale.
   * @param m The matrix to apply.
   * @returns The instance of the object.
   */
  applyMatrix4(t) {
    return this.matrix.premultiply(t).decompose(this.position, this.quaternion, this.scale), this;
  }
  /**
   * Applies the rotation represented by the quaternion to the object.
   * @param q The quaternion representing the rotation to apply.
   * @returns The instance of the object.
   */
  applyQuaternion(t) {
    return this.quaternion.premultiply(t), this;
  }
  /**
   * Rotate an object along an axis in object space. The axis is assumed to be normalized.
   * @param axis A normalized vector in object space.
   * @param angle The angle in radians.
   * @returns The instance of the object.
   */
  rotateOnAxis(t, e) {
    return X2.setFromAxisAngle(t, e), this.quaternion.multiply(X2), this;
  }
  /**
   * Rotate an object along an axis in world space. The axis is assumed to be normalized. Method Assumes no rotated parent.
   * @param axis A normalized vector in world space.
   * @param angle The angle in radians.
   * @returns The instance of the object.
   */
  rotateOnWorldAxis(t, e) {
    return X2.setFromAxisAngle(t, e), this.quaternion.premultiply(X2), this;
  }
  /**
   * Rotates the object around x axis in local space.
   * @param angle The angle to rotate in radians.
   * @returns The instance of the object.
   */
  rotateX(t) {
    return this.rotateOnAxis(_t, t);
  }
  /**
   * Rotates the object around y axis in local space.
   * @param angle The angle to rotate in radians.
   * @returns The instance of the object.
   */
  rotateY(t) {
    return this.rotateOnAxis(gt, t);
  }
  /**
   * Rotates the object around z axis in local space.
   * @param angle The angle to rotate in radians.
   * @returns The instance of the object.
   */
  rotateZ(t) {
    return this.rotateOnAxis(yt, t);
  }
  /**
   * Translate an object by distance along an axis in object space. The axis is assumed to be normalized.
   * @param axis A normalized vector in object space.
   * @param distance The distance to translate.
   * @returns The instance of the object.
   */
  translateOnAxis(t, e) {
    return xt.copy(t).applyQuaternion(this.quaternion), this.position.add(xt.multiplyScalar(e)), this;
  }
  /**
   * Translates object along x axis in object space by distance units.
   * @param distance The distance to translate.
   * @returns The instance of the object.
   */
  translateX(t) {
    return this.translateOnAxis(_t, t);
  }
  /**
   * Translates object along y axis in object space by distance units.
   * @param distance The distance to translate.
   * @returns The instance of the object.
   */
  translateY(t) {
    return this.translateOnAxis(gt, t);
  }
  /**
   * Translates object along z axis in object space by distance units.
   * @param distance The distance to translate.
   * @returns The instance of the object.
   */
  translateZ(t) {
    return this.translateOnAxis(yt, t);
  }
  /**
   * Removes this entity from its owner instance.
   * @returns The instance of the object.
   */
  remove() {
    return this.owner.removeInstances(this.id), this;
  }
};
var X2 = new Quaternion();
var xt = new Vector3();
var _t = new Vector3(1, 0, 0);
var gt = new Vector3(0, 1, 0);
var yt = new Vector3(0, 0, 1);
var te = class {
  /**
   * @param target The target `InstancedMesh2`.
   * @param margin The margin applied for bounding box calculations (default is 0).
   * @param getBBoxFromBSphere Flag to determine if instance bounding boxes should be computed from the geometry bounding sphere. Faster but less precise (default is false).
   * @param accurateCulling Flag to enable accurate frustum culling without considering margin (default is true).
   */
  constructor(t, e = 0, n = false, i = true) {
    this.nodesMap = /* @__PURE__ */ new Map(), this.LODsMap = /* @__PURE__ */ new Map(), this._geoBoundingSphere = null, this._sphereTarget = null, this.target = t, this.accurateCulling = i, this._margin = e;
    const s = t._geometry;
    if (s.boundingBox || s.computeBoundingBox(), this.geoBoundingBox = s.boundingBox, n) {
      s.boundingSphere || s.computeBoundingSphere();
      const o = s.boundingSphere.center;
      o.x === 0 && o.y === 0 && o.z === 0 ? (this._geoBoundingSphere = s.boundingSphere, this._sphereTarget = { centerX: 0, centerY: 0, centerZ: 0, maxScale: 0 }) : (console.warn('"getBoxFromSphere" is ignored because geometry is not centered.'), n = false);
    }
    this.bvh = new k(new $(), X), this._origin = new Float32Array(3), this._dir = new Float32Array(3), this._cameraPos = new Float32Array(3), this._getBoxFromSphere = n;
  }
  /**
   * Builds the BVH from the target mesh's instances using a top-down construction method.
   * This approach is more efficient and accurate compared to incremental methods, which add one instance at a time.
   */
  create() {
    const t = this.target._instancesCount, e = this.target._instancesArrayCount, n = new Array(t), i = new Uint32Array(t);
    let s = 0;
    this.clear();
    for (let o = 0; o < e; o++)
      this.target.getActiveAt(o) && (n[s] = this.getBox(o, new Float32Array(6)), i[s] = o, s++);
    this.bvh.createFromArray(i, n, (o) => {
      this.nodesMap.set(o.object, o);
    }, this._margin);
  }
  /**
   * Inserts an instance into the BVH.
   * @param id The id of the instance to insert.
   */
  insert(t) {
    const e = this.bvh.insert(t, this.getBox(t, new Float32Array(6)), this._margin);
    this.nodesMap.set(t, e);
  }
  /**
   * Inserts a range of instances into the BVH.
   * @param ids An array of ids to insert.
   */
  insertRange(t) {
    const e = t.length, n = new Array(e);
    for (let i = 0; i < e; i++)
      n[i] = this.getBox(t[i], new Float32Array(6));
    this.bvh.insertRange(t, n, this._margin, (i) => {
      this.nodesMap.set(i.object, i);
    });
  }
  /**
   * Moves an instance within the BVH.
   * @param id The id of the instance to move.
   */
  move(t) {
    const e = this.nodesMap.get(t);
    e && (this.getBox(t, e.box), this.bvh.move(e, this._margin));
  }
  /**
   * Deletes an instance from the BVH.
   * @param id The id of the instance to delete.
   */
  delete(t) {
    const e = this.nodesMap.get(t);
    e && (this.bvh.delete(e), this.nodesMap.delete(t));
  }
  /**
   * Clears the BVH.
   */
  clear() {
    this.bvh.clear(), this.nodesMap.clear();
  }
  /**
   * Performs frustum culling to determine which instances are visible based on the provided projection matrix.
   * @param projScreenMatrix The projection screen matrix for frustum culling.
   * @param onFrustumIntersection Callback function invoked when an instance intersects the frustum.
   */
  frustumCulling(t, e) {
    this._margin > 0 && this.accurateCulling ? this.bvh.frustumCulling(t.elements, (n, i, s) => {
      i.isIntersectedMargin(n.box, s, this._margin) && e(n);
    }) : this.bvh.frustumCulling(t.elements, e);
  }
  /**
   * Performs frustum culling with Level of Detail (LOD) consideration.
   * @param projScreenMatrix The projection screen matrix for frustum culling.
   * @param cameraPosition The camera's position used for LOD calculations.
   * @param levels An array of LOD levels.
   * @param onFrustumIntersection Callback function invoked when an instance intersects the frustum.
   */
  frustumCullingLOD(t, e, n, i) {
    this.LODsMap.has(n) || this.LODsMap.set(n, new Float32Array(n.length));
    const s = this.LODsMap.get(n);
    for (let a = 0; a < n.length; a++)
      s[a] = n[a].distance;
    const o = this._cameraPos;
    o[0] = e.x, o[1] = e.y, o[2] = e.z, this._margin > 0 && this.accurateCulling ? this.bvh.frustumCullingLOD(t.elements, o, s, (a, c, h, u) => {
      h.isIntersectedMargin(a.box, u, this._margin) && i(a, c);
    }) : this.bvh.frustumCullingLOD(t.elements, o, s, i);
  }
  /**
   * Performs raycasting to check if a ray intersects any instances.
   * @param raycaster The raycaster used for raycasting.
   * @param onIntersection Callback function invoked when a ray intersects an instance.
   */
  raycast(t, e) {
    const n = t.ray, i = this._origin, s = this._dir;
    m(n.origin, i), m(n.direction, s), this.bvh.rayIntersections(s, i, e, t.near, t.far);
  }
  /**
   * Checks if a given box intersects with any instance bounding box.
   * @param target The target bounding box.
   * @param onIntersection Callback function invoked when an intersection occurs.
   * @returns `True` if there is an intersection, otherwise `false`.
   */
  intersectBox(t, e) {
    this._boxArray || (this._boxArray = new Float32Array(6));
    const n = this._boxArray;
    return B(t, n), this.bvh.intersectsBox(n, e);
  }
  getBox(t, e) {
    if (this._getBoxFromSphere) {
      const n = this.target.matricesTexture._data, { centerX: i, centerY: s, centerZ: o, maxScale: a } = this.getSphereFromMatrix_centeredGeometry(t, n, this._sphereTarget), c = this._geoBoundingSphere.radius * a;
      e[0] = i - c, e[1] = i + c, e[2] = s - c, e[3] = s + c, e[4] = o - c, e[5] = o + c;
    } else
      At.copy(this.geoBoundingBox).applyMatrix4(this.target.getMatrixAt(t)), B(At, e);
    return e;
  }
  getSphereFromMatrix_centeredGeometry(t, e, n) {
    const i = t * 16, s = e[i + 0], o = e[i + 1], a = e[i + 2], c = e[i + 4], h = e[i + 5], u = e[i + 6], l = e[i + 8], d = e[i + 9], p = e[i + 10], m2 = s * s + o * o + a * a, x = c * c + h * h + u * u, g2 = l * l + d * d + p * p;
    return n.maxScale = Math.sqrt(Math.max(m2, x, g2)), n.centerX = e[i + 12], n.centerY = e[i + 13], n.centerZ = e[i + 14], n;
  }
};
var At = new Box3();
var ee = class extends GLBufferAttribute {
  /**
   * @param gl The WebGL2RenderingContext used to create the buffer.
   * @param type The type of data in the attribute.
   * @param itemSize The number of elements per attribute.
   * @param elementSize The size of individual elements in the array.
   * @param array The data array that holds the attribute values.
   * @param meshPerAttribute The number of meshes that share the same attribute data.
   */
  constructor(t, e, n, i, s, o = 1) {
    const a = t.createBuffer();
    super(a, e, n, i, s.length / n), this.isGLInstancedBufferAttribute = true, this._needsUpdate = false, this.isInstancedBufferAttribute = true, this.meshPerAttribute = o, this.array = s, this._cacheArray = s, t.bindBuffer(t.ARRAY_BUFFER, a), t.bufferData(t.ARRAY_BUFFER, s, t.DYNAMIC_DRAW);
  }
  /**
   * Updates the buffer data.
   * This method is designed to be called during the `onBeforeRender` callback.
   * It ensures that the attribute data is updated just before the rendering process begins.
   * @param renderer The WebGLRenderer used to render the scene.
   * @param count The number of elements to update in the buffer.
   */
  update(t, e) {
    if (!this._needsUpdate || e === 0) return;
    const n = t.getContext();
    n.bindBuffer(n.ARRAY_BUFFER, this.buffer), this.array === this._cacheArray ? n.bufferSubData(n.ARRAY_BUFFER, 0, this.array, 0, e) : (n.bufferData(n.ARRAY_BUFFER, this.array, n.DYNAMIC_DRAW), this._cacheArray = this.array), this._needsUpdate = false;
  }
  /** @internal */
  clone() {
    return this;
  }
};
var it = null;
var Q = null;
var bt = {};
function ne(r) {
  return Q.get(r)?.() ?? it(r);
}
function ie(r) {
  if (Q.has(r)) return;
  const t = {};
  Q.set(r, () => {
    if (r.isMeshDistanceMaterial) {
      const e = it(r);
      t.light = e.light;
    }
    return t;
  });
}
function se(r, t, e) {
  const n = t.properties;
  it = n.get;
  const i = `${!!r.colorsTexture}_${r._useOpacity}_${!!r.boneTexture}_${!!r.uniformsTexture}`;
  bt[i] ??= /* @__PURE__ */ new WeakMap(), Q = bt[i], n.get = ne, ie(e);
}
function re(r) {
  r.properties.get = it;
}
function Ut(r, t) {
  return Math.max(t, Math.ceil(Math.sqrt(r / t)) * t);
}
function oe(r, t, e, n) {
  t === 3 && (console.warn('"channels" cannot be 3. Set to 4. More info: https://github.com/mrdoob/three.js/pull/23228'), t = 4);
  const i = Ut(n, e), s = new r(i * i * t), o = r.name.includes("Float"), a = r.name.includes("Uint"), c = o ? FloatType : a ? UnsignedIntType : IntType;
  let h;
  switch (t) {
    case 1:
      h = o ? RedFormat : RedIntegerFormat;
      break;
    case 2:
      h = o ? RGFormat : RGIntegerFormat;
      break;
    case 4:
      h = o ? RGBAFormat : RGBAIntegerFormat;
      break;
  }
  return { array: s, size: i, type: c, format: h };
}
var J = class extends DataTexture {
  /**
   * @param arrayType The constructor for the TypedArray.
   * @param channels The number of channels in the texture.
   * @param pixelsPerInstance The number of pixels required for each instance.
   * @param capacity The total number of instances.
   * @param uniformMap Optional map for handling uniform values.
   * @param fetchInFragmentShader Optional flag that determines if uniform values should be fetched in the fragment shader instead of the vertex shader.
   */
  constructor(t, e, n, i, s, o) {
    e === 3 && (e = 4);
    const { array: a, format: c, size: h, type: u } = oe(t, e, n, i);
    super(a, h, h, c, u), this.partialUpdate = true, this.maxUpdateCalls = 1 / 0, this._utils = null, this._needsUpdate = true, this._lastWidth = -1, this._data = a, this._channels = e, this._pixelsPerInstance = n, this._stride = n * e, this._rowToUpdate = new Array(h), this._uniformMap = s, this._fetchUniformsInFragmentShader = o, this.needsUpdate = true;
  }
  /**
   * Resizes the texture to accommodate a new number of instances.
   * @param count The new total number of instances.
   */
  resize(t) {
    const e = Ut(t, this._pixelsPerInstance);
    if (e === this.image.width) return;
    const n = this._data, i = this._channels;
    this._rowToUpdate.length = e;
    const s = n.constructor, o = new s(e * e * i), a = Math.min(n.length, o.length);
    o.set(new s(n.buffer, 0, a)), this.dispose(), this.image = { data: o, height: e, width: e }, this._data = o;
  }
  /**
   * Marks a row of the texture for update during the next render cycle.
   * This helps in optimizing texture updates by only modifying the rows that have changed.
   * @param index The index of the instance to update.
   */
  enqueueUpdate(t) {
    if (this._needsUpdate = true, !this.partialUpdate) return;
    const e = this.image.width / this._pixelsPerInstance, n = Math.floor(t / e);
    this._rowToUpdate[n] = true;
  }
  bindToProgram(t, e, n, i, s) {
    if (!i[s]) return;
    i[s].value = this;
    const o = this.getSlot(n, s);
    if (o === void 0) return;
    const a = t.properties.get(this);
    t.state.bindTexture(e.TEXTURE_2D, a.__webglTexture, e.TEXTURE0 + o);
  }
  /**
   * Updates the texture data based on the rows that need updating.
   * This method is optimized to only update the rows that have changed, improving performance.
   * @param renderer The WebGLRenderer used for rendering.
   * @param materialProperties The material properties associated with the texture.
   * @param uniformName The name of the uniform in the shader.
   */
  update(t, e, n) {
    const i = t.properties.get(this), s = i.__version !== this.version;
    if (!this._needsUpdate && !s) return;
    const o = this._lastWidth !== this.image.width;
    if (!i.__webglTexture || o)
      t.initTexture(this);
    else {
      const a = this.getSlot(e, n) ?? t.capabilities.maxTextures - 1;
      this.partialUpdate ? this.updatePartial(i, t, a) : this.updateFull(i, t, a), i.__version = this.version;
    }
    this._lastWidth = this.image.width, this._needsUpdate = false;
  }
  getSlot(t, e) {
    return t[e]?.cache[0];
  }
  updateFull(t, e, n) {
    this.updateRows(t, e, [{ row: 0, count: this.image.height }], n);
  }
  updatePartial(t, e, n) {
    const i = this.getUpdateRowsInfo();
    i.length !== 0 && (i.length > this.maxUpdateCalls ? this.updateFull(t, e, n) : this.updateRows(t, e, i, n), this._rowToUpdate.fill(false));
  }
  // TODO reuse same objects to prevent memory leak
  getUpdateRowsInfo() {
    const t = this._rowToUpdate, e = [];
    for (let n = 0, i = t.length; n < i; n++)
      if (t[n]) {
        const s = n;
        for (; n < i && t[n]; n++)
          ;
        e.push({ row: s, count: n - s });
      }
    return e;
  }
  updateRows(t, e, n, i) {
    const s = e.getContext();
    this._utils ??= new WebGLUtils(s, e.extensions, e.capabilities);
    const o = this._utils.convert(this.format), a = this._utils.convert(this.type), { data: c, width: h } = this.image, u = this._channels;
    e.state.activeTexture(s.TEXTURE0 + i), e.state.bindTexture(s.TEXTURE_2D, t.__webglTexture, s.TEXTURE0 + i);
    const l = ColorManagement.getPrimaries(ColorManagement.workingColorSpace), d = this.colorSpace === NoColorSpace ? null : ColorManagement.getPrimaries(this.colorSpace), p = this.colorSpace === NoColorSpace || l === d ? s.NONE : s.BROWSER_DEFAULT_WEBGL, m2 = s.getParameter(s.UNPACK_FLIP_Y_WEBGL), x = s.getParameter(s.UNPACK_PREMULTIPLY_ALPHA_WEBGL), g2 = s.getParameter(s.UNPACK_ALIGNMENT), y = s.getParameter(s.UNPACK_COLORSPACE_CONVERSION_WEBGL);
    s.pixelStorei(s.UNPACK_FLIP_Y_WEBGL, this.flipY), s.pixelStorei(s.UNPACK_PREMULTIPLY_ALPHA_WEBGL, this.premultiplyAlpha), s.pixelStorei(s.UNPACK_ALIGNMENT, this.unpackAlignment), s.pixelStorei(s.UNPACK_COLORSPACE_CONVERSION_WEBGL, p);
    for (const { count: w2, row: I } of n)
      s.texSubImage2D(s.TEXTURE_2D, 0, 0, I, h, w2, o, a, c, I * h * u);
    s.pixelStorei(s.UNPACK_FLIP_Y_WEBGL, m2), s.pixelStorei(s.UNPACK_PREMULTIPLY_ALPHA_WEBGL, x), s.pixelStorei(s.UNPACK_ALIGNMENT, g2), s.pixelStorei(s.UNPACK_COLORSPACE_CONVERSION_WEBGL, y), this.onUpdate?.(this);
  }
  /**
   * Sets a uniform value at the specified instance ID in the texture.
   * @param id The instance ID to set the uniform for.
   * @param name The name of the uniform.
   * @param value The value to set for the uniform.
   */
  setUniformAt(t, e, n) {
    const { offset: i, size: s } = this._uniformMap.get(e), o = this._stride;
    s === 1 ? this._data[t * o + i] = n : n.toArray(this._data, t * o + i);
  }
  /**
   * Retrieves a uniform value at the specified instance ID from the texture.
   * @param id The instance ID to retrieve the uniform from.
   * @param name The name of the uniform.
   * @param target Optional target object to store the uniform value.
   * @returns The uniform value for the specified instance.
   */
  getUniformAt(t, e, n) {
    const { offset: i, size: s } = this._uniformMap.get(e), o = this._stride;
    return s === 1 ? this._data[t * o + i] : n.fromArray(this._data, t * o + i);
  }
  /**
   * Generates the GLSL code for accessing the uniform data stored in the texture.
   * @param textureName The name of the texture in the GLSL shader.
   * @param indexName The name of the index in the GLSL shader.
   * @param indexType The type of the index in the GLSL shader.
   * @returns An object containing the GLSL code for the vertex and fragment shaders.
   */
  getUniformsGLSL(t, e, n) {
    const i = this.getUniformsVertexGLSL(t, e, n), s = this.getUniformsFragmentGLSL(t, e, n);
    return { vertex: i, fragment: s };
  }
  getUniformsVertexGLSL(t, e, n) {
    if (this._fetchUniformsInFragmentShader)
      return `
        flat varying ${n} ez_v${e}; 
        void main() {
          ez_v${e} = ${e};`;
    const i = this.texelsFetchGLSL(t, e), s = this.getFromTexelsGLSL(), { assignVarying: o, declareVarying: a } = this.getVarying();
    return `
      uniform highp sampler2D ${t};  
      ${a}
      void main() {
        ${i}
        ${s}
        ${o}`;
  }
  getUniformsFragmentGLSL(t, e, n) {
    if (!this._fetchUniformsInFragmentShader) {
      const { declareVarying: o, getVarying: a } = this.getVarying();
      return `
      ${o}
      void main() {
        ${a}`;
    }
    const i = this.texelsFetchGLSL(t, `ez_v${e}`), s = this.getFromTexelsGLSL();
    return `
      uniform highp sampler2D ${t};  
      flat varying ${n} ez_v${e};
      void main() {
        ${i}
        ${s}`;
  }
  texelsFetchGLSL(t, e) {
    const n = this._pixelsPerInstance;
    let i = `
      int size = textureSize(${t}, 0).x;
      int j = int(${e}) * ${n};
      int x = j % size;
      int y = j / size;
    `;
    for (let s = 0; s < n; s++)
      i += `vec4 ez_texel${s} = texelFetch(${t}, ivec2(x + ${s}, y), 0);
`;
    return i;
  }
  getFromTexelsGLSL() {
    const t = this._uniformMap;
    let e = "";
    for (const [n, { type: i, offset: s, size: o }] of t) {
      const a = Math.floor(s / this._channels);
      if (i === "mat3")
        e += `mat3 ${n} = mat3(ez_texel${a}.rgb, vec3(ez_texel${a}.a, ez_texel${a + 1}.rg), vec3(ez_texel${a + 1}.ba, ez_texel${a + 2}.r));
`;
      else if (i === "mat4")
        e += `mat4 ${n} = mat4(ez_texel${a}, ez_texel${a + 1}, ez_texel${a + 2}, ez_texel${a + 3});
`;
      else {
        const c = this.getUniformComponents(s, o);
        e += `${i} ${n} = ez_texel${a}.${c};
`;
      }
    }
    return e;
  }
  getVarying() {
    const t = this._uniformMap;
    let e = "", n = "", i = "";
    for (const [s, { type: o }] of t)
      e += `flat varying ${o} ez_v${s};
`, n += `ez_v${s} = ${s};
`, i += `${o} ${s} = ez_v${s};
`;
    return { declareVarying: e, assignVarying: n, getVarying: i };
  }
  getUniformComponents(t, e) {
    const n = t % this._channels;
    let i = "";
    for (let s = 0; s < e; s++)
      i += ae[n + s];
    return i;
  }
  copy(t) {
    return super.copy(t), this.partialUpdate = t.partialUpdate, this.maxUpdateCalls = t.maxUpdateCalls, this._channels = t._channels, this._pixelsPerInstance = t._pixelsPerInstance, this._stride = t._stride, this._rowToUpdate = t._rowToUpdate, this._uniformMap = t._uniformMap, this._fetchUniformsInFragmentShader = t._fetchUniformsInFragmentShader, this;
  }
};
var ae = ["r", "g", "b", "a"];
var f = class extends Mesh {
  /**
   * @remarks Geometry cannot be shared. If reused, it will be cloned.
   * @param geometry An instance of `BufferGeometry`.
   * @param material A single or an array of `Material`.
   * @param params Optional configuration parameters object. See `InstancedMesh2Params` for details.
   */
  constructor(t, e, n = {}, i) {
    if (!t) throw new Error('"geometry" is mandatory.');
    if (!e) throw new Error('"material" is mandatory.');
    const { allowsEuler: s, renderer: o, createEntities: a } = n;
    super(t, null), this.type = "InstancedMesh2", this.isInstancedMesh2 = true, this.instances = null, this.instanceIndex = null, this.colorsTexture = null, this.morphTexture = null, this.boneTexture = null, this.uniformsTexture = null, this.boundingBox = null, this.boundingSphere = null, this.bvh = null, this.customSort = null, this.raycastOnlyFrustum = false, this.LODinfo = null, this.autoUpdate = true, this.bindMode = AttachedBindMode, this.bindMatrix = null, this.bindMatrixInverse = null, this.skeleton = null, this.autoUpdateBVH = true, this.onFrustumEnter = null, this._renderer = null, this._instancesCount = 0, this._instancesArrayCount = 0, this._perObjectFrustumCulled = true, this._sortObjects = false, this._indexArrayNeedsUpdate = false, this._useOpacity = false, this._currentMaterial = null, this._customProgramCacheKeyBase = null, this._onBeforeCompileBase = null, this._definesBase = null, this._freeIds = [], this.isInstancedMesh = true, this.instanceMatrix = new InstancedBufferAttribute(new Float32Array(0), 16), this.instanceColor = null, this._customProgramCacheKey = () => `ez_${!!this.colorsTexture}_${this._useOpacity}_${!!this.boneTexture}_${!!this.uniformsTexture}_${this._customProgramCacheKeyBase.call(this._currentMaterial)}`, this._onBeforeCompile = (h, u) => {
      if (this._onBeforeCompileBase && this._onBeforeCompileBase.call(this._currentMaterial, h, u), h.defines = { ...h.defines }, h.defines.USE_INSTANCING_INDIRECT = "", h.uniforms.matricesTexture = { value: this.matricesTexture }, this.uniformsTexture) {
        h.uniforms.uniformsTexture = { value: this.uniformsTexture };
        const { vertex: l, fragment: d } = this.uniformsTexture.getUniformsGLSL("uniformsTexture", "instanceIndex", "uint");
        h.vertexShader = h.vertexShader.replace("void main() {", l), h.fragmentShader = h.fragmentShader.replace("void main() {", d);
      }
      this.colorsTexture && h.fragmentShader.includes("#include <color_pars_fragment>") && (h.defines.USE_INSTANCING_COLOR_INDIRECT = "", h.uniforms.colorsTexture = { value: this.colorsTexture }, h.vertexShader = h.vertexShader.replace("<color_vertex>", "<instanced_color_vertex>"), h.vertexColors && (h.defines.USE_VERTEX_COLOR = ""), h.defines.USE_COLOR_ALPHA = ""), this.boneTexture && (h.defines.USE_SKINNING = "", h.defines.USE_INSTANCING_SKINNING = "", h.uniforms.bindMatrix = { value: this.bindMatrix }, h.uniforms.bindMatrixInverse = { value: this.bindMatrixInverse }, h.uniforms.bonesPerInstance = { value: this.skeleton.bones.length }, h.uniforms.boneTexture = { value: this.boneTexture });
    };
    const c = n.capacity > 0 ? n.capacity : ce;
    this._renderer = o, this._capacity = c, this._parentLOD = i, this._geometry = t, this.material = e, this._allowsEuler = s ?? false, this._tempInstance = new Lt(this, -1, s), this.availabilityArray = i?.availabilityArray ?? new Array(c * 2), this._createEntities = a, this.initLastRenderInfo(), this.initIndexAttribute(), this.initMatricesTexture();
  }
  // must be null to avoid exception
  /**
   * The capacity of the instance buffers.
   */
  get capacity() {
    return this._capacity;
  }
  /**
   * The number of active instances.
   */
  get instancesCount() {
    return this._instancesCount;
  }
  /**
   * Determines if per-instance frustum culling is enabled.
   * @default true
   */
  get perObjectFrustumCulled() {
    return this._perObjectFrustumCulled;
  }
  set perObjectFrustumCulled(t) {
    this._perObjectFrustumCulled = t, this._indexArrayNeedsUpdate = true;
  }
  /**
   * Determines if objects should be sorted before rendering.
   * @default false
   */
  get sortObjects() {
    return this._sortObjects;
  }
  set sortObjects(t) {
    this._sortObjects = t, this._indexArrayNeedsUpdate = true;
  }
  /**
   * An instance of `BufferGeometry` (or derived classes), defining the object's structure.
   */
  // @ts-expect-error It's defined as a property, but is overridden as an accessor.
  get geometry() {
    return this._geometry;
  }
  set geometry(t) {
    this._geometry = t, this.patchGeometry(t);
  }
  onBeforeShadow(t, e, n, i, s, o, a) {
    this.patchMaterial(t, o), this.updateTextures(t, o);
    const c = t.info.render.frame;
    this.instanceIndex && this.autoUpdate && !this.frustumCullingAlreadyPerformed(c, n, i) && this.performFrustumCulling(i, n), this.count !== 0 && (this.instanceIndex.update(this._renderer, this.count), this.bindTextures(t, o));
  }
  onBeforeRender(t, e, n, i, s, o) {
    if (this.patchMaterial(t, s), this.updateTextures(t, s), !this.instanceIndex) {
      this._renderer = t;
      return;
    }
    const a = t.info.render.frame;
    this.autoUpdate && !this.frustumCullingAlreadyPerformed(a, n, null) && this.performFrustumCulling(n), this.count !== 0 && (this.instanceIndex.update(this._renderer, this.count), this.bindTextures(t, s));
  }
  onAfterShadow(t, e, n, i, s, o, a) {
    this.unpatchMaterial(t, o);
  }
  onAfterRender(t, e, n, i, s, o) {
    this.unpatchMaterial(t, s), !(this.instanceIndex || o && !this.isLastGroup(o.materialIndex)) && this.initIndexAttribute();
  }
  updateTextures(t, e) {
    const n = t.properties.get(e);
    this.matricesTexture.update(t, n, "matricesTexture"), this.colorsTexture?.update(t, n, "colorsTexture"), this.uniformsTexture?.update(t, n, "uniformsTexture"), this.boneTexture?.update(t, n, "boneTexture");
  }
  bindTextures(t, e) {
    const n = t.properties.get(e), i = n.uniforms;
    if (!i) return;
    const s = n.currentProgram, o = s?.program;
    if (!o) return;
    const a = t.getContext(), c = s.getUniforms().map, h = a.getParameter(a.CURRENT_PROGRAM);
    t.state.useProgram(o), this.matricesTexture.bindToProgram(t, a, c, i, "matricesTexture"), this.colorsTexture?.bindToProgram(t, a, c, i, "colorsTexture"), this.uniformsTexture?.bindToProgram(t, a, c, i, "uniformsTexture"), this.boneTexture?.bindToProgram(t, a, c, i, "boneTexture"), t.state.useProgram(h);
  }
  isLastGroup(t) {
    const e = this.material;
    for (let n = e.length - 1; n >= t; n--)
      if (e[n].visible)
        return n === t;
  }
  initIndexAttribute() {
    if (!this._renderer) {
      this.count = 0;
      return;
    }
    const t = this._renderer.getContext(), e = this._capacity, n = new Uint32Array(e);
    for (let i = 0; i < e; i++)
      n[i] = i;
    this.instanceIndex = new ee(t, t.UNSIGNED_INT, 1, 4, n), this._geometry.setAttribute("instanceIndex", this.instanceIndex);
  }
  initLastRenderInfo() {
    this._parentLOD || (this._lastRenderInfo = { frame: -1, camera: null, shadowCamera: null });
  }
  initMatricesTexture() {
    this._parentLOD || (this.matricesTexture = new J(Float32Array, 4, 4, this._capacity));
  }
  initColorsTexture() {
    this._parentLOD || (this.colorsTexture = new J(Float32Array, 4, 1, this._capacity), this.colorsTexture.colorSpace = ColorManagement.workingColorSpace, this.colorsTexture._data.fill(1), this.materialsNeedsUpdate());
  }
  materialsNeedsUpdate() {
    if (this.material.isMaterial) {
      this.material.needsUpdate = true;
      return;
    }
    for (const t of this.material)
      t.needsUpdate = true;
  }
  patchGeometry(t) {
    const e = t.getAttribute("instanceIndex");
    if (e) {
      if (e === this.instanceIndex) return;
      console.warn("The geometry has been cloned because it was already used."), t = t.clone(), t.deleteAttribute("instanceIndex");
    }
    this.instanceIndex && t.setAttribute("instanceIndex", this.instanceIndex);
  }
  patchMaterial(t, e) {
    this._currentMaterial = e, this._customProgramCacheKeyBase = e.customProgramCacheKey, this._onBeforeCompileBase = e.onBeforeCompile, this._definesBase = e.defines, e.customProgramCacheKey = this._customProgramCacheKey, e.onBeforeCompile = this._onBeforeCompile, se(this, t, e);
  }
  unpatchMaterial(t, e) {
    this._currentMaterial = null, re(t), e.defines = this._definesBase, e.onBeforeCompile = this._onBeforeCompileBase, e.customProgramCacheKey = this._customProgramCacheKeyBase, this._onBeforeCompileBase = null, this._customProgramCacheKeyBase = null, this._definesBase = null;
  }
  /**
   * Creates and computes the BVH (Bounding Volume Hierarchy) for the instances.
   * It's recommended to create it when all the instance matrices have been assigned.
   * Once created it will be updated automatically.
   * @param config Optional configuration parameters object. See `BVHParams` for details.
   */
  computeBVH(t = {}) {
    this.bvh || (this.bvh = new te(this, t.margin, t.getBBoxFromBSphere, t.accurateCulling)), this.bvh.clear(), this.bvh.create();
  }
  /**
   * Disposes of the BVH structure.
   */
  disposeBVH() {
    this.bvh = null;
  }
  /**
   * Sets the local transformation matrix for a specific instance.
   * @param id The index of the instance.
   * @param matrix A `Matrix4` representing the local transformation to apply to the instance.
   */
  setMatrixAt(t, e) {
    if (e.toArray(this.matricesTexture._data, t * 16), this.instances) {
      const n = this.instances[t];
      e.decompose(n.position, n.quaternion, n.scale);
    }
    this.matricesTexture.enqueueUpdate(t), this.bvh && this.autoUpdateBVH && this.bvh.move(t);
  }
  /**
   * Gets the local transformation matrix of a specific instance.
   * @param id The index of the instance.
   * @param matrix Optional `Matrix4` to store the result.
   * @returns The transformation matrix of the instance.
   */
  getMatrixAt(t, e = he) {
    return e.fromArray(this.matricesTexture._data, t * 16);
  }
  /**
   * Retrieves the position of a specific instance.
   * @param index The index of the instance.
   * @param target Optional `Vector3` to store the result.
   * @returns The position of the instance as a `Vector3`.
   */
  getPositionAt(t, e = ue) {
    const n = t * 16, i = this.matricesTexture._data;
    return e.x = i[n + 12], e.y = i[n + 13], e.z = i[n + 14], e;
  }
  /** @internal */
  getPositionAndMaxScaleOnAxisAt(t, e) {
    const n = t * 16, i = this.matricesTexture._data, s = i[n + 0], o = i[n + 1], a = i[n + 2], c = s * s + o * o + a * a, h = i[n + 4], u = i[n + 5], l = i[n + 6], d = h * h + u * u + l * l, p = i[n + 8], m2 = i[n + 9], x = i[n + 10], g2 = p * p + m2 * m2 + x * x;
    return e.x = i[n + 12], e.y = i[n + 13], e.z = i[n + 14], Math.sqrt(Math.max(c, d, g2));
  }
  /** @internal */
  applyMatrixAtToSphere(t, e, n, i) {
    const s = t * 16, o = this.matricesTexture._data, a = o[s + 0], c = o[s + 1], h = o[s + 2], u = o[s + 3], l = o[s + 4], d = o[s + 5], p = o[s + 6], m2 = o[s + 7], x = o[s + 8], g2 = o[s + 9], y = o[s + 10], w2 = o[s + 11], I = o[s + 12], O2 = o[s + 13], L = o[s + 14], U2 = o[s + 15], C = e.center, A = n.x, b = n.y, v2 = n.z, B2 = 1 / (u * A + m2 * b + w2 * v2 + U2);
    C.x = (a * A + l * b + x * v2 + I) * B2, C.y = (c * A + d * b + g2 * v2 + O2) * B2, C.z = (h * A + p * b + y * v2 + L) * B2;
    const F = a * a + c * c + h * h, E2 = l * l + d * d + p * p, P = x * x + g2 * g2 + y * y;
    e.radius = i * Math.sqrt(Math.max(F, E2, P));
  }
  /**
   * Sets the visibility of a specific instance.
   * @param id The index of the instance.
   * @param visible Whether the instance should be visible.
   */
  setVisibilityAt(t, e) {
    this.availabilityArray[t * 2] = e, this._indexArrayNeedsUpdate = true;
  }
  /**
   * Gets the visibility of a specific instance.
   * @param id The index of the instance.
   * @returns Whether the instance is visible.
   */
  getVisibilityAt(t) {
    return this.availabilityArray[t * 2];
  }
  /**
   * Sets the availability of a specific instance.
   * @param id The index of the instance.
   * @param active Whether the instance is active (not deleted).
   */
  setActiveAt(t, e) {
    this.availabilityArray[t * 2 + 1] = e, this._indexArrayNeedsUpdate = true;
  }
  /**
   * Gets the availability of a specific instance.
   * @param id The index of the instance.
   * @returns Whether the instance is active (not deleted).
   */
  getActiveAt(t) {
    return this.availabilityArray[t * 2 + 1];
  }
  /**
   * Indicates if a specific instance is visible and active.
   * @param id The index of the instance.
   * @returns Whether the instance is visible and active.
   */
  getActiveAndVisibilityAt(t) {
    const e = t * 2, n = this.availabilityArray;
    return n[e] && n[e + 1];
  }
  /**
   * Set if a specific instance is visible and active.
   * @param id The index of the instance.
   * @param value Whether the instance is active and active (not deleted).
   */
  setActiveAndVisibilityAt(t, e) {
    const n = t * 2, i = this.availabilityArray;
    i[n] = e, i[n + 1] = e, this._indexArrayNeedsUpdate = true;
  }
  /**
   * Sets the color of a specific instance.
   * @param id The index of the instance.
   * @param color The color to assign to the instance.
   */
  setColorAt(t, e) {
    this.colorsTexture === null && this.initColorsTexture(), e.isColor ? e.toArray(this.colorsTexture._data, t * 4) : It.set(e).toArray(this.colorsTexture._data, t * 4), this.colorsTexture.enqueueUpdate(t);
  }
  /**
   * Gets the color of a specific instance.
   * @param id The index of the instance.
   * @param color Optional `Color` to store the result.
   * @returns The color of the instance.
   */
  getColorAt(t, e = It) {
    return e.fromArray(this.colorsTexture._data, t * 4);
  }
  /**
   * Sets the opacity of a specific instance.
   * @param id The index of the instance.
   * @param value The opacity value to assign.
   */
  setOpacityAt(t, e) {
    this._useOpacity || (this.colorsTexture === null ? this.initColorsTexture() : this.materialsNeedsUpdate(), this._useOpacity = true), this.colorsTexture._data[t * 4 + 3] = e, this.colorsTexture.enqueueUpdate(t);
  }
  /**
   * Gets the opacity of a specific instance.
   * @param id The index of the instance.
   * @returns The opacity of the instance.
   */
  getOpacityAt(t) {
    return this._useOpacity ? this.colorsTexture._data[t * 4 + 3] : 1;
  }
  /**
   * Copies `position`, `quaternion`, and `scale` of a specific instance to the specified target `Object3D`.
   * @param id The index of the instance.
   * @param target The `Object3D` where to copy transformation data.
   */
  copyTo(t, e) {
    this.getMatrixAt(t, e.matrix).decompose(e.position, e.quaternion, e.scale);
  }
  /**
   * Computes the bounding box that encloses all instances, and updates the `boundingBox` attribute.
   */
  computeBoundingBox() {
    const t = this._geometry, e = this._instancesArrayCount;
    this.boundingBox ??= new Box3(), t.boundingBox === null && t.computeBoundingBox();
    const n = t.boundingBox, i = this.boundingBox;
    i.makeEmpty();
    for (let s = 0; s < e; s++)
      this.getActiveAt(s) && (vt.copy(n).applyMatrix4(this.getMatrixAt(s)), i.union(vt));
  }
  /**
   * Computes the bounding sphere that encloses all instances, and updates the `boundingSphere` attribute.
   */
  computeBoundingSphere() {
    const t = this._geometry, e = this._instancesArrayCount;
    this.boundingSphere ??= new Sphere(), t.boundingSphere === null && t.computeBoundingSphere();
    const n = t.boundingSphere, i = this.boundingSphere;
    i.makeEmpty();
    for (let s = 0; s < e; s++)
      this.getActiveAt(s) && (Tt.copy(n).applyMatrix4(this.getMatrixAt(s)), i.union(Tt));
  }
  clone(t) {
    const e = {
      capacity: this._capacity,
      renderer: this._renderer,
      allowsEuler: this._allowsEuler,
      createEntities: this._createEntities
    };
    return new this.constructor(this.geometry, this.material, e).copy(this, t);
  }
  copy(t, e) {
    return super.copy(t, e), this.count = t._capacity, this._instancesCount = t._instancesCount, this._instancesArrayCount = t._instancesArrayCount, this._capacity = t._capacity, t.boundingBox !== null && (this.boundingBox = t.boundingBox.clone()), t.boundingSphere !== null && (this.boundingSphere = t.boundingSphere.clone()), this.matricesTexture = t.matricesTexture.clone(), this.matricesTexture.image.data = this.matricesTexture.image.data.slice(), t.colorsTexture !== null && (this.colorsTexture = t.colorsTexture.clone(), this.colorsTexture.image.data = this.colorsTexture.image.data.slice()), t.uniformsTexture !== null && (this.uniformsTexture = t.uniformsTexture.clone(), this.uniformsTexture.image.data = this.uniformsTexture.image.data.slice()), t.morphTexture !== null && (this.morphTexture = t.morphTexture.clone(), this.morphTexture.image.data = this.morphTexture.image.data.slice()), t.boneTexture !== null && (this.boneTexture = t.boneTexture.clone(), this.boneTexture.image.data = this.boneTexture.image.data.slice()), this;
  }
  /**
   * Frees the GPU-related resources allocated.
   */
  dispose() {
    this.dispatchEvent({ type: "dispose" }), this.matricesTexture.dispose(), this.colorsTexture?.dispose(), this.morphTexture?.dispose(), this.boneTexture?.dispose(), this.uniformsTexture?.dispose();
  }
  updateMatrixWorld(t) {
    super.updateMatrixWorld(t), this.bindMatrixInverse && (this.bindMode === AttachedBindMode ? this.bindMatrixInverse.copy(this.matrixWorld).invert() : this.bindMode === DetachedBindMode ? this.bindMatrixInverse.copy(this.bindMatrix).invert() : console.warn("Unrecognized bindMode: " + this.bindMode));
  }
};
var ce = 1e3;
var vt = new Box3();
var Tt = new Sphere();
var he = new Matrix4();
var It = new Color();
var ue = new Vector3();
f.prototype.resizeBuffers = function(r) {
  const t = this._capacity;
  this._capacity = r;
  const e = Math.min(r, t);
  if (this.instanceIndex) {
    const n = new Uint32Array(r);
    n.set(new Uint32Array(this.instanceIndex.array.buffer, 0, e)), this.instanceIndex.array = n;
  }
  if (this.LODinfo) {
    for (const n of this.LODinfo.objects)
      if (n._capacity = r, n.instanceIndex) {
        const i = new Uint32Array(r);
        i.set(new Uint32Array(n.instanceIndex.array.buffer, 0, e)), n.instanceIndex.array = i;
      }
  }
  if (this.availabilityArray.length = r * 2, this.matricesTexture.resize(r), this.colorsTexture && (this.colorsTexture.resize(r), r > t && this.colorsTexture._data.fill(1, t * 4)), this.morphTexture) {
    const n = this.morphTexture.image.data, i = n.length / t;
    this.morphTexture.dispose(), this.morphTexture = new DataTexture(new Float32Array(i * r), i, r, RedFormat, FloatType), this.morphTexture.image.data.set(n);
  }
  return this.uniformsTexture?.resize(r), this;
};
f.prototype.setInstancesArrayCount = function(r) {
  if (r < this._instancesArrayCount) {
    const e = this.bvh;
    if (e)
      for (let n = this._instancesArrayCount - 1; n >= r; n--)
        this.getActiveAt(n) && e.delete(n);
    this._instancesArrayCount = r;
    return;
  }
  if (r > this._capacity) {
    let e = this._capacity + (this._capacity >> 1) + 512;
    for (; e < r; )
      e += (e >> 1) + 512;
    this.resizeBuffers(e);
  }
  const t = this._instancesArrayCount;
  this._instancesArrayCount = r, this._createEntities && this.createEntities(t);
};
function Bt(r, t) {
  return r.depth - t.depth;
}
function Dt(r, t) {
  return t.depth - r.depth;
}
var le = class {
  constructor() {
    this.array = [], this.pool = [];
  }
  /**
   * Adds a new render item to the list.
   * @param depth The depth value used for sorting or determining the rendering order.
   * @param index The unique instance id of the render item.
   */
  push(t, e) {
    const n = this.pool, i = this.array, s = i.length;
    s >= n.length && n.push({ depth: null, index: null, depthSort: null });
    const o = n[s];
    o.depth = t, o.index = e, i.push(o);
  }
  /**
   * Resets the render list by clearing the array.
   */
  reset() {
    this.array.length = 0;
  }
};
var tt = new Frustum();
var M = new le();
var D2 = new Matrix4();
var R = new Matrix4();
var st = new Vector3();
var j = new Vector3();
var N = new Vector3();
var fe = new Vector3();
var S2 = new Sphere();
f.prototype.performFrustumCulling = function(r, t = r) {
  const e = this._parentLOD ?? this, n = e.LODinfo;
  let i;
  if (n) {
    i = r !== t ? n.shadowRender ?? n.render : n.render;
    for (const o of n.objects)
      o.count = 0;
  } else (e._perObjectFrustumCulled || e._sortObjects) && (e.count = 0);
  e._instancesArrayCount !== 0 && (i?.levels.length > 0 ? e.frustumCullingLOD(i, r, t) : e.frustumCulling(r));
};
f.prototype.updateLastRenderInfo = function(r, t, e) {
  const n = this._lastRenderInfo;
  n.frame = r, n.camera = t, n.shadowCamera = e;
};
f.prototype.frustumCullingAlreadyPerformed = function(r, t, e) {
  const n = this._lastRenderInfo;
  return n.frame === r && n.camera === t && n.shadowCamera === e ? true : (this.updateLastRenderInfo(r, t, e), false);
};
f.prototype.frustumCulling = function(r) {
  const t = this._sortObjects, e = this._perObjectFrustumCulled, n = this.instanceIndex.array;
  if (this.instanceIndex._needsUpdate = true, !e && !t) {
    this.updateIndexArray();
    return;
  }
  if (t && (R.copy(this.matrixWorld).invert(), j.setFromMatrixPosition(r.matrixWorld).applyMatrix4(R), st.set(0, 0, -1).transformDirection(r.matrixWorld).transformDirection(R)), e ? (D2.multiplyMatrices(r.projectionMatrix, r.matrixWorldInverse).multiply(this.matrixWorld), this.bvh ? this.BVHCulling(r) : this.linearCulling(r)) : this.updateRenderList(), t) {
    const i = this.customSort;
    i === null ? M.array.sort(this.material?.transparent ? Dt : Bt) : i(M.array);
    const s = M.array, o = s.length;
    for (let a = 0; a < o; a++)
      n[a] = s[a].index;
    this.count = o, M.reset();
  }
};
f.prototype.updateIndexArray = function() {
  if (!this._indexArrayNeedsUpdate) return;
  const r = this.instanceIndex.array, t = this._instancesArrayCount;
  let e = 0;
  for (let n = 0; n < t; n++)
    this.getActiveAndVisibilityAt(n) && (r[e++] = n);
  this.count = e, this._indexArrayNeedsUpdate = false;
};
f.prototype.updateRenderList = function() {
  const r = this._instancesArrayCount;
  for (let t = 0; t < r; t++)
    if (this.getActiveAndVisibilityAt(t)) {
      const e = this.getPositionAt(t).sub(j).dot(st);
      M.push(e, t);
    }
};
f.prototype.BVHCulling = function(r) {
  const t = this.instanceIndex.array, e = this._instancesArrayCount, n = this._sortObjects, i = this.onFrustumEnter;
  let s = 0;
  this.bvh.frustumCulling(D2, (o) => {
    const a = o.object;
    if (a < e && this.getVisibilityAt(a) && (!i || i(a, r)))
      if (n) {
        const c = this.getPositionAt(a).sub(j).dot(st);
        M.push(c, a);
      } else
        t[s++] = a;
  }), this.count = s;
};
f.prototype.linearCulling = function(r) {
  const t = this.instanceIndex.array;
  this.geometry.boundingSphere || this.geometry.computeBoundingSphere();
  const e = this._geometry.boundingSphere, n = e.radius, i = e.center, s = this._instancesArrayCount, o = i.x === 0 && i.y === 0 && i.z === 0, a = this._sortObjects, c = this.onFrustumEnter;
  let h = 0;
  tt.setFromProjectionMatrix(D2);
  for (let u = 0; u < s; u++)
    if (this.getActiveAndVisibilityAt(u)) {
      if (o) {
        const l = this.getPositionAndMaxScaleOnAxisAt(u, S2.center);
        S2.radius = n * l;
      } else
        this.applyMatrixAtToSphere(u, S2, i, n);
      if (tt.intersectsSphere(S2) && (!c || c(u, r)))
        if (a) {
          const l = fe.subVectors(S2.center, j).dot(st);
          M.push(l, u);
        } else
          t[h++] = u;
    }
  this.count = h;
};
f.prototype.frustumCullingLOD = function(r, t, e) {
  const { count: n, levels: i } = r;
  for (let c = 0; c < i.length; c++) {
    if (!i[c].object.instanceIndex) return;
    n[c] = 0, i[c].object.instanceIndex._needsUpdate = true;
  }
  const o = !(t !== e) && this._sortObjects;
  D2.multiplyMatrices(t.projectionMatrix, t.matrixWorldInverse).multiply(this.matrixWorld), R.copy(this.matrixWorld).invert(), j.setFromMatrixPosition(t.matrixWorld).applyMatrix4(R), N.setFromMatrixPosition(e.matrixWorld).applyMatrix4(R);
  const a = r.levels.map((c) => c.object.instanceIndex.array);
  if (this.bvh ? this.BVHCullingLOD(r, a, o, t, e) : this.linearCullingLOD(r, a, o, t, e), o) {
    const c = this.customSort, h = M.array;
    let u = 0, l = i[1].distance;
    c === null ? h.sort(i[0].object.material?.transparent ? Dt : Bt) : c(h);
    for (let d = 0, p = h.length; d < p; d++) {
      const m2 = h[d];
      m2.depth > l && (u++, l = i[u + 1]?.distance ?? 1 / 0), a[u][n[u]++] = m2.index;
    }
    M.reset();
  }
  for (let c = 0; c < i.length; c++) {
    const h = i[c].object;
    h.count = n[c];
  }
};
f.prototype.BVHCullingLOD = function(r, t, e, n, i) {
  const { count: s, levels: o } = r, a = this._instancesArrayCount, c = this.onFrustumEnter;
  e ? this.bvh.frustumCulling(D2, (h) => {
    const u = h.object;
    if (u < a && this.getVisibilityAt(u) && (!c || c(u, n, i))) {
      const l = this.getPositionAt(u).distanceToSquared(N);
      M.push(l, u);
    }
  }) : this.bvh.frustumCullingLOD(D2, N, o, (h, u) => {
    const l = h.object;
    if (l < a && this.getVisibilityAt(l)) {
      if (u === null) {
        const d = this.getPositionAt(l).distanceToSquared(N);
        u = this.getObjectLODIndexForDistance(o, d);
      }
      (!c || c(l, n, i, u)) && (t[u][s[u]++] = l);
    }
  });
};
f.prototype.linearCullingLOD = function(r, t, e, n, i) {
  const { count: s, levels: o } = r;
  this.geometry.boundingSphere || this.geometry.computeBoundingSphere();
  const a = this._geometry.boundingSphere, c = a.radius, h = a.center, u = this._instancesArrayCount, l = h.x === 0 && h.y === 0 && h.z === 0, d = this.onFrustumEnter;
  tt.setFromProjectionMatrix(D2);
  for (let p = 0; p < u; p++)
    if (this.getActiveAndVisibilityAt(p)) {
      if (l) {
        const m2 = this.getPositionAndMaxScaleOnAxisAt(p, S2.center);
        S2.radius = c * m2;
      } else
        this.applyMatrixAtToSphere(p, S2, h, c);
      if (tt.intersectsSphere(S2))
        if (e) {
          if (!d || d(p, n, i)) {
            const m2 = S2.center.distanceToSquared(N);
            M.push(m2, p);
          }
        } else {
          const m2 = S2.center.distanceToSquared(N), x = this.getObjectLODIndexForDistance(o, m2);
          (!d || d(p, n, i, x)) && (t[x][s[x]++] = p);
        }
    }
};
f.prototype.clearTempInstance = function(r) {
  const t = this._tempInstance;
  return t.id = r, this.clearInstance(t);
};
f.prototype.clearTempInstancePosition = function(r) {
  const t = this._tempInstance;
  return t.id = r, t.position.set(0, 0, 0), t;
};
f.prototype.clearInstance = function(r) {
  return r.position.set(0, 0, 0), r.scale.set(1, 1, 1), r.quaternion.identity(), r;
};
f.prototype.updateInstances = function(r) {
  const t = this._instancesArrayCount, e = this.instances;
  for (let n = 0; n < t; n++) {
    if (!this.getActiveAt(n)) continue;
    const i = e ? e[n] : this.clearTempInstance(n);
    r(i, n), i.updateMatrix();
  }
  return this;
};
f.prototype.updateInstancesPosition = function(r) {
  const t = this._instancesArrayCount, e = this.instances;
  for (let n = 0; n < t; n++) {
    if (!this.getActiveAt(n)) continue;
    const i = e ? e[n] : this.clearTempInstancePosition(n);
    r(i, n), i.updateMatrixPosition();
  }
  return this;
};
f.prototype.createEntities = function(r) {
  const t = this._instancesArrayCount;
  if (!this.instances)
    this.instances = new Array(t);
  else if (this.instances.length < t)
    this.instances.length = t;
  else
    return this;
  const e = this.instances;
  for (let n = r; n < t; n++)
    e[n] || (e[n] = new Lt(this, n, this._allowsEuler));
  return this;
};
f.prototype.addInstances = function(r, t) {
  !t && this.bvh && console.warn("InstancedMesh2: if `computeBVH()` has already been called, it is better to valorize the instances in the `onCreation` callback for better performance.");
  const e = this._freeIds;
  if (e.length > 0) {
    let s = -1;
    const o = Math.min(e.length, r), a = e.length - o;
    for (let c = e.length - 1; c >= a; c--) {
      const h = e[c];
      h > s && (s = h), this.addInstance(h, t);
    }
    e.length -= o, r -= o, this._instancesArrayCount = Math.max(s + 1, this._instancesArrayCount);
  }
  const n = this._instancesArrayCount, i = n + r;
  this.setInstancesArrayCount(i);
  for (let s = n; s < i; s++)
    this.addInstance(s, t);
  return this;
};
f.prototype.addInstance = function(r, t) {
  this._instancesCount++, this.setActiveAndVisibilityAt(r, true);
  const e = this.instances ? this.clearInstance(this.instances[r]) : this.clearTempInstance(r);
  t ? (t(e, r), e.updateMatrix()) : e.setMatrixIdentity(), this.bvh?.insert(r);
};
f.prototype.removeInstances = function(...r) {
  const t = this._freeIds, e = this.bvh;
  for (const n of r)
    n < this._instancesArrayCount && this.getActiveAt(n) && (this.setActiveAt(n, false), t.push(n), e?.delete(n), this._instancesCount--);
  for (let n = this._instancesArrayCount - 1; n >= 0 && !this.getActiveAt(n); n--)
    this._instancesArrayCount--;
  return this;
};
f.prototype.clearInstances = function() {
  if (this._instancesCount = 0, this._instancesArrayCount = 0, this._freeIds.length = 0, this.bvh?.clear(), this.LODinfo)
    for (const r of this.LODinfo.objects)
      r.count = 0;
  return this;
};
f.prototype.getObjectLODIndexForDistance = function(r, t) {
  for (let e = r.length - 1; e > 0; e--) {
    const n = r[e], i = n.distance - n.distance * n.hysteresis;
    if (t >= i) return e;
  }
  return 0;
};
f.prototype.setFirstLODDistance = function(r) {
  if (this._parentLOD)
    throw new Error("Cannot create LOD for this InstancedMesh2.");
  return this.LODinfo || (this.LODinfo = { render: null, shadowRender: null, objects: [this] }), this.LODinfo.render || (this.LODinfo.render = {
    levels: [{ distance: r, hysteresis: 0, object: this }],
    // hysteresis is always 0 at first level
    count: [0]
  }), this;
};
f.prototype.addLOD = function(r, t, e = 0, n = 0) {
  if (this._parentLOD)
    throw new Error("Cannot create LOD for this InstancedMesh2.");
  if (!this.LODinfo?.render && e === 0)
    throw new Error('Cannot set distance to 0 for the first LOD. Call "setFirstLODDistance" method before use "addLOD".');
  return this.setFirstLODDistance(0), this.addLevel(this.LODinfo.render, r, t, e, n), this;
};
f.prototype.addShadowLOD = function(r, t = 0, e = 0) {
  if (this._parentLOD)
    throw new Error("Cannot create LOD for this InstancedMesh2.");
  this.LODinfo || (this.LODinfo = { render: null, shadowRender: null, objects: [this] }), this.LODinfo.shadowRender || (this.LODinfo.shadowRender = { levels: [], count: [] });
  const n = this.addLevel(this.LODinfo.shadowRender, r, null, t, e);
  return n.castShadow = true, this.castShadow = true, this;
};
f.prototype.addLevel = function(r, t, e, n, i) {
  const s = this.LODinfo.objects, o = r.levels;
  let a, c;
  n = n ** 2;
  const h = s.findIndex((u) => u.geometry === t);
  if (h === -1) {
    const u = { capacity: this._capacity, renderer: this._renderer };
    c = new f(t, e ?? new ShaderMaterial(), u, this), c.frustumCulled = false, this.patchLevel(c), s.push(c), this.add(c);
  } else
    c = s[h], e && (c.material = e);
  for (a = 0; a < o.length && !(n < o[a].distance); a++)
    ;
  return o.splice(a, 0, { distance: n, hysteresis: i, object: c }), r.count.push(0), c;
};
f.prototype.updateLevel = function(r, t, e, n) {
  if (!r) throw new Error("Render list is invalid.");
  const i = r.levels[t];
  if (!i) throw new Error("Cannot update an empty LOD.");
  if (e != null && !Number.isNaN(e)) {
    const s = e ** 2;
    i.distance = s;
  }
  return n != null && !Number.isNaN(n) && (i.hysteresis = n), this;
};
f.prototype.updateLOD = function(r, t, e) {
  const n = this?.LODinfo?.render;
  if (r === 0) throw new Error("Cannot change distance for LOD0. It is the main mesh and must stay at 0.");
  return this.updateLevel(n, r, t, e);
};
f.prototype.updateShadowLOD = function(r, t, e) {
  return this.updateLevel(this.LODinfo?.shadowRender, r, t, e);
};
f.prototype.updateAllLevels = function(r, t, e) {
  if (!r?.levels) throw new Error("Invalid LOD list.");
  const n = r.levels, i = this.LODinfo?.render === r, s = i ? 1 : 0;
  i && (n[0].distance = 0);
  const o = t?.length > 0;
  let a = [];
  o && (a = i && t[0] === 0 ? t.slice(1, Math.min(n.length, t.length)) : t.slice(0, Math.min(n.length - s, t.length)), a.every((h, u) => {
    if (u > 0 && h <= a[u - 1]) throw new Error(`LOD distances must be strictly increasing: d[${u - 1}]=${a[u - 1]} < d[${u}]=${h}`);
    return true;
  }));
  const c = o ? a.length : n.length - s;
  for (let h = 0; h < c; h++) {
    const u = o ? a[h] : void 0, l = Array.isArray(e) ? e[h] : e;
    this.updateLevel(r, s + h, u, l);
  }
  return this;
};
f.prototype.updateAllLOD = function(r, t) {
  return this.updateAllLevels(this.LODinfo?.render, r, t);
};
f.prototype.updateAllShadowLOD = function(r, t) {
  return this.updateAllLevels(this.LODinfo?.shadowRender, r, t);
};
f.prototype.disposeLOD = function(r) {
  r.geometry.dispose();
  const t = r.material;
  if (Array.isArray(t)) for (const e of t) e.dispose();
  else t.dispose();
};
f.prototype.removeLOD = function(r, t = true) {
  const e = this.LODinfo, n = e?.render;
  if (!n?.levels) throw new Error("Invalid LOD list.");
  const i = n.levels.length;
  if (r < 0 || r >= i) throw new Error("Level index OOB");
  if (i > 1 && r === 0) throw new Error("Cannot remove LOD0 while others exist");
  const [s] = n.levels.splice(r, 1);
  n.count?.splice?.(r, 1), n.levels.length <= 1 && (e.render = null);
  const o = s.object, a = this.LODinfo?.shadowRender;
  if (a?.levels && r < a.levels.length && (a.levels.splice(r, 1), a.count?.splice?.(r, 1), a.levels.length === 0 && (this.LODinfo.shadowRender = null)), t && o !== this)
    try {
      this.remove(o);
      const c = e.objects?.indexOf(o) ?? -1;
      c !== -1 && e.objects.splice(c, 1), this.disposeLOD(o);
    } catch (c) {
      console.error(c);
    }
  return this;
};
f.prototype.patchLevel = function(r) {
  Object.defineProperty(r, "renderOrder", {
    get() {
      return this._parentLOD.renderOrder;
    }
  }), Object.defineProperty(r, "_lastRenderInfo", {
    get() {
      return this._parentLOD._lastRenderInfo;
    }
  }), Object.defineProperty(r, "matricesTexture", {
    get() {
      return this._parentLOD.matricesTexture;
    }
  }), Object.defineProperty(r, "colorsTexture", {
    get() {
      return this._parentLOD.colorsTexture;
    }
  }), Object.defineProperty(r, "uniformsTexture", {
    get() {
      return this._parentLOD.uniformsTexture;
    }
  }), Object.defineProperty(r, "morphTexture", {
    // TODO check if it's correct
    get() {
      return this._parentLOD.morphTexture;
    }
  }), Object.defineProperty(r, "boneTexture", {
    get() {
      return this._parentLOD.boneTexture;
    }
  }), Object.defineProperty(r, "skeleton", {
    get() {
      return this._parentLOD.skeleton;
    }
  }), Object.defineProperty(r, "bindMatrixInverse", {
    get() {
      return this._parentLOD.bindMatrixInverse;
    }
  }), Object.defineProperty(r, "bindMatrix", {
    get() {
      return this._parentLOD.bindMatrix;
    }
  });
};
var de = new Mesh();
f.prototype.getMorphAt = function(r, t = de) {
  const e = t.morphTargetInfluences, n = this.morphTexture.source.data.data, i = e.length + 1, s = r * i + 1;
  for (let o = 0; o < e.length; o++)
    e[o] = n[s + o];
  return t;
};
f.prototype.setMorphAt = function(r, t) {
  const e = t.morphTargetInfluences, n = e.length + 1;
  this.morphTexture === null && !this._parentLOD && (this.morphTexture = new DataTexture(new Float32Array(n * this._capacity), n, this._capacity, RedFormat, FloatType));
  const i = this.morphTexture.source.data.data;
  let s = 0;
  for (const c of e)
    s += c;
  const o = this._geometry.morphTargetsRelative ? 1 : 1 - s, a = n * r;
  i[a] = o, i.set(e, a + 1), this.morphTexture.needsUpdate = true;
};
var rt = [];
var et = new Mesh();
var pe = new Ray();
var wt = new Vector3();
var Ct = new Vector3();
var St = new Matrix4();
var Mt = new Sphere();
f.prototype.raycast = function(r, t) {
  if (this._parentLOD || !this.material || this._instancesArrayCount === 0 || !this.instanceIndex) return;
  et.geometry = this._geometry, et.material = this.material;
  const e = r.ray, n = r.near, i = r.far;
  St.copy(this.matrixWorld).invert(), Ct.setFromMatrixScale(this.matrixWorld), wt.copy(r.ray.direction).multiply(Ct);
  const s = wt.length();
  r.ray = pe.copy(r.ray).applyMatrix4(St), r.near /= s, r.far /= s, this.raycastInstances(r, t), r.ray = e, r.near = n, r.far = i;
};
f.prototype.raycastInstances = function(r, t) {
  if (this.bvh)
    this.bvh.raycast(r, (e) => this.checkObjectIntersection(r, e, t));
  else {
    if (this.boundingSphere === null && this.computeBoundingSphere(), Mt.copy(this.boundingSphere), !r.ray.intersectsSphere(Mt)) return;
    const e = this.instanceIndex.array, i = this.raycastOnlyFrustum && this._perObjectFrustumCulled ? this.count : this._instancesArrayCount;
    for (let s = 0; s < i; s++)
      this.checkObjectIntersection(r, e[s], t);
  }
};
f.prototype.checkObjectIntersection = function(r, t, e) {
  if (!(t > this._instancesArrayCount || !this.getActiveAndVisibilityAt(t))) {
    this.getMatrixAt(t, et.matrixWorld), et.raycast(r, rt);
    for (const n of rt)
      n.instanceId = t, n.object = this, e.push(n);
    rt.length = 0;
  }
};
f.prototype.initSkeleton = function(r, t = true) {
  if (r && this.skeleton !== r && !this._parentLOD) {
    const e = r.bones;
    if (this.skeleton = r, this.bindMatrix = new Matrix4(), this.bindMatrixInverse = new Matrix4(), this.boneTexture = new J(Float32Array, 4, 4 * e.length, this._capacity), t)
      for (const n of e)
        n.matrixAutoUpdate = false, n.matrixWorldAutoUpdate = false;
    this.materialsNeedsUpdate();
  }
};
f.prototype.setBonesAt = function(r, t = true, e) {
  const n = this.skeleton;
  if (!n)
    throw new Error('"setBonesAt" cannot be called before "initSkeleton"');
  const i = n.bones, s = n.boneInverses;
  for (let o = 0, a = i.length; o < a; o++) {
    const c = i[o];
    t && (e?.has(c.name) || c.updateMatrix(), c.matrixWorld.multiplyMatrices(c.parent.matrixWorld, c.matrix)), this.multiplyBoneMatricesAt(r, o, c.matrixWorld, s[o]);
  }
  this.boneTexture.enqueueUpdate(r);
};
f.prototype.multiplyBoneMatricesAt = function(r, t, e, n) {
  const i = (r * this.skeleton.bones.length + t) * 16, s = e.elements, o = n.elements, a = this.boneTexture._data, c = s[0], h = s[4], u = s[8], l = s[12], d = s[1], p = s[5], m2 = s[9], x = s[13], g2 = s[2], y = s[6], w2 = s[10], I = s[14], O2 = s[3], L = s[7], U2 = s[11], C = s[15], A = o[0], b = o[4], v2 = o[8], B2 = o[12], F = o[1], E2 = o[5], P = o[9], $2 = o[13], G2 = o[2], q2 = o[6], V2 = o[10], W2 = o[14], k2 = o[3], K = o[7], Y2 = o[11], H2 = o[15];
  a[i + 0] = c * A + h * F + u * G2 + l * k2, a[i + 4] = c * b + h * E2 + u * q2 + l * K, a[i + 8] = c * v2 + h * P + u * V2 + l * Y2, a[i + 12] = c * B2 + h * $2 + u * W2 + l * H2, a[i + 1] = d * A + p * F + m2 * G2 + x * k2, a[i + 5] = d * b + p * E2 + m2 * q2 + x * K, a[i + 9] = d * v2 + p * P + m2 * V2 + x * Y2, a[i + 13] = d * B2 + p * $2 + m2 * W2 + x * H2, a[i + 2] = g2 * A + y * F + w2 * G2 + I * k2, a[i + 6] = g2 * b + y * E2 + w2 * q2 + I * K, a[i + 10] = g2 * v2 + y * P + w2 * V2 + I * Y2, a[i + 14] = g2 * B2 + y * $2 + w2 * W2 + I * H2, a[i + 3] = O2 * A + L * F + U2 * G2 + C * k2, a[i + 7] = O2 * b + L * E2 + U2 * q2 + C * K, a[i + 11] = O2 * v2 + L * P + U2 * V2 + C * Y2, a[i + 15] = O2 * B2 + L * $2 + U2 * W2 + C * H2;
};
f.prototype.getUniformAt = function(r, t, e) {
  if (!this.uniformsTexture)
    throw new Error(`Before get/set uniform, it's necessary to use "initUniformsPerInstance".`);
  return this.uniformsTexture.getUniformAt(r, t, e);
};
f.prototype.setUniformAt = function(r, t, e) {
  if (!this.uniformsTexture)
    throw new Error(`Before get/set uniform, it's necessary to use "initUniformsPerInstance".`);
  this.uniformsTexture.setUniformAt(r, t, e), this.uniformsTexture.enqueueUpdate(r);
};
f.prototype.initUniformsPerInstance = function(r) {
  if (!this._parentLOD) {
    const { channels: t, pixelsPerInstance: e, uniformMap: n, fetchInFragmentShader: i } = this.getUniformSchemaResult(r);
    this.uniformsTexture = new J(Float32Array, t, e, this._capacity, n, i), this.materialsNeedsUpdate();
  }
};
f.prototype.getUniformSchemaResult = function(r) {
  let t = 0;
  const e = /* @__PURE__ */ new Map(), n = [], i = r.vertex ?? {}, s = r.fragment ?? {};
  let o = true;
  for (const u in i) {
    const l = i[u], d = this.getUniformSize(l);
    t += d, n.push({ name: u, type: l, size: d }), o = false;
  }
  for (const u in s)
    if (!i[u]) {
      const l = s[u], d = this.getUniformSize(l);
      t += d, n.push({ name: u, type: l, size: d });
    }
  n.sort((u, l) => l.size - u.size);
  const a = [];
  for (const { name: u, size: l, type: d } of n) {
    const p = this.getUniformOffset(l, a);
    e.set(u, { offset: p, size: l, type: d });
  }
  const c = Math.ceil(t / 4);
  return { channels: Math.min(t, 4), pixelsPerInstance: c, uniformMap: e, fetchInFragmentShader: o };
};
f.prototype.getUniformOffset = function(r, t) {
  if (r < 4) {
    for (let n = 0; n < t.length; n++)
      if (t[n] + r <= 4) {
        const i = n * 4 + t[n];
        return t[n] += r, i;
      }
  }
  const e = t.length * 4;
  for (; r > 0; r -= 4)
    t.push(r);
  return e;
};
f.prototype.getUniformSize = function(r) {
  switch (r) {
    case "float":
      return 1;
    case "vec2":
      return 2;
    case "vec3":
      return 3;
    case "vec4":
      return 4;
    case "mat3":
      return 9;
    case "mat4":
      return 16;
    default:
      throw new Error(`Invalid uniform type: ${r}`);
  }
};
var me = `#ifdef USE_INSTANCING_INDIRECT\r
  attribute uint instanceIndex;\r
  uniform highp sampler2D matricesTexture;  

  mat4 getInstancedMatrix() {\r
    int size = textureSize( matricesTexture, 0 ).x;\r
    int j = int( instanceIndex ) * 4;\r
    int x = j % size;\r
    int y = j / size;\r
    vec4 v1 = texelFetch( matricesTexture, ivec2( x, y ), 0 );\r
    vec4 v2 = texelFetch( matricesTexture, ivec2( x + 1, y ), 0 );\r
    vec4 v3 = texelFetch( matricesTexture, ivec2( x + 2, y ), 0 );\r
    vec4 v4 = texelFetch( matricesTexture, ivec2( x + 3, y ), 0 );\r
    return mat4( v1, v2, v3, v4 );\r
  }\r
#endif`;
var xe = `#ifdef USE_INSTANCING_COLOR_INDIRECT\r
  uniform highp sampler2D colorsTexture;

  vec4 getColorTexture() {\r
    int size = textureSize( colorsTexture, 0 ).x;\r
    int j = int( instanceIndex );\r
    int x = j % size;\r
    int y = j / size;\r
    return texelFetch( colorsTexture, ivec2( x, y ), 0 );\r
  }\r
#endif`;
var _e = `#ifdef USE_INSTANCING_INDIRECT\r
  mat4 instanceMatrix = getInstancedMatrix();

  #ifdef USE_INSTANCING_COLOR_INDIRECT\r
    vColor *= getColorTexture();\r
  #endif\r
#endif`;
var ge = `#ifdef USE_INSTANCING_COLOR_INDIRECT\r
  #ifdef USE_VERTEX_COLOR\r
    vColor = vec4( color );\r
  #else\r
    vColor = vec4( 1.0 );\r
  #endif\r
#endif`;
var ye = `#ifdef USE_SKINNING\r
  uniform mat4 bindMatrix;\r
  uniform mat4 bindMatrixInverse;\r
  uniform highp sampler2D boneTexture;

  #ifdef USE_INSTANCING_SKINNING\r
    uniform int bonesPerInstance;\r
  #endif

  mat4 getBoneMatrix( const in float i ) {\r
    int size = textureSize( boneTexture, 0 ).x;

    #ifdef USE_INSTANCING_SKINNING\r
      int j = ( bonesPerInstance * int( instanceIndex ) + int( i ) ) * 4;\r
    #else\r
      int j = int( i ) * 4;\r
    #endif

    int x = j % size;\r
    int y = j / size;\r
    vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );\r
    vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );\r
    vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );\r
    vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );\r
    return mat4( v1, v2, v3, v4 );\r
  }\r
#endif`;
ShaderChunk.instanced_pars_vertex = me;
ShaderChunk.instanced_color_pars_vertex = xe;
ShaderChunk.instanced_vertex = _e;
ShaderChunk.instanced_color_vertex = ge;
function lt(r) {
  return r.replace("#ifdef USE_INSTANCING", "#if defined USE_INSTANCING || defined USE_INSTANCING_INDIRECT");
}
ShaderChunk.project_vertex = lt(ShaderChunk.project_vertex);
ShaderChunk.worldpos_vertex = lt(ShaderChunk.worldpos_vertex);
ShaderChunk.defaultnormal_vertex = lt(ShaderChunk.defaultnormal_vertex);
ShaderChunk.batching_pars_vertex = ShaderChunk.batching_pars_vertex.concat(`
#include <instanced_pars_vertex>`);
ShaderChunk.color_pars_vertex = ShaderChunk.color_pars_vertex.concat(`
#include <instanced_color_pars_vertex>`);
ShaderChunk.batching_vertex = ShaderChunk.batching_vertex.concat(`
#include <instanced_vertex>`);
ShaderChunk.skinning_pars_vertex = ye;
ShaderChunk.morphinstance_vertex && (ShaderChunk.morphinstance_vertex = ShaderChunk.morphinstance_vertex.replaceAll("gl_InstanceID", "instanceIndex"));

// src/gl/forest.js
var trees = define_TREES_default;
function meshLevel({ vertices, indices, colors }) {
  const g2 = new BufferGeometry();
  g2.setAttribute("position", new Float32BufferAttribute(vertices, 3));
  g2.setAttribute("color", new Float32BufferAttribute(colors, 3));
  g2.setIndex(indices);
  g2.computeVertexNormals();
  return g2;
}
function card(model) {
  const image = document.createElement("canvas");
  image.width = image.height = 128;
  const ctx = image.getContext("2d"), { vertices: v2, indices, colors } = model;
  for (let i = 0; i < indices.length; i += 3) {
    ctx.beginPath();
    for (let j2 = i; j2 < i + 3; j2++) {
      const n = indices[j2] * 3;
      ctx.lineTo(64 + v2[n] * 10, 128 - v2[n + 1] * 10);
    }
    ctx.fillStyle = new Color().fromArray(colors, indices[i] * 3).getStyle();
    ctx.fill();
  }
  const tex = new CanvasTexture(image);
  tex.colorSpace = SRGBColorSpace;
  const mat = new MeshBasicMaterial({ map: tex, alphaTest: 0.38, side: DoubleSide });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `
      vec3 across=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));
      vec3 transformed=across*position.x+vec3(0.,position.y,0.);
    `);
  };
  return mat;
}
function forest(scene, map, renderer) {
  if (!map.plants || !phaseOn(3, "foliage")) return;
  const { data, kinds } = map.plants;
  const rows = [], cold = map.meta.id === "snow";
  let seen = 0;
  for (const { name, chunks } of kinds) {
    if (!/^(pine|thorn|oak|douglas|larch|birch|ponderosa|broadleaf|kapok|.*palm)$/.test(name)) continue;
    for (let j2 = 0; j2 < chunks.length; j2 += 4) {
      for (let i = chunks[j2]; i < chunks[j2] + chunks[j2 + 1]; i++) {
        const k2 = i * 4;
        if (data[k2 + 2] <= 0) continue;
        const at = seen < 12e3 ? seen : Math.floor(data[k2 + 3] * (seen + 1));
        if (at < 12e3) rows[at] = k2;
        seen++;
      }
    }
  }
  if (!rows.length) return;
  const model = trees[+cold], near = meshLevel(model[0]), mid = meshLevel(model[1]);
  const far = new PlaneGeometry(12.8, 12.8).translate(0, 6.4, 0);
  const mat = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const batch = new f(near, mat, { capacity: rows.length, renderer });
  batch.addLOD(mid, mat, lowLod ? 24 : 40, 0.1);
  batch.addLOD(far, card(model[0]), lowLod ? 60 : 108, 0.1);
  batch.addShadowLOD(mid, 0);
  batch.addShadowLOD(far, 40, 0.1);
  batch.addInstances(rows.length, (item, i) => {
    const k2 = rows[i], x = data[k2], z = data[k2 + 1];
    item.position.set(x, map.solidAt(x, z) - 0.18, z);
    item.scale.setScalar(data[k2 + 2] * (cold ? 1.25 : 0.9));
  });
  batch.computeBVH({ margin: 0 });
  scene.add(batch);
}

// src/gl/traveller.js
function avatar(scene, asset) {
  if (!asset) {
    const body2 = new Mesh(new CapsuleGeometry(0.29, 1.1, 4, 8), new MeshLambertMaterial({ color: 15065301 }));
    scene.add(body2);
    return (dt, p) => body2.position.set(p.x, p.y + 0.84, p.z);
  }
  const { bytes, meta } = asset, m2 = meta.lod[1], n = m2.vertices, geo = new BufferGeometry();
  const data = new DataView(bytes, 4096 + m2.v);
  function attribute(name, size2, off, stride, read, scale = 1) {
    const a = new Float32Array(size2 * n);
    for (let i = 0; i < n; i++) for (let j2 = 0; j2 < size2; j2++) a[i * size2 + j2] = data[read](32 * i + off + j2 * stride, true) / scale;
    geo.setAttribute(name, new BufferAttribute(a, size2));
  }
  attribute("position", 3, 0, 4, "getFloat32");
  attribute("normal", 3, 12, 1, "getInt8", 127);
  attribute("uv", 2, 20, 2, "getUint16", 65535);
  attribute("joint", 4, 24, 1, "getUint8");
  attribute("weight", 4, 28, 1, "getUint8", 255);
  geo.setIndex(new BufferAttribute(new Uint16Array(bytes, 4096 + m2.i, m2.indices), 1));
  const { size, offset } = meta.textures[0];
  const tex = new DataTexture(new Uint8Array(bytes, 4096 + offset, size * size * 4), size, size);
  tex.colorSpace = SRGBColorSpace;
  tex.magFilter = LinearFilter;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  const motion = new TravellerMotion(meta, bytes, 4096), u = new Float32Array(TRAVELLER_FLOATS);
  const fu = new Float32Array(32), world = {};
  const mat = new ShaderMaterial({
    uniforms: { bones: { value: u.subarray(PALETTE_OFFSET) }, albedo: { value: tex } },
    vertexShader: `
      attribute vec4 joint,weight;
      uniform mat4 bones[24];
      varying vec2 coord;varying float light;
      void main(){
        ivec4 j=ivec4(joint);
        mat4 skin=bones[j.x]*weight.x+bones[j.y]*weight.y+bones[j.z]*weight.z+bones[j.w]*weight.w;
        coord=uv;
        vec3 n=normalize(mat3(modelMatrix*skin)*normal);
        light=.54+.65*max(0.,dot(n,vec3(.41,.83,.37)));
        gl_Position=projectionMatrix*modelViewMatrix*skin*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform sampler2D albedo;
      varying vec2 coord; varying float light;
      void main(){
        gl_FragColor=vec4(texture2D(albedo,coord).rgb*light,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const body = new Mesh(geo, mat);
  body.frustumCulled = false;
  scene.add(body);
  return (dt, p, c) => {
    fu[17] = +p.fast;
    motion.step(dt, p, fu, world, c, u);
    body.position.set(p.x, p.y, p.z);
    body.rotation.y = -p.yaw;
  };
}

// src/gl/fallback.js
function landscape(scene, map) {
  const tile = map.size / 16, n = lowLod ? 16 : 32;
  const grain = new Uint8Array(128 * 128 * 4);
  for (let k2 = 0; k2 < grain.length; k2 += 4) {
    const v2 = 166 + Math.floor(Math.abs(Math.sin(k2 * 22.31) * 6539) % 90);
    grain[k2] = grain[k2 + 1] = grain[k2 + 2] = v2;
    grain[k2 + 3] = 255;
  }
  const flecks = new DataTexture(grain, 128, 128);
  flecks.wrapS = flecks.wrapT = RepeatWrapping;
  flecks.repeat.set(16, 16);
  flecks.magFilter = LinearFilter;
  flecks.minFilter = LinearMipmapLinearFilter;
  flecks.generateMipmaps = true;
  flecks.needsUpdate = true;
  const mat = new MeshLambertMaterial({ vertexColors: true, map: flecks });
  const grass = new Color(map.meta.id === "jungle" ? 5472319 : 10069077);
  const rock = new Color(8878442), sand = new Color(14399350), snow = new Color(15988222);
  const c = new Color(), water = new Color(4685458);
  for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const g2 = new PlaneGeometry(tile, tile, n, n).rotateX(-Math.PI / 2);
    const p = g2.attributes.position, colors = new Float32Array(p.count * 3);
    const cx = (x + 0.5) * tile, cz = (z + 0.5) * tile;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) + cx, b = p.getZ(i) + cz, h = map.solidAt(a, b);
      const wet = map._bilinear(map.layers, a, b, 4, 3);
      p.setY(i, h + wet);
      c.copy(grass).lerp(sand, Math.min(1, map._bilinear(map.layers, a, b, 4, 0) * 2));
      c.multiplyScalar(0.76 + 0.14 * Math.sin(a * 0.114 + b * 0.073) + 0.12 * Math.cos(b * 0.18 - a * 0.12));
      if (terrainDetail) {
        const slope = Math.hypot(map.solidAt(a + 3, b) - h, map.solidAt(a, b + 3) - h) / 3;
        c.lerp(rock, MathUtils.smoothstep(slope, 0.35, 0.95));
        c.lerp(snow, Math.min(1, map._bilinear(map.layers, a, b, 4, 1) * 6) * (1 - MathUtils.smoothstep(slope, 0.4, 1)));
      }
      c.lerp(water, Math.min(1, wet * 3)).toArray(colors, i * 3);
    }
    g2.setAttribute("color", new BufferAttribute(colors, 3));
    g2.computeVertexNormals();
    const patch = new Mesh(g2, mat);
    patch.position.set(cx, 0, cz);
    patch.receiveShadow = true;
    scene.add(patch);
  }
}
function explore({ canvas, map, asset, around, player, camera, touch, shell }) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new Scene(), eye = new PerspectiveCamera(65, 1, 0.05, 700);
  scene.background = new Color(12113375);
  scene.fog = new FogExp2(scene.background, 38e-4);
  const sun = new DirectionalLight(16772296, 1.85);
  scene.add(sun, sun.target, new HemisphereLight(15398399, 11707268, 1.6));
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, { left: -65, right: 65, bottom: -65, top: 65, far: 320 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.15;
  renderer.shadowMap.enabled = !lowLod;
  renderer.shadowMap.autoUpdate = false;
  landscape(scene, map);
  forest(scene, map, renderer);
  const pose = avatar(scene, asset), floor = around.floorAt;
  const style = document.createElement("style");
  style.textContent = ".tc-pad,.tc-size,.tc-page,.tc-sel,.tc-sword,.tc-more,.tc-meter,.tc-aim{display:none!important}";
  document.head.appendChild(style);
  camera.zeroToOne = false;
  camera.far = 700;
  let width = 0, height = 0, frames = 0, elapsed = 0;
  function reset() {
    const [x, z] = map.meta.start;
    player.place(x, floor(x, z), z, map.meta.startYaw || 0);
    camera.snap(player);
    renderer.shadowMap.needsUpdate = true;
  }
  reset();
  return { reset, draw(t, ms) {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
    }
    const dt = Math.min(0.05, ms * 1e-3), { x, z } = player;
    around.collision?.update(x, z);
    around.solid = floor(x, z);
    around.water = map._bilinear(map.layers, x, z, 4, 3);
    around.slopeX = (floor(x + 0.7, z) - floor(x - 0.7, z)) / 1.4;
    around.slopeZ = (floor(x, z + 0.7) - floor(x, z - 0.7)) / 1.4;
    player.update(dt, touch, camera.yaw, around, camera.pitch);
    player.stormWall(dt, map.size, 80, null);
    touch.setFlying(player.flying, player.fast);
    camera.update(dt, touch.lookDX, touch.lookDY, player, width / Math.max(1, height), floor);
    touch.take(t);
    eye.matrixWorld.fromArray(camera.view).invert();
    eye.matrixWorld.decompose(eye.position, eye.quaternion, eye.scale);
    eye.projectionMatrix.fromArray(camera.proj);
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    if (renderer.shadowMap.needsUpdate || Math.hypot(x - sun.target.position.x, z - sun.target.position.z) > 25) {
      sun.target.position.set(x, around.solid, z);
      sun.position.set(x + 62, around.solid + 115, z + 48);
      renderer.shadowMap.needsUpdate = true;
    }
    pose(dt, player, camera);
    renderer.render(scene, eye);
    elapsed += ms;
    if (++frames === 15) {
      if (shell.meterOn) shell.meter(`WebGL2 \xB7 ${(15e3 / elapsed).toFixed(1)} fps \xB7 ${renderer.info.render.calls} draws`);
      frames = elapsed = 0;
    }
  }, dispose() {
    style.remove();
    const resources = /* @__PURE__ */ new Set();
    scene.traverse((o) => {
      if (o.geometry) resources.add(o.geometry);
      if (o.material) {
        resources.add(o.material);
        if (o.material.map) resources.add(o.material.map);
        if (o.material.uniforms?.albedo) resources.add(o.material.uniforms.albedo.value);
      }
      if (o.isInstancedMesh) resources.add(o);
    });
    for (const r of resources) r.dispose();
    sun.shadow.dispose();
    renderer.dispose();
  } };
}
export {
  explore
};
