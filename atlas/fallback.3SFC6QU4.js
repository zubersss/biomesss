import {
  LIGHT,
  PALETTE_OFFSET,
  STRIDE,
  SunLight,
  TRAVELLER_FLOATS,
  TravellerMotion,
  WeatherBudget,
  WindWake,
  fluidSlices,
  fluidUrl,
  lightCharge,
  radiusOf,
  rainDemo,
  reach,
  tempest,
  weatherOn,
  windProfile
} from "./chunk.4SOEJMIJ.js";
import {
  AdditiveBlending,
  AlwaysDepth,
  AttachedBindMode,
  BackSide,
  BasicDepthPacking,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CapsuleGeometry,
  Color,
  ColorManagement,
  DataTexture,
  DepthStencilFormat,
  DepthTexture,
  DetachedBindMode,
  DirectionalLight,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  EventDispatcher,
  Float32BufferAttribute,
  FloatType,
  FogExp2,
  FrontSide,
  Frustum,
  GLBufferAttribute,
  HalfFloatType,
  HemisphereLight,
  IcosahedronGeometry,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  InstancedInterleavedBuffer,
  IntType,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  Layers,
  LinearFilter,
  LinearMipmapLinearFilter,
  LinearSRGBColorSpace,
  Material,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NearestFilter,
  NoBlending,
  NoColorSpace,
  NoToneMapping,
  Object3D,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  REVISION,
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
  Texture,
  Triangle,
  Uniform,
  UnsignedByteType,
  UnsignedInt248Type,
  UnsignedIntType,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
  WebGLUtils,
  dawn,
  define_TREES_default,
  film,
  flightTrails,
  lantern,
  lightPower,
  lowLod,
  phaseOn,
  pilot,
  sward,
  terrainDetail,
  twilight,
  wideLight
} from "./chunk.MCAGYXDS.js";

// ../biomesss/node_modules/bvh.js/build/index.js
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
        const C2 = i[d];
        r > 0 && w(C2, r);
        const L = { box: C2, object: t[d], parent: h };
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
        const b = i[I], C2 = b[0], L = b[1], P2 = b[2], j2 = b[3], F = b[4], T2 = b[5];
        h[0] > C2 && (h[0] = C2), h[1] < L && (h[1] = L), h[2] > P2 && (h[2] = P2), h[3] < j2 && (h[3] = j2), h[4] > F && (h[4] = F), h[5] < T2 && (h[5] = T2);
        const N2 = (L + C2) * 0.5, R2 = (j2 + P2) * 0.5, z = (T2 + F) * 0.5;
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
              const C2 = t[h];
              t[h] = t[p], t[p] = C2;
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

// ../biomesss/node_modules/@three.ez/instanced-mesh/build/index.js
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
    const t = this.owner, e = this.position, n = this.quaternion, i = this.scale, s = t.matricesTexture._data, o = this.id, a = o * 16, c = n._x, h = n._y, u = n._z, l = n._w, d = c + c, p = h + h, m2 = u + u, x = c * d, g2 = c * p, y = c * m2, w2 = h * p, I = h * m2, O2 = u * m2, L = l * d, U2 = l * p, C2 = l * m2, A = i.x, b = i.y, v2 = i.z;
    s[a + 0] = (1 - (w2 + O2)) * A, s[a + 1] = (g2 + C2) * A, s[a + 2] = (y - U2) * A, s[a + 3] = 0, s[a + 4] = (g2 - C2) * b, s[a + 5] = (1 - (x + O2)) * b, s[a + 6] = (I + L) * b, s[a + 7] = 0, s[a + 8] = (y + U2) * v2, s[a + 9] = (I - L) * v2, s[a + 10] = (1 - (x + w2)) * v2, s[a + 11] = 0, s[a + 12] = e.x, s[a + 13] = e.y, s[a + 14] = e.z, s[a + 15] = 1, t.matricesTexture.enqueueUpdate(o), t.bvh && t.autoUpdateBVH && t.bvh.move(o);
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
    const s = t * 16, o = this.matricesTexture._data, a = o[s + 0], c = o[s + 1], h = o[s + 2], u = o[s + 3], l = o[s + 4], d = o[s + 5], p = o[s + 6], m2 = o[s + 7], x = o[s + 8], g2 = o[s + 9], y = o[s + 10], w2 = o[s + 11], I = o[s + 12], O2 = o[s + 13], L = o[s + 14], U2 = o[s + 15], C2 = e.center, A = n.x, b = n.y, v2 = n.z, B2 = 1 / (u * A + m2 * b + w2 * v2 + U2);
    C2.x = (a * A + l * b + x * v2 + I) * B2, C2.y = (c * A + d * b + g2 * v2 + O2) * B2, C2.z = (h * A + p * b + y * v2 + L) * B2;
    const F = a * a + c * c + h * h, E2 = l * l + d * d + p * p, P2 = x * x + g2 * g2 + y * y;
    e.radius = i * Math.sqrt(Math.max(F, E2, P2));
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
  const i = (r * this.skeleton.bones.length + t) * 16, s = e.elements, o = n.elements, a = this.boneTexture._data, c = s[0], h = s[4], u = s[8], l = s[12], d = s[1], p = s[5], m2 = s[9], x = s[13], g2 = s[2], y = s[6], w2 = s[10], I = s[14], O2 = s[3], L = s[7], U2 = s[11], C2 = s[15], A = o[0], b = o[4], v2 = o[8], B2 = o[12], F = o[1], E2 = o[5], P2 = o[9], $2 = o[13], G5 = o[2], q2 = o[6], V2 = o[10], W2 = o[14], k2 = o[3], K = o[7], Y2 = o[11], H2 = o[15];
  a[i + 0] = c * A + h * F + u * G5 + l * k2, a[i + 4] = c * b + h * E2 + u * q2 + l * K, a[i + 8] = c * v2 + h * P2 + u * V2 + l * Y2, a[i + 12] = c * B2 + h * $2 + u * W2 + l * H2, a[i + 1] = d * A + p * F + m2 * G5 + x * k2, a[i + 5] = d * b + p * E2 + m2 * q2 + x * K, a[i + 9] = d * v2 + p * P2 + m2 * V2 + x * Y2, a[i + 13] = d * B2 + p * $2 + m2 * W2 + x * H2, a[i + 2] = g2 * A + y * F + w2 * G5 + I * k2, a[i + 6] = g2 * b + y * E2 + w2 * q2 + I * K, a[i + 10] = g2 * v2 + y * P2 + w2 * V2 + I * Y2, a[i + 14] = g2 * B2 + y * $2 + w2 * W2 + I * H2, a[i + 3] = O2 * A + L * F + U2 * G5 + C2 * k2, a[i + 7] = O2 * b + L * E2 + U2 * q2 + C2 * K, a[i + 11] = O2 * v2 + L * P2 + U2 * V2 + C2 * Y2, a[i + 15] = O2 * B2 + L * $2 + U2 * W2 + C2 * H2;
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
        gl_FragColor=vec4(texture2D(albedo,coord${pilot ? ",-0.38" : ""}).rgb*light,1.);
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

// ../biomesss/node_modules/quarks.core/dist/quarks.core.esm.js
var _lut = ["00", "01", "02", "03", "04", "05", "06", "07", "08", "09", "0a", "0b", "0c", "0d", "0e", "0f", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "1a", "1b", "1c", "1d", "1e", "1f", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "2a", "2b", "2c", "2d", "2e", "2f", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "3a", "3b", "3c", "3d", "3e", "3f", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "4a", "4b", "4c", "4d", "4e", "4f", "50", "51", "52", "53", "54", "55", "56", "57", "58", "59", "5a", "5b", "5c", "5d", "5e", "5f", "60", "61", "62", "63", "64", "65", "66", "67", "68", "69", "6a", "6b", "6c", "6d", "6e", "6f", "70", "71", "72", "73", "74", "75", "76", "77", "78", "79", "7a", "7b", "7c", "7d", "7e", "7f", "80", "81", "82", "83", "84", "85", "86", "87", "88", "89", "8a", "8b", "8c", "8d", "8e", "8f", "90", "91", "92", "93", "94", "95", "96", "97", "98", "99", "9a", "9b", "9c", "9d", "9e", "9f", "a0", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "aa", "ab", "ac", "ad", "ae", "af", "b0", "b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "b9", "ba", "bb", "bc", "bd", "be", "bf", "c0", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "ca", "cb", "cc", "cd", "ce", "cf", "d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8", "d9", "da", "db", "dc", "dd", "de", "df", "e0", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9", "ea", "eb", "ec", "ed", "ee", "ef", "f0", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "fa", "fb", "fc", "fd", "fe", "ff"];
var _seed = 1234567;
var DEG2RAD = Math.PI / 180;
var RAD2DEG = 180 / Math.PI;
function generateUUID() {
  const d0 = Math.random() * 4294967295 | 0;
  const d1 = Math.random() * 4294967295 | 0;
  const d2 = Math.random() * 4294967295 | 0;
  const d3 = Math.random() * 4294967295 | 0;
  const uuid = _lut[d0 & 255] + _lut[d0 >> 8 & 255] + _lut[d0 >> 16 & 255] + _lut[d0 >> 24 & 255] + "-" + _lut[d1 & 255] + _lut[d1 >> 8 & 255] + "-" + _lut[d1 >> 16 & 15 | 64] + _lut[d1 >> 24 & 255] + "-" + _lut[d2 & 63 | 128] + _lut[d2 >> 8 & 255] + "-" + _lut[d2 >> 16 & 255] + _lut[d2 >> 24 & 255] + _lut[d3 & 255] + _lut[d3 >> 8 & 255] + _lut[d3 >> 16 & 255] + _lut[d3 >> 24 & 255];
  return uuid.toLowerCase();
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function euclideanModulo(n, m2) {
  return (n % m2 + m2) % m2;
}
function mapLinear(x, a1, a2, b1, b2) {
  return b1 + (x - a1) * (b2 - b1) / (a2 - a1);
}
function inverseLerp(x, y, value) {
  if (x !== y) {
    return (value - x) / (y - x);
  } else {
    return 0;
  }
}
function lerp(x, y, t) {
  return (1 - t) * x + t * y;
}
function damp(x, y, lambda, dt) {
  return lerp(x, y, 1 - Math.exp(-lambda * dt));
}
function pingpong(x, length = 1) {
  return length - Math.abs(euclideanModulo(x, length * 2) - length);
}
function smoothstep(x, min, max) {
  if (x <= min)
    return 0;
  if (x >= max)
    return 1;
  x = (x - min) / (max - min);
  return x * x * (3 - 2 * x);
}
function smootherstep(x, min, max) {
  if (x <= min)
    return 0;
  if (x >= max)
    return 1;
  x = (x - min) / (max - min);
  return x * x * x * (x * (x * 6 - 15) + 10);
}
function randInt(low, high) {
  return low + Math.floor(Math.random() * (high - low + 1));
}
function randFloat(low, high) {
  return low + Math.random() * (high - low);
}
function randFloatSpread(range) {
  return range * (0.5 - Math.random());
}
function seededRandom(s) {
  if (s !== void 0)
    _seed = s;
  let t = _seed += 1831565813;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
function degToRad(degrees) {
  return degrees * DEG2RAD;
}
function radToDeg(radians) {
  return radians * RAD2DEG;
}
function isPowerOfTwo(value) {
  return (value & value - 1) === 0 && value !== 0;
}
function ceilPowerOfTwo(value) {
  return Math.pow(2, Math.ceil(Math.log(value) / Math.LN2));
}
function floorPowerOfTwo(value) {
  return Math.pow(2, Math.floor(Math.log(value) / Math.LN2));
}
function setQuaternionFromProperEuler(q2, a, b, c, order) {
  const cos = Math.cos;
  const sin = Math.sin;
  const c2 = cos(b / 2);
  const s2 = sin(b / 2);
  const c13 = cos((a + c) / 2);
  const s13 = sin((a + c) / 2);
  const c1_3 = cos((a - c) / 2);
  const s1_3 = sin((a - c) / 2);
  const c3_1 = cos((c - a) / 2);
  const s3_1 = sin((c - a) / 2);
  switch (order) {
    case "XYX":
      q2.set(c2 * s13, s2 * c1_3, s2 * s1_3, c2 * c13);
      break;
    case "YZY":
      q2.set(s2 * s1_3, c2 * s13, s2 * c1_3, c2 * c13);
      break;
    case "ZXZ":
      q2.set(s2 * c1_3, s2 * s1_3, c2 * s13, c2 * c13);
      break;
    case "XZX":
      q2.set(c2 * s13, s2 * s3_1, s2 * c3_1, c2 * c13);
      break;
    case "YXY":
      q2.set(s2 * c3_1, c2 * s13, s2 * s3_1, c2 * c13);
      break;
    case "ZYZ":
      q2.set(s2 * s3_1, s2 * c3_1, c2 * s13, c2 * c13);
      break;
    default:
      console.warn("../math.MathUtils: .setQuaternionFromProperEuler() encountered an unknown order: " + order);
  }
}
function denormalize(value, array) {
  switch (array.constructor) {
    case Float32Array:
      return value;
    case Uint32Array:
      return value / 4294967295;
    case Uint16Array:
      return value / 65535;
    case Uint8Array:
      return value / 255;
    case Int32Array:
      return Math.max(value / 2147483647, -1);
    case Int16Array:
      return Math.max(value / 32767, -1);
    case Int8Array:
      return Math.max(value / 127, -1);
    default:
      throw new Error("Invalid component type.");
  }
}
function normalize(value, array) {
  switch (array.constructor) {
    case Float32Array:
      return value;
    case Uint32Array:
      return Math.round(value * 4294967295);
    case Uint16Array:
      return Math.round(value * 65535);
    case Uint8Array:
      return Math.round(value * 255);
    case Int32Array:
      return Math.round(value * 2147483647);
    case Int16Array:
      return Math.round(value * 32767);
    case Int8Array:
      return Math.round(value * 127);
    default:
      throw new Error("Invalid component type.");
  }
}
var MathUtils2 = {
  DEG2RAD,
  RAD2DEG,
  generateUUID,
  clamp,
  euclideanModulo,
  mapLinear,
  inverseLerp,
  lerp,
  damp,
  pingpong,
  smoothstep,
  smootherstep,
  randInt,
  randFloat,
  randFloatSpread,
  seededRandom,
  degToRad,
  radToDeg,
  isPowerOfTwo,
  ceilPowerOfTwo,
  floorPowerOfTwo,
  setQuaternionFromProperEuler,
  normalize,
  denormalize
};
var Quaternion2 = class _Quaternion {
  constructor(x = 0, y = 0, z = 0, w2 = 1) {
    this.isQuaternion = true;
    this._x = x;
    this._y = y;
    this._z = z;
    this._w = w2;
  }
  static slerpFlat(dst, dstOffset, src0, srcOffset0, src1, srcOffset1, t) {
    let x0 = src0[srcOffset0 + 0], y0 = src0[srcOffset0 + 1], z0 = src0[srcOffset0 + 2], w0 = src0[srcOffset0 + 3];
    const x1 = src1[srcOffset1 + 0], y1 = src1[srcOffset1 + 1], z1 = src1[srcOffset1 + 2], w1 = src1[srcOffset1 + 3];
    if (t === 0) {
      dst[dstOffset + 0] = x0;
      dst[dstOffset + 1] = y0;
      dst[dstOffset + 2] = z0;
      dst[dstOffset + 3] = w0;
      return;
    }
    if (t === 1) {
      dst[dstOffset + 0] = x1;
      dst[dstOffset + 1] = y1;
      dst[dstOffset + 2] = z1;
      dst[dstOffset + 3] = w1;
      return;
    }
    if (w0 !== w1 || x0 !== x1 || y0 !== y1 || z0 !== z1) {
      let s = 1 - t;
      const cos = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1, dir = cos >= 0 ? 1 : -1, sqrSin = 1 - cos * cos;
      if (sqrSin > Number.EPSILON) {
        const sin = Math.sqrt(sqrSin), len = Math.atan2(sin, cos * dir);
        s = Math.sin(s * len) / sin;
        t = Math.sin(t * len) / sin;
      }
      const tDir = t * dir;
      x0 = x0 * s + x1 * tDir;
      y0 = y0 * s + y1 * tDir;
      z0 = z0 * s + z1 * tDir;
      w0 = w0 * s + w1 * tDir;
      if (s === 1 - t) {
        const f2 = 1 / Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0 + w0 * w0);
        x0 *= f2;
        y0 *= f2;
        z0 *= f2;
        w0 *= f2;
      }
    }
    dst[dstOffset] = x0;
    dst[dstOffset + 1] = y0;
    dst[dstOffset + 2] = z0;
    dst[dstOffset + 3] = w0;
  }
  static multiplyQuaternionsFlat(dst, dstOffset, src0, srcOffset0, src1, srcOffset1) {
    const x0 = src0[srcOffset0];
    const y0 = src0[srcOffset0 + 1];
    const z0 = src0[srcOffset0 + 2];
    const w0 = src0[srcOffset0 + 3];
    const x1 = src1[srcOffset1];
    const y1 = src1[srcOffset1 + 1];
    const z1 = src1[srcOffset1 + 2];
    const w1 = src1[srcOffset1 + 3];
    dst[dstOffset] = x0 * w1 + w0 * x1 + y0 * z1 - z0 * y1;
    dst[dstOffset + 1] = y0 * w1 + w0 * y1 + z0 * x1 - x0 * z1;
    dst[dstOffset + 2] = z0 * w1 + w0 * z1 + x0 * y1 - y0 * x1;
    dst[dstOffset + 3] = w0 * w1 - x0 * x1 - y0 * y1 - z0 * z1;
    return dst;
  }
  get x() {
    return this._x;
  }
  set x(value) {
    this._x = value;
    this._onChangeCallback();
  }
  get y() {
    return this._y;
  }
  set y(value) {
    this._y = value;
    this._onChangeCallback();
  }
  get z() {
    return this._z;
  }
  set z(value) {
    this._z = value;
    this._onChangeCallback();
  }
  get w() {
    return this._w;
  }
  set w(value) {
    this._w = value;
    this._onChangeCallback();
  }
  set(x, y, z, w2) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._w = w2;
    this._onChangeCallback();
    return this;
  }
  clone() {
    return new _Quaternion(this._x, this._y, this._z, this._w);
  }
  copy(quaternion) {
    this._x = quaternion.x;
    this._y = quaternion.y;
    this._z = quaternion.z;
    this._w = quaternion.w;
    this._onChangeCallback();
    return this;
  }
  setFromEuler(euler, update = true) {
    const x = euler._x, y = euler._y, z = euler._z, order = euler._order;
    const cos = Math.cos;
    const sin = Math.sin;
    const c1 = cos(x / 2);
    const c2 = cos(y / 2);
    const c3 = cos(z / 2);
    const s1 = sin(x / 2);
    const s2 = sin(y / 2);
    const s3 = sin(z / 2);
    switch (order) {
      case "XYZ":
        this._x = s1 * c2 * c3 + c1 * s2 * s3;
        this._y = c1 * s2 * c3 - s1 * c2 * s3;
        this._z = c1 * c2 * s3 + s1 * s2 * c3;
        this._w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case "YXZ":
        this._x = s1 * c2 * c3 + c1 * s2 * s3;
        this._y = c1 * s2 * c3 - s1 * c2 * s3;
        this._z = c1 * c2 * s3 - s1 * s2 * c3;
        this._w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      case "ZXY":
        this._x = s1 * c2 * c3 - c1 * s2 * s3;
        this._y = c1 * s2 * c3 + s1 * c2 * s3;
        this._z = c1 * c2 * s3 + s1 * s2 * c3;
        this._w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case "ZYX":
        this._x = s1 * c2 * c3 - c1 * s2 * s3;
        this._y = c1 * s2 * c3 + s1 * c2 * s3;
        this._z = c1 * c2 * s3 - s1 * s2 * c3;
        this._w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      case "YZX":
        this._x = s1 * c2 * c3 + c1 * s2 * s3;
        this._y = c1 * s2 * c3 + s1 * c2 * s3;
        this._z = c1 * c2 * s3 - s1 * s2 * c3;
        this._w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case "XZY":
        this._x = s1 * c2 * c3 - c1 * s2 * s3;
        this._y = c1 * s2 * c3 - s1 * c2 * s3;
        this._z = c1 * c2 * s3 + s1 * s2 * c3;
        this._w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      default:
        console.warn("../math.Quaternion: .setFromEuler() encountered an unknown order: " + order);
    }
    if (update === true)
      this._onChangeCallback();
    return this;
  }
  setFromAxisAngle(axis, angle) {
    const halfAngle = angle / 2, s = Math.sin(halfAngle);
    this._x = axis.x * s;
    this._y = axis.y * s;
    this._z = axis.z * s;
    this._w = Math.cos(halfAngle);
    this._onChangeCallback();
    return this;
  }
  setFromRotationMatrix(m2) {
    const te2 = m2.elements, m11 = te2[0], m12 = te2[4], m13 = te2[8], m21 = te2[1], m22 = te2[5], m23 = te2[9], m31 = te2[2], m32 = te2[6], m33 = te2[10], trace = m11 + m22 + m33;
    if (trace > 0) {
      const s = 0.5 / Math.sqrt(trace + 1);
      this._w = 0.25 / s;
      this._x = (m32 - m23) * s;
      this._y = (m13 - m31) * s;
      this._z = (m21 - m12) * s;
    } else if (m11 > m22 && m11 > m33) {
      const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
      this._w = (m32 - m23) / s;
      this._x = 0.25 * s;
      this._y = (m12 + m21) / s;
      this._z = (m13 + m31) / s;
    } else if (m22 > m33) {
      const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
      this._w = (m13 - m31) / s;
      this._x = (m12 + m21) / s;
      this._y = 0.25 * s;
      this._z = (m23 + m32) / s;
    } else {
      const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
      this._w = (m21 - m12) / s;
      this._x = (m13 + m31) / s;
      this._y = (m23 + m32) / s;
      this._z = 0.25 * s;
    }
    this._onChangeCallback();
    return this;
  }
  setFromUnitVectors(vFrom, vTo) {
    let r = vFrom.dot(vTo) + 1;
    if (r < Number.EPSILON) {
      r = 0;
      if (Math.abs(vFrom.x) > Math.abs(vFrom.z)) {
        this._x = -vFrom.y;
        this._y = vFrom.x;
        this._z = 0;
        this._w = r;
      } else {
        this._x = 0;
        this._y = -vFrom.z;
        this._z = vFrom.y;
        this._w = r;
      }
    } else {
      this._x = vFrom.y * vTo.z - vFrom.z * vTo.y;
      this._y = vFrom.z * vTo.x - vFrom.x * vTo.z;
      this._z = vFrom.x * vTo.y - vFrom.y * vTo.x;
      this._w = r;
    }
    return this.normalize();
  }
  angleTo(q2) {
    return 2 * Math.acos(Math.abs(clamp(this.dot(q2), -1, 1)));
  }
  rotateTowards(q2, step) {
    const angle = this.angleTo(q2);
    if (angle === 0)
      return this;
    const t = Math.min(1, step / angle);
    this.slerp(q2, t);
    return this;
  }
  identity() {
    return this.set(0, 0, 0, 1);
  }
  invert() {
    return this.conjugate();
  }
  conjugate() {
    this._x *= -1;
    this._y *= -1;
    this._z *= -1;
    this._onChangeCallback();
    return this;
  }
  dot(v2) {
    return this._x * v2._x + this._y * v2._y + this._z * v2._z + this._w * v2._w;
  }
  lengthSq() {
    return this._x * this._x + this._y * this._y + this._z * this._z + this._w * this._w;
  }
  length() {
    return Math.sqrt(this._x * this._x + this._y * this._y + this._z * this._z + this._w * this._w);
  }
  normalize() {
    let l = this.length();
    if (l === 0) {
      this._x = 0;
      this._y = 0;
      this._z = 0;
      this._w = 1;
    } else {
      l = 1 / l;
      this._x = this._x * l;
      this._y = this._y * l;
      this._z = this._z * l;
      this._w = this._w * l;
    }
    this._onChangeCallback();
    return this;
  }
  multiply(q2) {
    return this.multiplyQuaternions(this, q2);
  }
  premultiply(q2) {
    return this.multiplyQuaternions(q2, this);
  }
  multiplyQuaternions(a, b) {
    const qax = a._x, qay = a._y, qaz = a._z, qaw = a._w;
    const qbx = b._x, qby = b._y, qbz = b._z, qbw = b._w;
    this._x = qax * qbw + qaw * qbx + qay * qbz - qaz * qby;
    this._y = qay * qbw + qaw * qby + qaz * qbx - qax * qbz;
    this._z = qaz * qbw + qaw * qbz + qax * qby - qay * qbx;
    this._w = qaw * qbw - qax * qbx - qay * qby - qaz * qbz;
    this._onChangeCallback();
    return this;
  }
  slerp(qb, t) {
    if (t === 0)
      return this;
    if (t === 1)
      return this.copy(qb);
    const x = this._x, y = this._y, z = this._z, w2 = this._w;
    let cosHalfTheta = w2 * qb._w + x * qb._x + y * qb._y + z * qb._z;
    if (cosHalfTheta < 0) {
      this._w = -qb._w;
      this._x = -qb._x;
      this._y = -qb._y;
      this._z = -qb._z;
      cosHalfTheta = -cosHalfTheta;
    } else {
      this.copy(qb);
    }
    if (cosHalfTheta >= 1) {
      this._w = w2;
      this._x = x;
      this._y = y;
      this._z = z;
      return this;
    }
    const sqrSinHalfTheta = 1 - cosHalfTheta * cosHalfTheta;
    if (sqrSinHalfTheta <= Number.EPSILON) {
      const s = 1 - t;
      this._w = s * w2 + t * this._w;
      this._x = s * x + t * this._x;
      this._y = s * y + t * this._y;
      this._z = s * z + t * this._z;
      this.normalize();
      return this;
    }
    const sinHalfTheta = Math.sqrt(sqrSinHalfTheta);
    const halfTheta = Math.atan2(sinHalfTheta, cosHalfTheta);
    const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta, ratioB = Math.sin(t * halfTheta) / sinHalfTheta;
    this._w = w2 * ratioA + this._w * ratioB;
    this._x = x * ratioA + this._x * ratioB;
    this._y = y * ratioA + this._y * ratioB;
    this._z = z * ratioA + this._z * ratioB;
    this._onChangeCallback();
    return this;
  }
  slerpQuaternions(qa, qb, t) {
    return this.copy(qa).slerp(qb, t);
  }
  random() {
    const theta1 = 2 * Math.PI * Math.random();
    const theta2 = 2 * Math.PI * Math.random();
    const x0 = Math.random();
    const r1 = Math.sqrt(1 - x0);
    const r2 = Math.sqrt(x0);
    return this.set(r1 * Math.sin(theta1), r1 * Math.cos(theta1), r2 * Math.sin(theta2), r2 * Math.cos(theta2));
  }
  equals(quaternion) {
    return quaternion._x === this._x && quaternion._y === this._y && quaternion._z === this._z && quaternion._w === this._w;
  }
  fromArray(array, offset = 0) {
    this._x = array[offset];
    this._y = array[offset + 1];
    this._z = array[offset + 2];
    this._w = array[offset + 3];
    this._onChangeCallback();
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this._x;
    array[offset + 1] = this._y;
    array[offset + 2] = this._z;
    array[offset + 3] = this._w;
    return array;
  }
  toJSON() {
    return this.toArray();
  }
  _onChange(callback) {
    this._onChangeCallback = callback;
    return this;
  }
  _onChangeCallback() {
  }
  *[Symbol.iterator]() {
    yield this._x;
    yield this._y;
    yield this._z;
    yield this._w;
  }
};
var Vector32 = class _Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.isVector3 = true;
    _Vector3.prototype.isVector3 = true;
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    if (z === void 0)
      z = this.z;
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  setScalar(scalar) {
    this.x = scalar;
    this.y = scalar;
    this.z = scalar;
    return this;
  }
  setX(x) {
    this.x = x;
    return this;
  }
  setY(y) {
    this.y = y;
    return this;
  }
  setZ(z) {
    this.z = z;
    return this;
  }
  setComponent(index, value) {
    switch (index) {
      case 0:
        this.x = value;
        break;
      case 1:
        this.y = value;
        break;
      case 2:
        this.z = value;
        break;
      default:
        throw new Error("index is out of range: " + index);
    }
    return this;
  }
  getComponent(index) {
    switch (index) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      case 2:
        return this.z;
      default:
        throw new Error("index is out of range: " + index);
    }
  }
  clone() {
    return new _Vector3(this.x, this.y, this.z);
  }
  copy(v2) {
    this.x = v2.x;
    this.y = v2.y;
    this.z = v2.z;
    return this;
  }
  add(v2) {
    this.x += v2.x;
    this.y += v2.y;
    this.z += v2.z;
    return this;
  }
  addScalar(s) {
    this.x += s;
    this.y += s;
    this.z += s;
    return this;
  }
  addVectors(a, b) {
    this.x = a.x + b.x;
    this.y = a.y + b.y;
    this.z = a.z + b.z;
    return this;
  }
  addScaledVector(v2, s) {
    this.x += v2.x * s;
    this.y += v2.y * s;
    this.z += v2.z * s;
    return this;
  }
  sub(v2) {
    this.x -= v2.x;
    this.y -= v2.y;
    this.z -= v2.z;
    return this;
  }
  subScalar(s) {
    this.x -= s;
    this.y -= s;
    this.z -= s;
    return this;
  }
  subVectors(a, b) {
    this.x = a.x - b.x;
    this.y = a.y - b.y;
    this.z = a.z - b.z;
    return this;
  }
  multiply(v2) {
    this.x *= v2.x;
    this.y *= v2.y;
    this.z *= v2.z;
    return this;
  }
  multiplyScalar(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    this.z *= scalar;
    return this;
  }
  multiplyVectors(a, b) {
    this.x = a.x * b.x;
    this.y = a.y * b.y;
    this.z = a.z * b.z;
    return this;
  }
  applyEuler(euler) {
    return this.applyQuaternion(_quaternion$1.setFromEuler(euler));
  }
  applyAxisAngle(axis, angle) {
    return this.applyQuaternion(_quaternion$1.setFromAxisAngle(axis, angle));
  }
  applyMatrix3(m2) {
    const x = this.x, y = this.y, z = this.z;
    const e = m2.elements;
    this.x = e[0] * x + e[3] * y + e[6] * z;
    this.y = e[1] * x + e[4] * y + e[7] * z;
    this.z = e[2] * x + e[5] * y + e[8] * z;
    return this;
  }
  applyNormalMatrix(m2) {
    return this.applyMatrix3(m2).normalize();
  }
  applyMatrix4(m2) {
    const x = this.x, y = this.y, z = this.z;
    const e = m2.elements;
    const w2 = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w2;
    this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w2;
    this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w2;
    return this;
  }
  applyQuaternion(q2) {
    const vx = this.x, vy = this.y, vz = this.z;
    const qx = q2.x, qy = q2.y, qz = q2.z, qw = q2.w;
    const tx = 2 * (qy * vz - qz * vy);
    const ty = 2 * (qz * vx - qx * vz);
    const tz = 2 * (qx * vy - qy * vx);
    this.x = vx + qw * tx + qy * tz - qz * ty;
    this.y = vy + qw * ty + qz * tx - qx * tz;
    this.z = vz + qw * tz + qx * ty - qy * tx;
    return this;
  }
  transformDirection(m2) {
    const x = this.x, y = this.y, z = this.z;
    const e = m2.elements;
    this.x = e[0] * x + e[4] * y + e[8] * z;
    this.y = e[1] * x + e[5] * y + e[9] * z;
    this.z = e[2] * x + e[6] * y + e[10] * z;
    return this.normalize();
  }
  divide(v2) {
    this.x /= v2.x;
    this.y /= v2.y;
    this.z /= v2.z;
    return this;
  }
  divideScalar(scalar) {
    return this.multiplyScalar(1 / scalar);
  }
  min(v2) {
    this.x = Math.min(this.x, v2.x);
    this.y = Math.min(this.y, v2.y);
    this.z = Math.min(this.z, v2.z);
    return this;
  }
  max(v2) {
    this.x = Math.max(this.x, v2.x);
    this.y = Math.max(this.y, v2.y);
    this.z = Math.max(this.z, v2.z);
    return this;
  }
  clamp(min, max) {
    this.x = Math.max(min.x, Math.min(max.x, this.x));
    this.y = Math.max(min.y, Math.min(max.y, this.y));
    this.z = Math.max(min.z, Math.min(max.z, this.z));
    return this;
  }
  clampScalar(minVal, maxVal) {
    this.x = Math.max(minVal, Math.min(maxVal, this.x));
    this.y = Math.max(minVal, Math.min(maxVal, this.y));
    this.z = Math.max(minVal, Math.min(maxVal, this.z));
    return this;
  }
  clampLength(min, max) {
    const length = this.length();
    return this.divideScalar(length || 1).multiplyScalar(Math.max(min, Math.min(max, length)));
  }
  floor() {
    this.x = Math.floor(this.x);
    this.y = Math.floor(this.y);
    this.z = Math.floor(this.z);
    return this;
  }
  ceil() {
    this.x = Math.ceil(this.x);
    this.y = Math.ceil(this.y);
    this.z = Math.ceil(this.z);
    return this;
  }
  round() {
    this.x = Math.round(this.x);
    this.y = Math.round(this.y);
    this.z = Math.round(this.z);
    return this;
  }
  roundToZero() {
    this.x = Math.trunc(this.x);
    this.y = Math.trunc(this.y);
    this.z = Math.trunc(this.z);
    return this;
  }
  negate() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    return this;
  }
  dot(v2) {
    return this.x * v2.x + this.y * v2.y + this.z * v2.z;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  setLength(length) {
    return this.normalize().multiplyScalar(length);
  }
  lerp(v2, alpha) {
    this.x += (v2.x - this.x) * alpha;
    this.y += (v2.y - this.y) * alpha;
    this.z += (v2.z - this.z) * alpha;
    return this;
  }
  lerpVectors(v1, v2, alpha) {
    this.x = v1.x + (v2.x - v1.x) * alpha;
    this.y = v1.y + (v2.y - v1.y) * alpha;
    this.z = v1.z + (v2.z - v1.z) * alpha;
    return this;
  }
  cross(v2) {
    return this.crossVectors(this, v2);
  }
  crossVectors(a, b) {
    const ax = a.x, ay = a.y, az = a.z;
    const bx = b.x, by = b.y, bz = b.z;
    this.x = ay * bz - az * by;
    this.y = az * bx - ax * bz;
    this.z = ax * by - ay * bx;
    return this;
  }
  projectOnVector(v2) {
    const denominator = v2.lengthSq();
    if (denominator === 0)
      return this.set(0, 0, 0);
    const scalar = v2.dot(this) / denominator;
    return this.copy(v2).multiplyScalar(scalar);
  }
  projectOnPlane(planeNormal) {
    _vector.copy(this).projectOnVector(planeNormal);
    return this.sub(_vector);
  }
  reflect(normal) {
    return this.sub(_vector.copy(normal).multiplyScalar(2 * this.dot(normal)));
  }
  angleTo(v2) {
    const denominator = Math.sqrt(this.lengthSq() * v2.lengthSq());
    if (denominator === 0)
      return Math.PI / 2;
    const theta = this.dot(v2) / denominator;
    return Math.acos(clamp(theta, -1, 1));
  }
  distanceTo(v2) {
    return Math.sqrt(this.distanceToSquared(v2));
  }
  distanceToSquared(v2) {
    const dx = this.x - v2.x, dy = this.y - v2.y, dz = this.z - v2.z;
    return dx * dx + dy * dy + dz * dz;
  }
  manhattanDistanceTo(v2) {
    return Math.abs(this.x - v2.x) + Math.abs(this.y - v2.y) + Math.abs(this.z - v2.z);
  }
  setFromSphericalCoords(radius, phi, theta) {
    const sinPhiRadius = Math.sin(phi) * radius;
    this.x = sinPhiRadius * Math.sin(theta);
    this.y = Math.cos(phi) * radius;
    this.z = sinPhiRadius * Math.cos(theta);
    return this;
  }
  setFromCylindricalCoords(radius, theta, y) {
    this.x = radius * Math.sin(theta);
    this.y = y;
    this.z = radius * Math.cos(theta);
    return this;
  }
  setFromMatrixPosition(m2) {
    const e = m2.elements;
    this.x = e[12];
    this.y = e[13];
    this.z = e[14];
    return this;
  }
  setFromMatrixScale(m2) {
    const sx = this.setFromMatrixColumn(m2, 0).length();
    const sy = this.setFromMatrixColumn(m2, 1).length();
    const sz = this.setFromMatrixColumn(m2, 2).length();
    this.x = sx;
    this.y = sy;
    this.z = sz;
    return this;
  }
  setFromMatrixColumn(m2, index) {
    return this.fromArray(m2.elements, index * 4);
  }
  setFromMatrix3Column(m2, index) {
    return this.fromArray(m2.elements, index * 3);
  }
  setFromEuler(e) {
    this.x = e._x;
    this.y = e._y;
    this.z = e._z;
    return this;
  }
  equals(v2) {
    return v2.x === this.x && v2.y === this.y && v2.z === this.z;
  }
  fromArray(array, offset = 0) {
    this.x = array[offset];
    this.y = array[offset + 1];
    this.z = array[offset + 2];
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this.x;
    array[offset + 1] = this.y;
    array[offset + 2] = this.z;
    return array;
  }
  random() {
    this.x = Math.random();
    this.y = Math.random();
    this.z = Math.random();
    return this;
  }
  randomDirection() {
    const theta = Math.random() * Math.PI * 2;
    const u = Math.random() * 2 - 1;
    const c = Math.sqrt(1 - u * u);
    this.x = c * Math.cos(theta);
    this.y = u;
    this.z = c * Math.sin(theta);
    return this;
  }
  abs() {
    this.x = Math.abs(this.x);
    this.y = Math.abs(this.y);
    this.z = Math.abs(this.z);
    return this;
  }
  *[Symbol.iterator]() {
    yield this.x;
    yield this.y;
    yield this.z;
  }
};
var _vector = new Vector32();
var _quaternion$1 = new Quaternion2();
var WebGLCoordinateSystem = 2e3;
var WebGPUCoordinateSystem = 2001;
var Matrix42 = class _Matrix4 {
  constructor(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44) {
    this.isMatrix4 = true;
    _Matrix4.prototype.isMatrix4 = true;
    this.elements = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    if (n11 !== void 0) {
      this.set(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44);
    }
  }
  extractPosition(m2) {
    console.warn("THREE.Matrix4: .extractPosition() has been renamed to .copyPosition().");
    return this.copyPosition(m2);
  }
  multiplyToArray(a, b, r) {
    console.error("THREE.Matrix4: .multiplyToArray() has been removed.");
    return this;
  }
  setRotationFromQuaternion(q2) {
    return this.makeRotationFromQuaternion(q2);
  }
  set(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44) {
    const te2 = this.elements;
    te2[0] = n11;
    te2[4] = n12;
    te2[8] = n13;
    te2[12] = n14;
    te2[1] = n21;
    te2[5] = n22;
    te2[9] = n23;
    te2[13] = n24;
    te2[2] = n31;
    te2[6] = n32;
    te2[10] = n33;
    te2[14] = n34;
    te2[3] = n41;
    te2[7] = n42;
    te2[11] = n43;
    te2[15] = n44;
    return this;
  }
  identity() {
    this.set(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    return this;
  }
  clone() {
    return new _Matrix4().fromArray(this.elements);
  }
  copy(m2) {
    const te2 = this.elements;
    const me2 = m2.elements;
    te2[0] = me2[0];
    te2[1] = me2[1];
    te2[2] = me2[2];
    te2[3] = me2[3];
    te2[4] = me2[4];
    te2[5] = me2[5];
    te2[6] = me2[6];
    te2[7] = me2[7];
    te2[8] = me2[8];
    te2[9] = me2[9];
    te2[10] = me2[10];
    te2[11] = me2[11];
    te2[12] = me2[12];
    te2[13] = me2[13];
    te2[14] = me2[14];
    te2[15] = me2[15];
    return this;
  }
  copyPosition(m2) {
    const te2 = this.elements, me2 = m2.elements;
    te2[12] = me2[12];
    te2[13] = me2[13];
    te2[14] = me2[14];
    return this;
  }
  setFromMatrix3(m2) {
    const me2 = m2.elements;
    this.set(me2[0], me2[3], me2[6], 0, me2[1], me2[4], me2[7], 0, me2[2], me2[5], me2[8], 0, 0, 0, 0, 1);
    return this;
  }
  extractBasis(xAxis, yAxis, zAxis) {
    xAxis.setFromMatrixColumn(this, 0);
    yAxis.setFromMatrixColumn(this, 1);
    zAxis.setFromMatrixColumn(this, 2);
    return this;
  }
  makeBasis(xAxis, yAxis, zAxis) {
    this.set(xAxis.x, yAxis.x, zAxis.x, 0, xAxis.y, yAxis.y, zAxis.y, 0, xAxis.z, yAxis.z, zAxis.z, 0, 0, 0, 0, 1);
    return this;
  }
  extractRotation(m2) {
    const te2 = this.elements;
    const me2 = m2.elements;
    const scaleX = 1 / _v1.setFromMatrixColumn(m2, 0).length();
    const scaleY = 1 / _v1.setFromMatrixColumn(m2, 1).length();
    const scaleZ = 1 / _v1.setFromMatrixColumn(m2, 2).length();
    te2[0] = me2[0] * scaleX;
    te2[1] = me2[1] * scaleX;
    te2[2] = me2[2] * scaleX;
    te2[3] = 0;
    te2[4] = me2[4] * scaleY;
    te2[5] = me2[5] * scaleY;
    te2[6] = me2[6] * scaleY;
    te2[7] = 0;
    te2[8] = me2[8] * scaleZ;
    te2[9] = me2[9] * scaleZ;
    te2[10] = me2[10] * scaleZ;
    te2[11] = 0;
    te2[12] = 0;
    te2[13] = 0;
    te2[14] = 0;
    te2[15] = 1;
    return this;
  }
  makeRotationFromEuler(euler) {
    const te2 = this.elements;
    const x = euler.x, y = euler.y, z = euler.z;
    const a = Math.cos(x), b = Math.sin(x);
    const c = Math.cos(y), d = Math.sin(y);
    const e = Math.cos(z), f2 = Math.sin(z);
    if (euler.order === "XYZ") {
      const ae2 = a * e, af = a * f2, be = b * e, bf = b * f2;
      te2[0] = c * e;
      te2[4] = -c * f2;
      te2[8] = d;
      te2[1] = af + be * d;
      te2[5] = ae2 - bf * d;
      te2[9] = -b * c;
      te2[2] = bf - ae2 * d;
      te2[6] = be + af * d;
      te2[10] = a * c;
    } else if (euler.order === "YXZ") {
      const ce2 = c * e, cf = c * f2, de2 = d * e, df = d * f2;
      te2[0] = ce2 + df * b;
      te2[4] = de2 * b - cf;
      te2[8] = a * d;
      te2[1] = a * f2;
      te2[5] = a * e;
      te2[9] = -b;
      te2[2] = cf * b - de2;
      te2[6] = df + ce2 * b;
      te2[10] = a * c;
    } else if (euler.order === "ZXY") {
      const ce2 = c * e, cf = c * f2, de2 = d * e, df = d * f2;
      te2[0] = ce2 - df * b;
      te2[4] = -a * f2;
      te2[8] = de2 + cf * b;
      te2[1] = cf + de2 * b;
      te2[5] = a * e;
      te2[9] = df - ce2 * b;
      te2[2] = -a * d;
      te2[6] = b;
      te2[10] = a * c;
    } else if (euler.order === "ZYX") {
      const ae2 = a * e, af = a * f2, be = b * e, bf = b * f2;
      te2[0] = c * e;
      te2[4] = be * d - af;
      te2[8] = ae2 * d + bf;
      te2[1] = c * f2;
      te2[5] = bf * d + ae2;
      te2[9] = af * d - be;
      te2[2] = -d;
      te2[6] = b * c;
      te2[10] = a * c;
    } else if (euler.order === "YZX") {
      const ac = a * c, ad = a * d, bc = b * c, bd = b * d;
      te2[0] = c * e;
      te2[4] = bd - ac * f2;
      te2[8] = bc * f2 + ad;
      te2[1] = f2;
      te2[5] = a * e;
      te2[9] = -b * e;
      te2[2] = -d * e;
      te2[6] = ad * f2 + bc;
      te2[10] = ac - bd * f2;
    } else if (euler.order === "XZY") {
      const ac = a * c, ad = a * d, bc = b * c, bd = b * d;
      te2[0] = c * e;
      te2[4] = -f2;
      te2[8] = d * e;
      te2[1] = ac * f2 + bd;
      te2[5] = a * e;
      te2[9] = ad * f2 - bc;
      te2[2] = bc * f2 - ad;
      te2[6] = b * e;
      te2[10] = bd * f2 + ac;
    }
    te2[3] = 0;
    te2[7] = 0;
    te2[11] = 0;
    te2[12] = 0;
    te2[13] = 0;
    te2[14] = 0;
    te2[15] = 1;
    return this;
  }
  makeRotationFromQuaternion(q2) {
    return this.compose(_zero, q2, _one);
  }
  lookAt(eye, target, up) {
    const te2 = this.elements;
    _z.subVectors(eye, target);
    if (_z.lengthSq() === 0) {
      _z.z = 1;
    }
    _z.normalize();
    _x.crossVectors(up, _z);
    if (_x.lengthSq() === 0) {
      if (Math.abs(up.z) === 1) {
        _z.x += 1e-4;
      } else {
        _z.z += 1e-4;
      }
      _z.normalize();
      _x.crossVectors(up, _z);
    }
    _x.normalize();
    _y.crossVectors(_z, _x);
    te2[0] = _x.x;
    te2[4] = _y.x;
    te2[8] = _z.x;
    te2[1] = _x.y;
    te2[5] = _y.y;
    te2[9] = _z.y;
    te2[2] = _x.z;
    te2[6] = _y.z;
    te2[10] = _z.z;
    return this;
  }
  multiply(m2) {
    return this.multiplyMatrices(this, m2);
  }
  premultiply(m2) {
    return this.multiplyMatrices(m2, this);
  }
  multiplyMatrices(a, b) {
    const ae2 = a.elements;
    const be = b.elements;
    const te2 = this.elements;
    const a11 = ae2[0], a12 = ae2[4], a13 = ae2[8], a14 = ae2[12];
    const a21 = ae2[1], a22 = ae2[5], a23 = ae2[9], a24 = ae2[13];
    const a31 = ae2[2], a32 = ae2[6], a33 = ae2[10], a34 = ae2[14];
    const a41 = ae2[3], a42 = ae2[7], a43 = ae2[11], a44 = ae2[15];
    const b11 = be[0], b12 = be[4], b13 = be[8], b14 = be[12];
    const b21 = be[1], b22 = be[5], b23 = be[9], b24 = be[13];
    const b31 = be[2], b32 = be[6], b33 = be[10], b34 = be[14];
    const b41 = be[3], b42 = be[7], b43 = be[11], b44 = be[15];
    te2[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41;
    te2[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42;
    te2[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43;
    te2[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
    te2[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41;
    te2[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42;
    te2[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43;
    te2[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
    te2[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41;
    te2[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42;
    te2[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43;
    te2[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
    te2[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41;
    te2[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42;
    te2[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43;
    te2[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
    return this;
  }
  multiplyScalar(s) {
    const te2 = this.elements;
    te2[0] *= s;
    te2[4] *= s;
    te2[8] *= s;
    te2[12] *= s;
    te2[1] *= s;
    te2[5] *= s;
    te2[9] *= s;
    te2[13] *= s;
    te2[2] *= s;
    te2[6] *= s;
    te2[10] *= s;
    te2[14] *= s;
    te2[3] *= s;
    te2[7] *= s;
    te2[11] *= s;
    te2[15] *= s;
    return this;
  }
  determinant() {
    const te2 = this.elements;
    const n11 = te2[0], n12 = te2[4], n13 = te2[8], n14 = te2[12];
    const n21 = te2[1], n22 = te2[5], n23 = te2[9], n24 = te2[13];
    const n31 = te2[2], n32 = te2[6], n33 = te2[10], n34 = te2[14];
    const n41 = te2[3], n42 = te2[7], n43 = te2[11], n44 = te2[15];
    return n41 * (+n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34) + n42 * (+n11 * n23 * n34 - n11 * n24 * n33 + n14 * n21 * n33 - n13 * n21 * n34 + n13 * n24 * n31 - n14 * n23 * n31) + n43 * (+n11 * n24 * n32 - n11 * n22 * n34 - n14 * n21 * n32 + n12 * n21 * n34 + n14 * n22 * n31 - n12 * n24 * n31) + n44 * (-n13 * n22 * n31 - n11 * n23 * n32 + n11 * n22 * n33 + n13 * n21 * n32 - n12 * n21 * n33 + n12 * n23 * n31);
  }
  transpose() {
    const te2 = this.elements;
    let tmp;
    tmp = te2[1];
    te2[1] = te2[4];
    te2[4] = tmp;
    tmp = te2[2];
    te2[2] = te2[8];
    te2[8] = tmp;
    tmp = te2[6];
    te2[6] = te2[9];
    te2[9] = tmp;
    tmp = te2[3];
    te2[3] = te2[12];
    te2[12] = tmp;
    tmp = te2[7];
    te2[7] = te2[13];
    te2[13] = tmp;
    tmp = te2[11];
    te2[11] = te2[14];
    te2[14] = tmp;
    return this;
  }
  setPosition(x, y, z) {
    const te2 = this.elements;
    if (x.isVector3) {
      te2[12] = x.x;
      te2[13] = x.y;
      te2[14] = x.z;
    } else {
      te2[12] = x;
      te2[13] = y;
      te2[14] = z;
    }
    return this;
  }
  invert() {
    const te2 = this.elements, n11 = te2[0], n21 = te2[1], n31 = te2[2], n41 = te2[3], n12 = te2[4], n22 = te2[5], n32 = te2[6], n42 = te2[7], n13 = te2[8], n23 = te2[9], n33 = te2[10], n43 = te2[11], n14 = te2[12], n24 = te2[13], n34 = te2[14], n44 = te2[15], t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44, t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44, t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44, t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34;
    const det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14;
    if (det === 0)
      return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const detInv = 1 / det;
    te2[0] = t11 * detInv;
    te2[1] = (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * detInv;
    te2[2] = (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * detInv;
    te2[3] = (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * detInv;
    te2[4] = t12 * detInv;
    te2[5] = (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * detInv;
    te2[6] = (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * detInv;
    te2[7] = (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * detInv;
    te2[8] = t13 * detInv;
    te2[9] = (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * detInv;
    te2[10] = (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * detInv;
    te2[11] = (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * detInv;
    te2[12] = t14 * detInv;
    te2[13] = (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * detInv;
    te2[14] = (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * detInv;
    te2[15] = (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * detInv;
    return this;
  }
  scale(v2) {
    const te2 = this.elements;
    const x = v2.x, y = v2.y, z = v2.z;
    te2[0] *= x;
    te2[4] *= y;
    te2[8] *= z;
    te2[1] *= x;
    te2[5] *= y;
    te2[9] *= z;
    te2[2] *= x;
    te2[6] *= y;
    te2[10] *= z;
    te2[3] *= x;
    te2[7] *= y;
    te2[11] *= z;
    return this;
  }
  getMaxScaleOnAxis() {
    const te2 = this.elements;
    const scaleXSq = te2[0] * te2[0] + te2[1] * te2[1] + te2[2] * te2[2];
    const scaleYSq = te2[4] * te2[4] + te2[5] * te2[5] + te2[6] * te2[6];
    const scaleZSq = te2[8] * te2[8] + te2[9] * te2[9] + te2[10] * te2[10];
    return Math.sqrt(Math.max(scaleXSq, scaleYSq, scaleZSq));
  }
  makeTranslation(x, y, z) {
    if (x.isVector3) {
      this.set(1, 0, 0, x.x, 0, 1, 0, x.y, 0, 0, 1, x.z, 0, 0, 0, 1);
    } else {
      this.set(1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1);
    }
    return this;
  }
  makeRotationX(theta) {
    const c = Math.cos(theta), s = Math.sin(theta);
    this.set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1);
    return this;
  }
  makeRotationY(theta) {
    const c = Math.cos(theta), s = Math.sin(theta);
    this.set(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1);
    return this;
  }
  makeRotationZ(theta) {
    const c = Math.cos(theta), s = Math.sin(theta);
    this.set(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    return this;
  }
  makeRotationAxis(axis, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const t = 1 - c;
    const x = axis.x, y = axis.y, z = axis.z;
    const tx = t * x, ty = t * y;
    this.set(tx * x + c, tx * y - s * z, tx * z + s * y, 0, tx * y + s * z, ty * y + c, ty * z - s * x, 0, tx * z - s * y, ty * z + s * x, t * z * z + c, 0, 0, 0, 0, 1);
    return this;
  }
  makeScale(x, y, z) {
    this.set(x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1);
    return this;
  }
  makeShear(xy, xz, yx, yz, zx, zy) {
    this.set(1, yx, zx, 0, xy, 1, zy, 0, xz, yz, 1, 0, 0, 0, 0, 1);
    return this;
  }
  compose(position, quaternion, scale) {
    const te2 = this.elements;
    const x = quaternion._x, y = quaternion._y, z = quaternion._z, w2 = quaternion._w;
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w2 * x2, wy = w2 * y2, wz = w2 * z2;
    const sx = scale.x, sy = scale.y, sz = scale.z;
    te2[0] = (1 - (yy + zz)) * sx;
    te2[1] = (xy + wz) * sx;
    te2[2] = (xz - wy) * sx;
    te2[3] = 0;
    te2[4] = (xy - wz) * sy;
    te2[5] = (1 - (xx + zz)) * sy;
    te2[6] = (yz + wx) * sy;
    te2[7] = 0;
    te2[8] = (xz + wy) * sz;
    te2[9] = (yz - wx) * sz;
    te2[10] = (1 - (xx + yy)) * sz;
    te2[11] = 0;
    te2[12] = position.x;
    te2[13] = position.y;
    te2[14] = position.z;
    te2[15] = 1;
    return this;
  }
  decompose(position, quaternion, scale) {
    const te2 = this.elements;
    let sx = _v1.set(te2[0], te2[1], te2[2]).length();
    const sy = _v1.set(te2[4], te2[5], te2[6]).length();
    const sz = _v1.set(te2[8], te2[9], te2[10]).length();
    const det = this.determinant();
    if (det < 0)
      sx = -sx;
    position.x = te2[12];
    position.y = te2[13];
    position.z = te2[14];
    _m1.copy(this);
    const invSX = 1 / sx;
    const invSY = 1 / sy;
    const invSZ = 1 / sz;
    _m1.elements[0] *= invSX;
    _m1.elements[1] *= invSX;
    _m1.elements[2] *= invSX;
    _m1.elements[4] *= invSY;
    _m1.elements[5] *= invSY;
    _m1.elements[6] *= invSY;
    _m1.elements[8] *= invSZ;
    _m1.elements[9] *= invSZ;
    _m1.elements[10] *= invSZ;
    quaternion.setFromRotationMatrix(_m1);
    scale.x = sx;
    scale.y = sy;
    scale.z = sz;
    return this;
  }
  makePerspective(left, right, top, bottom, near, far, coordinateSystem = WebGLCoordinateSystem) {
    const te2 = this.elements;
    const x = 2 * near / (right - left);
    const y = 2 * near / (top - bottom);
    const a = (right + left) / (right - left);
    const b = (top + bottom) / (top - bottom);
    let c, d;
    if (coordinateSystem === WebGLCoordinateSystem) {
      c = -(far + near) / (far - near);
      d = -2 * far * near / (far - near);
    } else if (coordinateSystem === WebGPUCoordinateSystem) {
      c = -far / (far - near);
      d = -far * near / (far - near);
    } else {
      throw new Error("Matrix4.makePerspective(): Invalid coordinate system: " + coordinateSystem);
    }
    te2[0] = x;
    te2[4] = 0;
    te2[8] = a;
    te2[12] = 0;
    te2[1] = 0;
    te2[5] = y;
    te2[9] = b;
    te2[13] = 0;
    te2[2] = 0;
    te2[6] = 0;
    te2[10] = c;
    te2[14] = d;
    te2[3] = 0;
    te2[7] = 0;
    te2[11] = -1;
    te2[15] = 0;
    return this;
  }
  makeOrthographic(left, right, top, bottom, near, far, coordinateSystem = WebGLCoordinateSystem) {
    const te2 = this.elements;
    const w2 = 1 / (right - left);
    const h = 1 / (top - bottom);
    const p = 1 / (far - near);
    const x = (right + left) * w2;
    const y = (top + bottom) * h;
    let z, zInv;
    if (coordinateSystem === WebGLCoordinateSystem) {
      z = (far + near) * p;
      zInv = -2 * p;
    } else if (coordinateSystem === WebGPUCoordinateSystem) {
      z = near * p;
      zInv = -1 * p;
    } else {
      throw new Error("../math.Matrix4.makeOrthographic(): Invalid coordinate system: " + coordinateSystem);
    }
    te2[0] = 2 * w2;
    te2[4] = 0;
    te2[8] = 0;
    te2[12] = -x;
    te2[1] = 0;
    te2[5] = 2 * h;
    te2[9] = 0;
    te2[13] = -y;
    te2[2] = 0;
    te2[6] = 0;
    te2[10] = zInv;
    te2[14] = -z;
    te2[3] = 0;
    te2[7] = 0;
    te2[11] = 0;
    te2[15] = 1;
    return this;
  }
  equals(matrix) {
    const te2 = this.elements;
    const me2 = matrix.elements;
    for (let i = 0; i < 16; i++) {
      if (te2[i] !== me2[i])
        return false;
    }
    return true;
  }
  fromArray(array, offset = 0) {
    for (let i = 0; i < 16; i++) {
      this.elements[i] = array[i + offset];
    }
    return this;
  }
  toArray(array = [], offset = 0) {
    const te2 = this.elements;
    array[offset] = te2[0];
    array[offset + 1] = te2[1];
    array[offset + 2] = te2[2];
    array[offset + 3] = te2[3];
    array[offset + 4] = te2[4];
    array[offset + 5] = te2[5];
    array[offset + 6] = te2[6];
    array[offset + 7] = te2[7];
    array[offset + 8] = te2[8];
    array[offset + 9] = te2[9];
    array[offset + 10] = te2[10];
    array[offset + 11] = te2[11];
    array[offset + 12] = te2[12];
    array[offset + 13] = te2[13];
    array[offset + 14] = te2[14];
    array[offset + 15] = te2[15];
    return array;
  }
};
var _v1 = new Vector32();
var _m1 = new Matrix42();
var _zero = new Vector32(0, 0, 0);
var _one = new Vector32(1, 1, 1);
var _x = new Vector32();
var _y = new Vector32();
var _z = new Vector32();
var _matrix = new Matrix42();
var _quaternion = new Quaternion2();
var Euler2 = class _Euler {
  constructor(x = 0, y = 0, z = 0, order = _Euler.DEFAULT_ORDER) {
    this.isEuler = true;
    this._x = x;
    this._y = y;
    this._z = z;
    this._order = order;
  }
  get x() {
    return this._x;
  }
  set x(value) {
    this._x = value;
    this._onChangeCallback();
  }
  get y() {
    return this._y;
  }
  set y(value) {
    this._y = value;
    this._onChangeCallback();
  }
  get z() {
    return this._z;
  }
  set z(value) {
    this._z = value;
    this._onChangeCallback();
  }
  get order() {
    return this._order;
  }
  set order(value) {
    this._order = value;
    this._onChangeCallback();
  }
  set(x, y, z, order = this._order) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._order = order;
    this._onChangeCallback();
    return this;
  }
  clone() {
    return new _Euler(this._x, this._y, this._z, this._order);
  }
  copy(euler) {
    this._x = euler._x;
    this._y = euler._y;
    this._z = euler._z;
    this._order = euler._order;
    this._onChangeCallback();
    return this;
  }
  setFromRotationMatrix(m2, order = this._order, update = true) {
    const te2 = m2.elements;
    const m11 = te2[0], m12 = te2[4], m13 = te2[8];
    const m21 = te2[1], m22 = te2[5], m23 = te2[9];
    const m31 = te2[2], m32 = te2[6], m33 = te2[10];
    switch (order) {
      case "XYZ":
        this._y = Math.asin(clamp(m13, -1, 1));
        if (Math.abs(m13) < 0.9999999) {
          this._x = Math.atan2(-m23, m33);
          this._z = Math.atan2(-m12, m11);
        } else {
          this._x = Math.atan2(m32, m22);
          this._z = 0;
        }
        break;
      case "YXZ":
        this._x = Math.asin(-clamp(m23, -1, 1));
        if (Math.abs(m23) < 0.9999999) {
          this._y = Math.atan2(m13, m33);
          this._z = Math.atan2(m21, m22);
        } else {
          this._y = Math.atan2(-m31, m11);
          this._z = 0;
        }
        break;
      case "ZXY":
        this._x = Math.asin(clamp(m32, -1, 1));
        if (Math.abs(m32) < 0.9999999) {
          this._y = Math.atan2(-m31, m33);
          this._z = Math.atan2(-m12, m22);
        } else {
          this._y = 0;
          this._z = Math.atan2(m21, m11);
        }
        break;
      case "ZYX":
        this._y = Math.asin(-clamp(m31, -1, 1));
        if (Math.abs(m31) < 0.9999999) {
          this._x = Math.atan2(m32, m33);
          this._z = Math.atan2(m21, m11);
        } else {
          this._x = 0;
          this._z = Math.atan2(-m12, m22);
        }
        break;
      case "YZX":
        this._z = Math.asin(clamp(m21, -1, 1));
        if (Math.abs(m21) < 0.9999999) {
          this._x = Math.atan2(-m23, m22);
          this._y = Math.atan2(-m31, m11);
        } else {
          this._x = 0;
          this._y = Math.atan2(m13, m33);
        }
        break;
      case "XZY":
        this._z = Math.asin(-clamp(m12, -1, 1));
        if (Math.abs(m12) < 0.9999999) {
          this._x = Math.atan2(m32, m22);
          this._y = Math.atan2(m13, m11);
        } else {
          this._x = Math.atan2(-m23, m33);
          this._y = 0;
        }
        break;
      default:
        console.warn("../math.Euler: .setFromRotationMatrix() encountered an unknown order: " + order);
    }
    this._order = order;
    if (update === true)
      this._onChangeCallback();
    return this;
  }
  setFromQuaternion(q2, order, update) {
    _matrix.makeRotationFromQuaternion(q2);
    return this.setFromRotationMatrix(_matrix, order, update);
  }
  setFromVector3(v2, order = this._order) {
    return this.set(v2.x, v2.y, v2.z, order);
  }
  reorder(newOrder) {
    _quaternion.setFromEuler(this);
    return this.setFromQuaternion(_quaternion, newOrder);
  }
  equals(euler) {
    return euler._x === this._x && euler._y === this._y && euler._z === this._z && euler._order === this._order;
  }
  fromArray(array) {
    this._x = array[0];
    this._y = array[1];
    this._z = array[2];
    if (array[3] !== void 0)
      this._order = array[3];
    this._onChangeCallback();
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this._x;
    array[offset + 1] = this._y;
    array[offset + 2] = this._z;
    array[offset + 3] = this._order;
    return array;
  }
  _onChange(callback) {
    this._onChangeCallback = callback;
    return this;
  }
  _onChangeCallback(euler) {
  }
  *[Symbol.iterator]() {
    yield this._x;
    yield this._y;
    yield this._z;
    yield this._order;
  }
};
Euler2.DEFAULT_ORDER = "XYZ";
var Vector22 = class _Vector2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }
  get width() {
    return this.x;
  }
  set width(value) {
    this.x = value;
  }
  get height() {
    return this.y;
  }
  set height(value) {
    this.y = value;
  }
  set(x, y) {
    this.x = x;
    this.y = y;
    return this;
  }
  setScalar(scalar) {
    this.x = scalar;
    this.y = scalar;
    return this;
  }
  setX(x) {
    this.x = x;
    return this;
  }
  setY(y) {
    this.y = y;
    return this;
  }
  setComponent(index, value) {
    switch (index) {
      case 0:
        this.x = value;
        break;
      case 1:
        this.y = value;
        break;
      default:
        throw new Error("index is out of range: " + index);
    }
    return this;
  }
  getComponent(index) {
    switch (index) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      default:
        throw new Error("index is out of range: " + index);
    }
  }
  clone() {
    return new _Vector2(this.x, this.y);
  }
  copy(v2) {
    this.x = v2.x;
    this.y = v2.y;
    return this;
  }
  add(v2) {
    this.x += v2.x;
    this.y += v2.y;
    return this;
  }
  addScalar(s) {
    this.x += s;
    this.y += s;
    return this;
  }
  addVectors(a, b) {
    this.x = a.x + b.x;
    this.y = a.y + b.y;
    return this;
  }
  addScaledVector(v2, s) {
    this.x += v2.x * s;
    this.y += v2.y * s;
    return this;
  }
  sub(v2) {
    this.x -= v2.x;
    this.y -= v2.y;
    return this;
  }
  subScalar(s) {
    this.x -= s;
    this.y -= s;
    return this;
  }
  subVectors(a, b) {
    this.x = a.x - b.x;
    this.y = a.y - b.y;
    return this;
  }
  multiply(v2) {
    this.x *= v2.x;
    this.y *= v2.y;
    return this;
  }
  multiplyScalar(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    return this;
  }
  divide(v2) {
    this.x /= v2.x;
    this.y /= v2.y;
    return this;
  }
  divideScalar(scalar) {
    return this.multiplyScalar(1 / scalar);
  }
  applyMatrix3(m2) {
    const x = this.x, y = this.y;
    const e = m2.elements;
    this.x = e[0] * x + e[3] * y + e[6];
    this.y = e[1] * x + e[4] * y + e[7];
    return this;
  }
  min(v2) {
    this.x = Math.min(this.x, v2.x);
    this.y = Math.min(this.y, v2.y);
    return this;
  }
  max(v2) {
    this.x = Math.max(this.x, v2.x);
    this.y = Math.max(this.y, v2.y);
    return this;
  }
  clamp(min, max) {
    this.x = Math.max(min.x, Math.min(max.x, this.x));
    this.y = Math.max(min.y, Math.min(max.y, this.y));
    return this;
  }
  clampScalar(minVal, maxVal) {
    this.x = Math.max(minVal, Math.min(maxVal, this.x));
    this.y = Math.max(minVal, Math.min(maxVal, this.y));
    return this;
  }
  clampLength(min, max) {
    const length = this.length();
    return this.divideScalar(length || 1).multiplyScalar(Math.max(min, Math.min(max, length)));
  }
  floor() {
    this.x = Math.floor(this.x);
    this.y = Math.floor(this.y);
    return this;
  }
  ceil() {
    this.x = Math.ceil(this.x);
    this.y = Math.ceil(this.y);
    return this;
  }
  round() {
    this.x = Math.round(this.x);
    this.y = Math.round(this.y);
    return this;
  }
  roundToZero() {
    this.x = Math.trunc(this.x);
    this.y = Math.trunc(this.y);
    return this;
  }
  negate() {
    this.x = -this.x;
    this.y = -this.y;
    return this;
  }
  dot(v2) {
    return this.x * v2.x + this.y * v2.y;
  }
  cross(v2) {
    return this.x * v2.y - this.y * v2.x;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  angle() {
    const angle = Math.atan2(-this.y, -this.x) + Math.PI;
    return angle;
  }
  angleTo(v2) {
    const denominator = Math.sqrt(this.lengthSq() * v2.lengthSq());
    if (denominator === 0)
      return Math.PI / 2;
    const theta = this.dot(v2) / denominator;
    return Math.acos(clamp(theta, -1, 1));
  }
  distanceTo(v2) {
    return Math.sqrt(this.distanceToSquared(v2));
  }
  distanceToSquared(v2) {
    const dx = this.x - v2.x, dy = this.y - v2.y;
    return dx * dx + dy * dy;
  }
  manhattanDistanceTo(v2) {
    return Math.abs(this.x - v2.x) + Math.abs(this.y - v2.y);
  }
  setLength(length) {
    return this.normalize().multiplyScalar(length);
  }
  lerp(v2, alpha) {
    this.x += (v2.x - this.x) * alpha;
    this.y += (v2.y - this.y) * alpha;
    return this;
  }
  lerpVectors(v1, v2, alpha) {
    this.x = v1.x + (v2.x - v1.x) * alpha;
    this.y = v1.y + (v2.y - v1.y) * alpha;
    return this;
  }
  equals(v2) {
    return v2.x === this.x && v2.y === this.y;
  }
  fromArray(array, offset = 0) {
    this.x = array[offset];
    this.y = array[offset + 1];
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this.x;
    array[offset + 1] = this.y;
    return array;
  }
  rotateAround(center, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const x = this.x - center.x;
    const y = this.y - center.y;
    this.x = x * c - y * s + center.x;
    this.y = x * s + y * c + center.y;
    return this;
  }
  random() {
    this.x = Math.random();
    this.y = Math.random();
    return this;
  }
  *[Symbol.iterator]() {
    yield this.x;
    yield this.y;
  }
};
Vector22.isVector2 = true;
var Vector42 = class _Vector4 {
  constructor(x = 0, y = 0, z = 0, w2 = 1) {
    _Vector4.prototype.isVector4 = true;
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w2;
  }
  get width() {
    return this.z;
  }
  set width(value) {
    this.z = value;
  }
  get height() {
    return this.w;
  }
  set height(value) {
    this.w = value;
  }
  set(x, y, z, w2) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w2;
    return this;
  }
  setScalar(scalar) {
    this.x = scalar;
    this.y = scalar;
    this.z = scalar;
    this.w = scalar;
    return this;
  }
  setX(x) {
    this.x = x;
    return this;
  }
  setY(y) {
    this.y = y;
    return this;
  }
  setZ(z) {
    this.z = z;
    return this;
  }
  setW(w2) {
    this.w = w2;
    return this;
  }
  setComponent(index, value) {
    switch (index) {
      case 0:
        this.x = value;
        break;
      case 1:
        this.y = value;
        break;
      case 2:
        this.z = value;
        break;
      case 3:
        this.w = value;
        break;
      default:
        throw new Error("index is out of range: " + index);
    }
    return this;
  }
  getComponent(index) {
    switch (index) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      case 2:
        return this.z;
      case 3:
        return this.w;
      default:
        throw new Error("index is out of range: " + index);
    }
  }
  clone() {
    return new _Vector4(this.x, this.y, this.z, this.w);
  }
  copy(v2) {
    this.x = v2.x;
    this.y = v2.y;
    this.z = v2.z;
    this.w = v2.w;
    return this;
  }
  add(v2) {
    this.x += v2.x;
    this.y += v2.y;
    this.z += v2.z;
    this.w += v2.w;
    return this;
  }
  addScalar(scalar) {
    this.x += scalar;
    this.y += scalar;
    this.z += scalar;
    this.w += scalar;
    return this;
  }
  addVectors(a, b) {
    this.x = a.x + b.x;
    this.y = a.y + b.y;
    this.z = a.z + b.z;
    this.w = a.w + b.w;
    return this;
  }
  addScaledVector(v2, s) {
    this.x += v2.x * s;
    this.y += v2.y * s;
    this.z += v2.z * s;
    this.w += v2.w * s;
    return this;
  }
  sub(v2) {
    this.x -= v2.x;
    this.y -= v2.y;
    this.z -= v2.z;
    this.w -= v2.w;
    return this;
  }
  subScalar(scalar) {
    this.x -= scalar;
    this.y -= scalar;
    this.z -= scalar;
    this.w -= scalar;
    return this;
  }
  subVectors(a, b) {
    this.x = a.x - b.x;
    this.y = a.y - b.y;
    this.z = a.z - b.z;
    this.w = a.w - b.w;
    return this;
  }
  multiply(v2) {
    this.x *= v2.x;
    this.y *= v2.y;
    this.z *= v2.z;
    this.w *= v2.w;
    return this;
  }
  multiplyScalar(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    this.z *= scalar;
    this.w *= scalar;
    return this;
  }
  applyMatrix4(m2) {
    const x = this.x, y = this.y, z = this.z, w2 = this.w;
    const e = m2.elements;
    this.x = e[0] * x + e[4] * y + e[8] * z + e[12] * w2;
    this.y = e[1] * x + e[5] * y + e[9] * z + e[13] * w2;
    this.z = e[2] * x + e[6] * y + e[10] * z + e[14] * w2;
    this.w = e[3] * x + e[7] * y + e[11] * z + e[15] * w2;
    return this;
  }
  divideScalar(scalar) {
    return this.multiplyScalar(1 / scalar);
  }
  setAxisAngleFromQuaternion(q2) {
    this.w = 2 * Math.acos(q2.w);
    const s = Math.sqrt(1 - q2.w * q2.w);
    if (s < 1e-4) {
      this.x = 1;
      this.y = 0;
      this.z = 0;
    } else {
      this.x = q2.x / s;
      this.y = q2.y / s;
      this.z = q2.z / s;
    }
    return this;
  }
  setAxisAngleFromRotationMatrix(m2) {
    let angle, x, y, z;
    const epsilon = 0.01, epsilon2 = 0.1, te2 = m2.elements, m11 = te2[0], m12 = te2[4], m13 = te2[8], m21 = te2[1], m22 = te2[5], m23 = te2[9], m31 = te2[2], m32 = te2[6], m33 = te2[10];
    if (Math.abs(m12 - m21) < epsilon && Math.abs(m13 - m31) < epsilon && Math.abs(m23 - m32) < epsilon) {
      if (Math.abs(m12 + m21) < epsilon2 && Math.abs(m13 + m31) < epsilon2 && Math.abs(m23 + m32) < epsilon2 && Math.abs(m11 + m22 + m33 - 3) < epsilon2) {
        this.set(1, 0, 0, 0);
        return this;
      }
      angle = Math.PI;
      const xx = (m11 + 1) / 2;
      const yy = (m22 + 1) / 2;
      const zz = (m33 + 1) / 2;
      const xy = (m12 + m21) / 4;
      const xz = (m13 + m31) / 4;
      const yz = (m23 + m32) / 4;
      if (xx > yy && xx > zz) {
        if (xx < epsilon) {
          x = 0;
          y = 0.707106781;
          z = 0.707106781;
        } else {
          x = Math.sqrt(xx);
          y = xy / x;
          z = xz / x;
        }
      } else if (yy > zz) {
        if (yy < epsilon) {
          x = 0.707106781;
          y = 0;
          z = 0.707106781;
        } else {
          y = Math.sqrt(yy);
          x = xy / y;
          z = yz / y;
        }
      } else {
        if (zz < epsilon) {
          x = 0.707106781;
          y = 0.707106781;
          z = 0;
        } else {
          z = Math.sqrt(zz);
          x = xz / z;
          y = yz / z;
        }
      }
      this.set(x, y, z, angle);
      return this;
    }
    let s = Math.sqrt((m32 - m23) * (m32 - m23) + (m13 - m31) * (m13 - m31) + (m21 - m12) * (m21 - m12));
    if (Math.abs(s) < 1e-3)
      s = 1;
    this.x = (m32 - m23) / s;
    this.y = (m13 - m31) / s;
    this.z = (m21 - m12) / s;
    this.w = Math.acos((m11 + m22 + m33 - 1) / 2);
    return this;
  }
  min(v2) {
    this.x = Math.min(this.x, v2.x);
    this.y = Math.min(this.y, v2.y);
    this.z = Math.min(this.z, v2.z);
    this.w = Math.min(this.w, v2.w);
    return this;
  }
  max(v2) {
    this.x = Math.max(this.x, v2.x);
    this.y = Math.max(this.y, v2.y);
    this.z = Math.max(this.z, v2.z);
    this.w = Math.max(this.w, v2.w);
    return this;
  }
  clamp(min, max) {
    this.x = Math.max(min.x, Math.min(max.x, this.x));
    this.y = Math.max(min.y, Math.min(max.y, this.y));
    this.z = Math.max(min.z, Math.min(max.z, this.z));
    this.w = Math.max(min.w, Math.min(max.w, this.w));
    return this;
  }
  clampScalar(minVal, maxVal) {
    this.x = Math.max(minVal, Math.min(maxVal, this.x));
    this.y = Math.max(minVal, Math.min(maxVal, this.y));
    this.z = Math.max(minVal, Math.min(maxVal, this.z));
    this.w = Math.max(minVal, Math.min(maxVal, this.w));
    return this;
  }
  clampLength(min, max) {
    const length = this.length();
    return this.divideScalar(length || 1).multiplyScalar(Math.max(min, Math.min(max, length)));
  }
  floor() {
    this.x = Math.floor(this.x);
    this.y = Math.floor(this.y);
    this.z = Math.floor(this.z);
    this.w = Math.floor(this.w);
    return this;
  }
  ceil() {
    this.x = Math.ceil(this.x);
    this.y = Math.ceil(this.y);
    this.z = Math.ceil(this.z);
    this.w = Math.ceil(this.w);
    return this;
  }
  round() {
    this.x = Math.round(this.x);
    this.y = Math.round(this.y);
    this.z = Math.round(this.z);
    this.w = Math.round(this.w);
    return this;
  }
  roundToZero() {
    this.x = Math.trunc(this.x);
    this.y = Math.trunc(this.y);
    this.z = Math.trunc(this.z);
    this.w = Math.trunc(this.w);
    return this;
  }
  negate() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    this.w = -this.w;
    return this;
  }
  dot(v2) {
    return this.x * v2.x + this.y * v2.y + this.z * v2.z + this.w * v2.w;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z) + Math.abs(this.w);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  setLength(length) {
    return this.normalize().multiplyScalar(length);
  }
  lerp(v2, alpha) {
    this.x += (v2.x - this.x) * alpha;
    this.y += (v2.y - this.y) * alpha;
    this.z += (v2.z - this.z) * alpha;
    this.w += (v2.w - this.w) * alpha;
    return this;
  }
  lerpVectors(v1, v2, alpha) {
    this.x = v1.x + (v2.x - v1.x) * alpha;
    this.y = v1.y + (v2.y - v1.y) * alpha;
    this.z = v1.z + (v2.z - v1.z) * alpha;
    this.w = v1.w + (v2.w - v1.w) * alpha;
    return this;
  }
  equals(v2) {
    return v2.x === this.x && v2.y === this.y && v2.z === this.z && v2.w === this.w;
  }
  fromArray(array, offset = 0) {
    this.x = array[offset];
    this.y = array[offset + 1];
    this.z = array[offset + 2];
    this.w = array[offset + 3];
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this.x;
    array[offset + 1] = this.y;
    array[offset + 2] = this.z;
    array[offset + 3] = this.w;
    return array;
  }
  random() {
    this.x = Math.random();
    this.y = Math.random();
    this.z = Math.random();
    this.w = Math.random();
    return this;
  }
  *[Symbol.iterator]() {
    yield this.x;
    yield this.y;
    yield this.z;
    yield this.w;
  }
};
var Matrix3 = class _Matrix3 {
  constructor(n11, n12, n13, n21, n22, n23, n31, n32, n33) {
    _Matrix3.prototype.isMatrix3 = true;
    this.elements = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    if (n11 !== void 0) {
      this.set(n11, n12, n13, n21, n22, n23, n31, n32, n33);
    }
  }
  set(n11, n12, n13, n21, n22, n23, n31, n32, n33) {
    const te2 = this.elements;
    te2[0] = n11;
    te2[1] = n21;
    te2[2] = n31;
    te2[3] = n12;
    te2[4] = n22;
    te2[5] = n32;
    te2[6] = n13;
    te2[7] = n23;
    te2[8] = n33;
    return this;
  }
  identity() {
    this.set(1, 0, 0, 0, 1, 0, 0, 0, 1);
    return this;
  }
  copy(m2) {
    const te2 = this.elements;
    const me2 = m2.elements;
    te2[0] = me2[0];
    te2[1] = me2[1];
    te2[2] = me2[2];
    te2[3] = me2[3];
    te2[4] = me2[4];
    te2[5] = me2[5];
    te2[6] = me2[6];
    te2[7] = me2[7];
    te2[8] = me2[8];
    return this;
  }
  extractBasis(xAxis, yAxis, zAxis) {
    xAxis.setFromMatrix3Column(this, 0);
    yAxis.setFromMatrix3Column(this, 1);
    zAxis.setFromMatrix3Column(this, 2);
    return this;
  }
  setFromMatrix4(m2) {
    const me2 = m2.elements;
    this.set(me2[0], me2[4], me2[8], me2[1], me2[5], me2[9], me2[2], me2[6], me2[10]);
    return this;
  }
  multiply(m2) {
    return this.multiplyMatrices(this, m2);
  }
  premultiply(m2) {
    return this.multiplyMatrices(m2, this);
  }
  multiplyMatrices(a, b) {
    const ae2 = a.elements;
    const be = b.elements;
    const te2 = this.elements;
    const a11 = ae2[0], a12 = ae2[3], a13 = ae2[6];
    const a21 = ae2[1], a22 = ae2[4], a23 = ae2[7];
    const a31 = ae2[2], a32 = ae2[5], a33 = ae2[8];
    const b11 = be[0], b12 = be[3], b13 = be[6];
    const b21 = be[1], b22 = be[4], b23 = be[7];
    const b31 = be[2], b32 = be[5], b33 = be[8];
    te2[0] = a11 * b11 + a12 * b21 + a13 * b31;
    te2[3] = a11 * b12 + a12 * b22 + a13 * b32;
    te2[6] = a11 * b13 + a12 * b23 + a13 * b33;
    te2[1] = a21 * b11 + a22 * b21 + a23 * b31;
    te2[4] = a21 * b12 + a22 * b22 + a23 * b32;
    te2[7] = a21 * b13 + a22 * b23 + a23 * b33;
    te2[2] = a31 * b11 + a32 * b21 + a33 * b31;
    te2[5] = a31 * b12 + a32 * b22 + a33 * b32;
    te2[8] = a31 * b13 + a32 * b23 + a33 * b33;
    return this;
  }
  multiplyScalar(s) {
    const te2 = this.elements;
    te2[0] *= s;
    te2[3] *= s;
    te2[6] *= s;
    te2[1] *= s;
    te2[4] *= s;
    te2[7] *= s;
    te2[2] *= s;
    te2[5] *= s;
    te2[8] *= s;
    return this;
  }
  determinant() {
    const te2 = this.elements;
    const a = te2[0], b = te2[1], c = te2[2], d = te2[3], e = te2[4], f2 = te2[5], g2 = te2[6], h = te2[7], i = te2[8];
    return a * e * i - a * f2 * h - b * d * i + b * f2 * g2 + c * d * h - c * e * g2;
  }
  invert() {
    const te2 = this.elements, n11 = te2[0], n21 = te2[1], n31 = te2[2], n12 = te2[3], n22 = te2[4], n32 = te2[5], n13 = te2[6], n23 = te2[7], n33 = te2[8], t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13, det = n11 * t11 + n21 * t12 + n31 * t13;
    if (det === 0)
      return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0);
    const detInv = 1 / det;
    te2[0] = t11 * detInv;
    te2[1] = (n31 * n23 - n33 * n21) * detInv;
    te2[2] = (n32 * n21 - n31 * n22) * detInv;
    te2[3] = t12 * detInv;
    te2[4] = (n33 * n11 - n31 * n13) * detInv;
    te2[5] = (n31 * n12 - n32 * n11) * detInv;
    te2[6] = t13 * detInv;
    te2[7] = (n21 * n13 - n23 * n11) * detInv;
    te2[8] = (n22 * n11 - n21 * n12) * detInv;
    return this;
  }
  transpose() {
    let tmp;
    const m2 = this.elements;
    tmp = m2[1];
    m2[1] = m2[3];
    m2[3] = tmp;
    tmp = m2[2];
    m2[2] = m2[6];
    m2[6] = tmp;
    tmp = m2[5];
    m2[5] = m2[7];
    m2[7] = tmp;
    return this;
  }
  getNormalMatrix(matrix4) {
    return this.setFromMatrix4(matrix4).invert().transpose();
  }
  transposeIntoArray(r) {
    const m2 = this.elements;
    r[0] = m2[0];
    r[1] = m2[3];
    r[2] = m2[6];
    r[3] = m2[1];
    r[4] = m2[4];
    r[5] = m2[7];
    r[6] = m2[2];
    r[7] = m2[5];
    r[8] = m2[8];
    return this;
  }
  setUvTransform(tx, ty, sx, sy, rotation, cx, cy) {
    const c = Math.cos(rotation);
    const s = Math.sin(rotation);
    this.set(sx * c, sx * s, -sx * (c * cx + s * cy) + cx + tx, -sy * s, sy * c, -sy * (-s * cx + c * cy) + cy + ty, 0, 0, 1);
    return this;
  }
  scale(sx, sy) {
    this.premultiply(_m3.makeScale(sx, sy));
    return this;
  }
  rotate(theta) {
    this.premultiply(_m3.makeRotation(-theta));
    return this;
  }
  translate(tx, ty) {
    this.premultiply(_m3.makeTranslation(tx, ty));
    return this;
  }
  makeTranslation(x, y) {
    if (x.isVector2) {
      this.set(1, 0, x.x, 0, 1, x.y, 0, 0, 1);
    } else {
      this.set(1, 0, x, 0, 1, y, 0, 0, 1);
    }
    return this;
  }
  makeRotation(theta) {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    this.set(c, -s, 0, s, c, 0, 0, 0, 1);
    return this;
  }
  makeScale(x, y) {
    this.set(x, 0, 0, 0, y, 0, 0, 0, 1);
    return this;
  }
  equals(matrix) {
    const te2 = this.elements;
    const me2 = matrix.elements;
    for (let i = 0; i < 9; i++) {
      if (te2[i] !== me2[i])
        return false;
    }
    return true;
  }
  fromArray(array, offset = 0) {
    for (let i = 0; i < 9; i++) {
      this.elements[i] = array[i + offset];
    }
    return this;
  }
  toArray(array = [], offset = 0) {
    const te2 = this.elements;
    array[offset] = te2[0];
    array[offset + 1] = te2[1];
    array[offset + 2] = te2[2];
    array[offset + 3] = te2[3];
    array[offset + 4] = te2[4];
    array[offset + 5] = te2[5];
    array[offset + 6] = te2[6];
    array[offset + 7] = te2[7];
    array[offset + 8] = te2[8];
    return array;
  }
  clone() {
    return new _Matrix3().fromArray(this.elements);
  }
};
var _m3 = new Matrix3();
var EmitterMode;
(function(EmitterMode2) {
  EmitterMode2[EmitterMode2["Random"] = 0] = "Random";
  EmitterMode2[EmitterMode2["Loop"] = 1] = "Loop";
  EmitterMode2[EmitterMode2["PingPong"] = 2] = "PingPong";
  EmitterMode2[EmitterMode2["Burst"] = 3] = "Burst";
})(EmitterMode || (EmitterMode = {}));
function getValueFromEmitterMode(mode, currentValue, spread, emissionState) {
  let u;
  if (EmitterMode.Random === mode) {
    currentValue = Math.random();
  } else if (EmitterMode.Burst === mode && emissionState.isBursting) {
    currentValue = emissionState.burstParticleIndex / emissionState.burstParticleCount;
  }
  if (spread > 0) {
    u = Math.floor(currentValue / spread) * spread;
  } else {
    u = currentValue;
  }
  switch (mode) {
    case EmitterMode.Loop:
      u = u % 1;
      break;
    case EmitterMode.PingPong:
      u = Math.abs(u % 2 - 1);
      break;
  }
  return u;
}
var Bezier = class _Bezier {
  constructor(p1, p2, p3, p4) {
    this.p = [p1, p2, p3, p4];
  }
  genValue(t) {
    const t2 = t * t;
    const t3 = t * t * t;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const mt3 = mt2 * mt;
    return this.p[0] * mt3 + this.p[1] * mt2 * t * 3 + this.p[2] * mt * t2 * 3 + this.p[3] * t3;
  }
  derivativeCoefficients(points) {
    const dpoints = [];
    for (let p = points, c = p.length - 1; c > 0; c--) {
      const list = [];
      for (let j2 = 0; j2 < c; j2++) {
        const dpt = c * (p[j2 + 1] - p[j2]);
        list.push(dpt);
      }
      dpoints.push(list);
      p = list;
    }
    return dpoints;
  }
  getSlope(t) {
    const p = this.derivativeCoefficients(this.p)[0];
    const mt = 1 - t;
    const a = mt * mt;
    const b = mt * t * 2;
    const c = t * t;
    return a * p[0] + b * p[1] + c * p[2];
  }
  controlCurve(d0, d1) {
    this.p[1] = d0 / 3 + this.p[0];
    this.p[2] = this.p[3] - d1 / 3;
  }
  hull(t) {
    let p = this.p;
    let _p = [], pt, idx = 0, i = 0, l = 0;
    const q2 = [];
    q2[idx++] = p[0];
    q2[idx++] = p[1];
    q2[idx++] = p[2];
    q2[idx++] = p[3];
    while (p.length > 1) {
      _p = [];
      for (i = 0, l = p.length - 1; i < l; i++) {
        pt = t * p[i] + (1 - t) * p[i + 1];
        q2[idx++] = pt;
        _p.push(pt);
      }
      p = _p;
    }
    return q2;
  }
  split(t) {
    const q2 = this.hull(t);
    const result = {
      left: new _Bezier(q2[0], q2[4], q2[7], q2[9]),
      right: new _Bezier(q2[9], q2[8], q2[6], q2[3]),
      span: q2
    };
    return result;
  }
  clone() {
    return new _Bezier(this.p[0], this.p[1], this.p[2], this.p[3]);
  }
  toJSON() {
    return {
      p0: this.p[0],
      p1: this.p[1],
      p2: this.p[2],
      p3: this.p[3]
    };
  }
  static fromJSON(json) {
    return new _Bezier(json.p0, json.p1, json.p2, json.p3);
  }
};
var ColorToJSON = (color2) => {
  return { r: color2.x, g: color2.y, b: color2.z, a: color2.w };
};
var JSONToColor = (json) => {
  return new Vector42(json.r, json.g, json.b, json.a);
};
var JSONToValue = (json, type) => {
  switch (type) {
    case "Vector3":
      return new Vector32(json.x, json.y, json.z);
    case "Vector4":
      return new Vector42(json.x, json.y, json.z, json.w);
    case "Color":
      return new Vector32(json.r, json.g, json.b);
    case "Number":
      return json;
    default:
      return json;
  }
};
var ValueToJSON = (value, type) => {
  switch (type) {
    case "Vector3":
      return { x: value.x, y: value.y, z: value.z };
    case "Vector4":
      return { x: value.x, y: value.y, z: value.z, w: value.w };
    case "Color":
      return { r: value.x, g: value.y, b: value.z };
    case "Number":
      return value;
    default:
      return value;
  }
};
var RandomColor = class _RandomColor {
  constructor(a, b) {
    this.a = a;
    this.b = b;
    this.type = "value";
  }
  startGen(memory) {
  }
  genColor(memory, color2) {
    const rand = Math.random();
    return color2.copy(this.a).lerp(this.b, rand);
  }
  toJSON() {
    return {
      type: "RandomColor",
      a: ColorToJSON(this.a),
      b: ColorToJSON(this.b)
    };
  }
  static fromJSON(json) {
    return new _RandomColor(JSONToColor(json.a), JSONToColor(json.b));
  }
  clone() {
    return new _RandomColor(this.a.clone(), this.b.clone());
  }
};
var ColorRange = class _ColorRange {
  constructor(a, b) {
    this.a = a;
    this.b = b;
    this.indexCount = -1;
    this.type = "value";
  }
  startGen(memory) {
    this.indexCount = memory.length;
    memory.push(Math.random());
  }
  genColor(memory, color2) {
    if (this.indexCount === -1) {
      this.startGen(memory);
    }
    return color2.copy(this.a).lerp(this.b, memory[this.indexCount]);
  }
  toJSON() {
    return {
      type: "ColorRange",
      a: ColorToJSON(this.a),
      b: ColorToJSON(this.b)
    };
  }
  static fromJSON(json) {
    return new _ColorRange(JSONToColor(json.a), JSONToColor(json.b));
  }
  clone() {
    return new _ColorRange(this.a.clone(), this.b.clone());
  }
};
var ContinuousLinearFunction = class _ContinuousLinearFunction {
  constructor(keys, subType) {
    this.subType = subType;
    this.type = "function";
    this.keys = keys;
  }
  findKey(t) {
    let mid = 0;
    let left = 0, right = this.keys.length - 1;
    while (left + 1 < right) {
      mid = Math.floor((left + right) / 2);
      if (t < this.getStartX(mid))
        right = mid - 1;
      else if (t > this.getEndX(mid))
        left = mid + 1;
      else
        return mid;
    }
    for (let i = left; i <= right; i++) {
      if (t >= this.getStartX(i) && t <= this.getEndX(i))
        return i;
    }
    return -1;
  }
  getStartX(index) {
    return this.keys[index][1];
  }
  getEndX(index) {
    if (index + 1 < this.keys.length)
      return this.keys[index + 1][1];
    return 1;
  }
  genValue(value, t) {
    const index = this.findKey(t);
    if (this.subType === "Number") {
      if (index === -1) {
        return this.keys[0][0];
      } else if (index + 1 >= this.keys.length) {
        return this.keys[this.keys.length - 1][0];
      }
      return (this.keys[index + 1][0] - this.keys[index][0]) * ((t - this.getStartX(index)) / (this.getEndX(index) - this.getStartX(index))) + this.keys[index][0];
    } else {
      if (index === -1) {
        return value.copy(this.keys[0][0]);
      }
      if (index + 1 >= this.keys.length) {
        return value.copy(this.keys[this.keys.length - 1][0]);
      }
      return value.copy(this.keys[index][0]).lerp(this.keys[index + 1][0], (t - this.getStartX(index)) / (this.getEndX(index) - this.getStartX(index)));
    }
  }
  toJSON() {
    this.keys[0][0].constructor.name;
    return {
      type: "CLinearFunction",
      subType: this.subType,
      keys: this.keys.map(([color2, pos]) => ({ value: ValueToJSON(color2, this.subType), pos }))
    };
  }
  static fromJSON(json) {
    return new _ContinuousLinearFunction(json.keys.map((pair) => [JSONToValue(pair.value, json.subType), pair.pos]), json.subType);
  }
  clone() {
    if (this.subType === "Number") {
      return new _ContinuousLinearFunction(this.keys.map(([value, pos]) => [value, pos]), this.subType);
    } else {
      return new _ContinuousLinearFunction(this.keys.map(([value, pos]) => [value.clone(), pos]), this.subType);
    }
  }
};
var tempVec3 = new Vector32();
var Gradient = class _Gradient {
  constructor(color2 = [
    [new Vector32(0, 0, 0), 0],
    [new Vector32(1, 1, 1), 0]
  ], alpha = [
    [1, 0],
    [1, 1]
  ]) {
    this.type = "function";
    this.color = new ContinuousLinearFunction(color2, "Color");
    this.alpha = new ContinuousLinearFunction(alpha, "Number");
  }
  genColor(memory, color2, t) {
    this.color.genValue(tempVec3, t);
    return color2.set(tempVec3.x, tempVec3.y, tempVec3.z, this.alpha.genValue(1, t));
  }
  toJSON() {
    return {
      type: "Gradient",
      color: this.color.toJSON(),
      alpha: this.alpha.toJSON()
    };
  }
  static fromJSON(json) {
    if (json.functions) {
      const keys = json.functions.map((func) => [ColorRange.fromJSON(func.function).a, func.start]);
      if (json.functions.length > 0) {
        keys.push([ColorRange.fromJSON(json.functions[json.functions.length - 1].function).b, 1]);
      }
      return new _Gradient(keys.map((key) => [new Vector32(key[0].x, key[0].y, key[0].z), key[1]]), keys.map((key) => [key[0].w, key[1]]));
    } else {
      const gradient = new _Gradient();
      gradient.alpha = ContinuousLinearFunction.fromJSON(json.alpha);
      gradient.color = ContinuousLinearFunction.fromJSON(json.color);
      return gradient;
    }
  }
  clone() {
    const gradient = new _Gradient();
    gradient.alpha = this.alpha.clone();
    gradient.color = this.color.clone();
    return gradient;
  }
  startGen(memory) {
  }
};
var tempColor = new Vector42();
var RandomColorBetweenGradient = class _RandomColorBetweenGradient {
  constructor(gradient1, gradient2) {
    this.indexCount = 0;
    this.type = "function";
    this.gradient1 = gradient1;
    this.gradient2 = gradient2;
  }
  startGen(memory) {
    this.indexCount = memory.length;
    memory.push(Math.random());
  }
  genColor(memory, color2, t) {
    this.gradient1.genColor(memory, color2, t);
    this.gradient2.genColor(memory, tempColor, t);
    if (memory && memory[this.indexCount] !== void 0) {
      color2.lerp(tempColor, memory[this.indexCount]);
    } else {
      color2.lerp(tempColor, Math.random());
    }
    return color2;
  }
  toJSON() {
    return {
      type: "RandomColorBetweenGradient",
      gradient1: this.gradient1.toJSON(),
      gradient2: this.gradient2.toJSON()
    };
  }
  static fromJSON(json) {
    return new _RandomColorBetweenGradient(Gradient.fromJSON(json.gradient1), Gradient.fromJSON(json.gradient2));
  }
  clone() {
    return new _RandomColorBetweenGradient(this.gradient1.clone(), this.gradient2.clone());
  }
};
var ConstantColor = class _ConstantColor {
  constructor(color2) {
    this.color = color2;
    this.type = "value";
  }
  startGen(memory) {
  }
  genColor(memoryGenerator, color2) {
    return color2.copy(this.color);
  }
  toJSON() {
    return {
      type: "ConstantColor",
      color: ColorToJSON(this.color)
    };
  }
  static fromJSON(json) {
    return new _ConstantColor(JSONToColor(json.color));
  }
  clone() {
    return new _ConstantColor(this.color.clone());
  }
};
function ColorGeneratorFromJSON(json) {
  switch (json.type) {
    case "ConstantColor":
      return ConstantColor.fromJSON(json);
    case "ColorRange":
      return ColorRange.fromJSON(json);
    case "RandomColor":
      return RandomColor.fromJSON(json);
    case "Gradient":
      return Gradient.fromJSON(json);
    case "RandomColorBetweenGradient":
      return RandomColorBetweenGradient.fromJSON(json);
    default:
      return new ConstantColor(new Vector42(1, 1, 1, 1));
  }
}
var ConstantValue = class _ConstantValue {
  constructor(value) {
    this.value = value;
    this.type = "value";
  }
  startGen(memory) {
  }
  genValue(memory) {
    return this.value;
  }
  toJSON() {
    return {
      type: "ConstantValue",
      value: this.value
    };
  }
  static fromJSON(json) {
    return new _ConstantValue(json.value);
  }
  clone() {
    return new _ConstantValue(this.value);
  }
};
var IntervalValue = class _IntervalValue {
  constructor(a, b) {
    this.a = a;
    this.b = b;
    this.indexCount = -1;
    this.type = "value";
  }
  startGen(memory) {
    this.indexCount = memory.length;
    memory.push(Math.random());
  }
  genValue(memory) {
    if (this.indexCount === -1) {
      this.startGen(memory);
    }
    return MathUtils2.lerp(this.a, this.b, memory[this.indexCount]);
  }
  toJSON() {
    return {
      type: "IntervalValue",
      a: this.a,
      b: this.b
    };
  }
  static fromJSON(json) {
    return new _IntervalValue(json.a, json.b);
  }
  clone() {
    return new _IntervalValue(this.a, this.b);
  }
};
var PiecewiseFunction = class {
  constructor() {
    this.functions = new Array();
  }
  findFunction(t) {
    let mid = 0;
    let left = 0, right = this.functions.length - 1;
    while (left + 1 < right) {
      mid = Math.floor((left + right) / 2);
      if (t < this.getStartX(mid))
        right = mid - 1;
      else if (t > this.getEndX(mid))
        left = mid + 1;
      else
        return mid;
    }
    for (let i = left; i <= right; i++) {
      if (t >= this.functions[i][1] && t <= this.getEndX(i))
        return i;
    }
    return -1;
  }
  getStartX(index) {
    return this.functions[index][1];
  }
  setStartX(index, x) {
    if (index > 0)
      this.functions[index][1] = x;
  }
  getEndX(index) {
    if (index + 1 < this.functions.length)
      return this.functions[index + 1][1];
    return 1;
  }
  setEndX(index, x) {
    if (index + 1 < this.functions.length)
      this.functions[index + 1][1] = x;
  }
  insertFunction(t, func) {
    const index = this.findFunction(t);
    this.functions.splice(index + 1, 0, [func, t]);
  }
  removeFunction(index) {
    return this.functions.splice(index, 1)[0][0];
  }
  getFunction(index) {
    return this.functions[index][0];
  }
  setFunction(index, func) {
    this.functions[index][0] = func;
  }
  get numOfFunctions() {
    return this.functions.length;
  }
};
var PiecewiseBezier = class _PiecewiseBezier extends PiecewiseFunction {
  constructor(curves = [[new Bezier(0, 1 / 3, 1 / 3 * 2, 1), 0]]) {
    super();
    this.type = "function";
    this.functions = curves;
  }
  genValue(memory, t = 0) {
    const index = this.findFunction(t);
    if (index === -1) {
      return 0;
    }
    return this.functions[index][0].genValue((t - this.getStartX(index)) / (this.getEndX(index) - this.getStartX(index)));
  }
  toSVG(length, segments) {
    if (segments < 1)
      return "";
    let result = ["M", 0, this.functions[0][0].p[0]].join(" ");
    for (let i = 1 / segments; i <= 1; i += 1 / segments) {
      result = [result, "L", i * length, this.genValue(void 0, i)].join(" ");
    }
    return result;
  }
  toJSON() {
    return {
      type: "PiecewiseBezier",
      functions: this.functions.map(([bezier, start]) => ({ function: bezier.toJSON(), start }))
    };
  }
  static fromJSON(json) {
    return new _PiecewiseBezier(json.functions.map((piecewiseFunction) => [
      Bezier.fromJSON(piecewiseFunction.function),
      piecewiseFunction.start
    ]));
  }
  clone() {
    return new _PiecewiseBezier(this.functions.map(([bezier, start]) => [bezier.clone(), start]));
  }
  startGen(memory) {
  }
};
function ValueGeneratorFromJSON(json) {
  switch (json.type) {
    case "ConstantValue":
      return ConstantValue.fromJSON(json);
    case "IntervalValue":
      return IntervalValue.fromJSON(json);
    case "PiecewiseBezier":
      return PiecewiseBezier.fromJSON(json);
    default:
      return new ConstantValue(0);
  }
}
var RandomQuatGenerator = class _RandomQuatGenerator {
  constructor() {
    this.indexCount = 0;
    this.type = "rotation";
  }
  startGen(memory) {
    this.indexCount = memory.length;
    memory.push(new Quaternion2());
    let x, y, z, u, v2, w2;
    do {
      x = Math.random() * 2 - 1;
      y = Math.random() * 2 - 1;
      z = x * x + y * y;
    } while (z > 1);
    do {
      u = Math.random() * 2 - 1;
      v2 = Math.random() * 2 - 1;
      w2 = u * u + v2 * v2;
    } while (w2 > 1);
    const s = Math.sqrt((1 - z) / w2);
    memory[this.indexCount].set(x, y, s * u, s * v2);
  }
  genValue(memory, quat, delta, t) {
    if (this.indexCount === -1) {
      this.startGen(memory);
    }
    quat.copy(memory[this.indexCount]);
    return quat;
  }
  toJSON() {
    return {
      type: "RandomQuat"
    };
  }
  static fromJSON(json) {
    return new _RandomQuatGenerator();
  }
  clone() {
    return new _RandomQuatGenerator();
  }
};
var AxisAngleGenerator = class _AxisAngleGenerator {
  constructor(axis, angle) {
    this.axis = axis;
    this.angle = angle;
    this.type = "rotation";
  }
  startGen(memory) {
    this.angle.startGen(memory);
  }
  genValue(memory, quat, delta, t) {
    return quat.setFromAxisAngle(this.axis, this.angle.genValue(memory, t) * delta);
  }
  toJSON() {
    return {
      type: "AxisAngle",
      axis: { x: this.axis.x, y: this.axis.y, z: this.axis.z },
      angle: this.angle.toJSON()
    };
  }
  static fromJSON(json) {
    return new _AxisAngleGenerator(new Vector32(json.axis.x, json.axis.y, json.axis.z), ValueGeneratorFromJSON(json.angle));
  }
  clone() {
    return new _AxisAngleGenerator(this.axis.clone(), this.angle.clone());
  }
};
var EulerGenerator = class _EulerGenerator {
  constructor(angleX, angleY, angleZ, eulerOrder) {
    this.angleX = angleX;
    this.angleY = angleY;
    this.angleZ = angleZ;
    this.type = "rotation";
    this.eular = new Euler2(0, 0, 0, eulerOrder);
  }
  startGen(memory) {
    this.angleX.startGen(memory);
    this.angleY.startGen(memory);
    this.angleZ.startGen(memory);
  }
  genValue(memory, quat, delta, t) {
    this.eular.set(this.angleX.genValue(memory, t) * delta, this.angleY.genValue(memory, t) * delta, this.angleZ.genValue(memory, t) * delta);
    return quat.setFromEuler(this.eular);
  }
  toJSON() {
    return {
      type: "Euler",
      angleX: this.angleX.toJSON(),
      angleY: this.angleY.toJSON(),
      angleZ: this.angleZ.toJSON(),
      eulerOrder: this.eular.order
    };
  }
  static fromJSON(json) {
    return new _EulerGenerator(ValueGeneratorFromJSON(json.angleX), ValueGeneratorFromJSON(json.angleY), ValueGeneratorFromJSON(json.angleZ), json.eulerOrder);
  }
  clone() {
    return new _EulerGenerator(this.angleX, this.angleY, this.angleZ, this.eular.order);
  }
};
function RotationGeneratorFromJSON(json) {
  switch (json.type) {
    case "AxisAngle":
      return AxisAngleGenerator.fromJSON(json);
    case "Euler":
      return EulerGenerator.fromJSON(json);
    case "RandomQuat":
      return RandomQuatGenerator.fromJSON(json);
    default:
      return new RandomQuatGenerator();
  }
}
var Vector3Function = class _Vector3Function {
  constructor(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.type = "vec3function";
  }
  startGen(memory) {
    this.x.startGen(memory);
    this.y.startGen(memory);
    this.z.startGen(memory);
  }
  genValue(memory, vec, t) {
    return vec.set(this.x.genValue(memory, t), this.y.genValue(memory, t), this.z.genValue(memory, t));
  }
  toJSON() {
    return {
      type: "Vector3Function",
      x: this.x.toJSON(),
      y: this.y.toJSON(),
      z: this.z.toJSON()
    };
  }
  static fromJSON(json) {
    return new _Vector3Function(ValueGeneratorFromJSON(json.x), ValueGeneratorFromJSON(json.y), ValueGeneratorFromJSON(json.z));
  }
  clone() {
    return new _Vector3Function(this.x, this.y, this.z);
  }
};
function Vector3GeneratorFromJSON(json) {
  switch (json.type) {
    case "Vector3Function":
      return Vector3Function.fromJSON(json);
    default:
      return new Vector3Function(new ConstantValue(0), new ConstantValue(0), new ConstantValue(0));
  }
}
function GeneratorFromJSON(json) {
  switch (json.type) {
    case "ConstantValue":
    case "IntervalValue":
    case "PiecewiseBezier":
      return ValueGeneratorFromJSON(json);
    case "AxisAngle":
    case "RandomQuat":
    case "Euler":
      return RotationGeneratorFromJSON(json);
    case "Vector3Function":
      return Vector3GeneratorFromJSON(json);
    default:
      return new ConstantValue(0);
  }
}
var ConeEmitter = class _ConeEmitter {
  constructor(parameters = {}) {
    this.type = "cone";
    this.currentValue = 0;
    this.radius = parameters.radius ?? 10;
    this.arc = parameters.arc ?? 2 * Math.PI;
    this.thickness = parameters.thickness ?? 1;
    this.angle = parameters.angle ?? Math.PI / 6;
    this.mode = parameters.mode ?? EmitterMode.Random;
    this.spread = parameters.spread ?? 0;
    this.speed = parameters.speed ?? new ConstantValue(1);
    this.memory = [];
  }
  update(system, delta) {
    if (EmitterMode.Random != this.mode) {
      this.currentValue += this.speed.genValue(this.memory, system.emissionState.time / system.duration) * delta;
    }
  }
  initialize(p, emissionState) {
    const u = getValueFromEmitterMode(this.mode, this.currentValue, this.spread, emissionState);
    const rand = MathUtils2.lerp(1 - this.thickness, 1, Math.random());
    const theta = u * this.arc;
    const r = Math.sqrt(rand);
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    p.position.x = r * cosTheta;
    p.position.y = r * sinTheta;
    p.position.z = 0;
    const angle = this.angle * r;
    p.velocity.set(0, 0, Math.cos(angle)).addScaledVector(p.position, Math.sin(angle)).multiplyScalar(p.startSpeed);
    p.position.multiplyScalar(this.radius);
  }
  toJSON() {
    return {
      type: "cone",
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      angle: this.angle,
      mode: this.mode,
      spread: this.spread,
      speed: this.speed.toJSON()
    };
  }
  static fromJSON(json) {
    return new _ConeEmitter({
      radius: json.radius,
      arc: json.arc,
      thickness: json.thickness,
      angle: json.angle,
      mode: json.mode,
      speed: json.speed ? ValueGeneratorFromJSON(json.speed) : void 0,
      spread: json.spread
    });
  }
  clone() {
    return new _ConeEmitter({
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      angle: this.angle,
      mode: this.mode,
      speed: this.speed.clone(),
      spread: this.spread
    });
  }
};
var CircleEmitter = class _CircleEmitter {
  constructor(parameters = {}) {
    this.type = "circle";
    this.currentValue = 0;
    this.radius = parameters.radius ?? 10;
    this.arc = parameters.arc ?? 2 * Math.PI;
    this.thickness = parameters.thickness ?? 1;
    this.mode = parameters.mode ?? EmitterMode.Random;
    this.spread = parameters.spread ?? 0;
    this.speed = parameters.speed ?? new ConstantValue(1);
    this.memory = [];
  }
  update(system, delta) {
    this.currentValue += this.speed.genValue(this.memory, system.emissionState.time / system.duration) * delta;
  }
  initialize(p, emissionState) {
    const u = getValueFromEmitterMode(this.mode, this.currentValue, this.spread, emissionState);
    const r = MathUtils2.lerp(1 - this.thickness, 1, Math.random());
    const theta = u * this.arc;
    p.position.x = Math.cos(theta);
    p.position.y = Math.sin(theta);
    p.position.z = 0;
    p.velocity.copy(p.position).multiplyScalar(p.startSpeed);
    p.position.multiplyScalar(this.radius * r);
  }
  toJSON() {
    return {
      type: "circle",
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      mode: this.mode,
      spread: this.spread,
      speed: this.speed.toJSON()
    };
  }
  static fromJSON(json) {
    return new _CircleEmitter({
      radius: json.radius,
      arc: json.arc,
      thickness: json.thickness,
      mode: json.mode,
      speed: json.speed ? ValueGeneratorFromJSON(json.speed) : void 0,
      spread: json.spread
    });
  }
  clone() {
    return new _CircleEmitter({
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      mode: this.mode,
      speed: this.speed.clone(),
      spread: this.spread
    });
  }
};
function randomInt(a, b) {
  return Math.floor(Math.random() * (b - a)) + a;
}
var UP_VEC3 = new Vector32(0, 1, 0);
var ZERO_VEC3 = new Vector32(0, 0, 0);
var ONE_VEC3 = new Vector32(1, 1, 1);
var Z_VEC3 = new Vector32(0, 0, 1);
var DonutEmitter = class _DonutEmitter {
  constructor(parameters = {}) {
    this.type = "donut";
    this.currentValue = 0;
    this.radius = parameters.radius ?? 10;
    this.arc = parameters.arc ?? 2 * Math.PI;
    this.thickness = parameters.thickness ?? 1;
    this.donutRadius = parameters.donutRadius ?? this.radius * 0.2;
    this.mode = parameters.mode ?? EmitterMode.Random;
    this.spread = parameters.spread ?? 0;
    this.speed = parameters.speed ?? new ConstantValue(1);
    this.memory = [];
    this._m1 = new Matrix42();
  }
  update(system, delta) {
    if (EmitterMode.Random != this.mode) {
      this.currentValue += this.speed.genValue(this.memory, system.emissionState.time / system.duration) * delta;
    }
  }
  initialize(p, emissionState) {
    const u = getValueFromEmitterMode(this.mode, this.currentValue, this.spread, emissionState);
    const v2 = Math.random();
    const rand = MathUtils2.lerp(1 - this.thickness, 1, Math.random());
    const theta = u * this.arc;
    const phi = v2 * Math.PI * 2;
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    p.position.x = this.radius * cosTheta;
    p.position.y = this.radius * sinTheta;
    p.position.z = 0;
    p.velocity.z = this.donutRadius * rand * Math.sin(phi);
    p.velocity.x = this.donutRadius * rand * Math.cos(phi) * cosTheta;
    p.velocity.y = this.donutRadius * rand * Math.cos(phi) * sinTheta;
    p.position.add(p.velocity);
    p.velocity.normalize().multiplyScalar(p.startSpeed);
    if (p.rotation instanceof Quaternion2) {
      const r = p.rotation;
      if (r.x === 0 && r.y === 0 && r.z === 0 && r.w === 1) {
        this._m1.lookAt(ZERO_VEC3, p.velocity, UP_VEC3);
        p.rotation.setFromRotationMatrix(this._m1);
      }
    }
  }
  toJSON() {
    return {
      type: "donut",
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      donutRadius: this.donutRadius,
      mode: this.mode,
      spread: this.spread,
      speed: this.speed.toJSON()
    };
  }
  static fromJSON(json) {
    return new _DonutEmitter({
      radius: json.radius,
      arc: json.arc,
      thickness: json.thickness,
      donutRadius: json.donutRadius,
      mode: json.mode,
      speed: json.speed ? ValueGeneratorFromJSON(json.speed) : void 0,
      spread: json.spread
    });
  }
  clone() {
    return new _DonutEmitter({
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      donutRadius: this.donutRadius,
      mode: this.mode,
      speed: this.speed.clone(),
      spread: this.spread
    });
  }
};
var PointEmitter = class _PointEmitter {
  constructor() {
    this.type = "point";
    this._m1 = new Matrix42();
  }
  update(system, delta) {
  }
  initialize(p) {
    const u = Math.random();
    const v2 = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v2 - 1);
    const r = Math.cbrt(Math.random());
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    p.velocity.x = r * sinPhi * cosTheta;
    p.velocity.y = r * sinPhi * sinTheta;
    p.velocity.z = r * cosPhi;
    p.velocity.multiplyScalar(p.startSpeed);
    p.position.setScalar(0);
    if (p.rotation instanceof Quaternion2) {
      const r2 = p.rotation;
      if (r2.x === 0 && r2.y === 0 && r2.z === 0 && r2.w === 1) {
        this._m1.lookAt(ZERO_VEC3, p.velocity, UP_VEC3);
        p.rotation.setFromRotationMatrix(this._m1);
      }
    }
  }
  toJSON() {
    return {
      type: "point"
    };
  }
  static fromJSON(json) {
    return new _PointEmitter();
  }
  clone() {
    return new _PointEmitter();
  }
};
var SphereEmitter = class _SphereEmitter {
  constructor(parameters = {}) {
    this.type = "sphere";
    this.currentValue = 0;
    this.radius = parameters.radius ?? 10;
    this.arc = parameters.arc ?? 2 * Math.PI;
    this.thickness = parameters.thickness ?? 1;
    this.mode = parameters.mode ?? EmitterMode.Random;
    this.spread = parameters.spread ?? 0;
    this.speed = parameters.speed ?? new ConstantValue(1);
    this.memory = [];
    this._m1 = new Matrix42();
  }
  update(system, delta) {
    if (EmitterMode.Random != this.mode) {
      this.currentValue += this.speed.genValue(this.memory, system.emissionState.time / system.duration) * delta;
    }
  }
  initialize(p, emissionState) {
    const u = getValueFromEmitterMode(this.mode, this.currentValue, this.spread, emissionState);
    const v2 = Math.random();
    const rand = MathUtils2.lerp(1 - this.thickness, 1, Math.random());
    const theta = u * this.arc;
    const phi = Math.acos(2 * v2 - 1);
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    p.position.x = sinPhi * cosTheta;
    p.position.y = sinPhi * sinTheta;
    p.position.z = cosPhi;
    p.velocity.copy(p.position).multiplyScalar(p.startSpeed);
    p.position.multiplyScalar(this.radius * rand);
    if (p.rotation instanceof Quaternion2) {
      const r = p.rotation;
      if (r.x === 0 && r.y === 0 && r.z === 0 && r.w === 1) {
        this._m1.lookAt(ZERO_VEC3, p.position, UP_VEC3);
        p.rotation.setFromRotationMatrix(this._m1);
      }
    }
  }
  toJSON() {
    return {
      type: "sphere",
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      mode: this.mode,
      spread: this.spread,
      speed: this.speed.toJSON()
    };
  }
  static fromJSON(json) {
    return new _SphereEmitter({
      radius: json.radius,
      arc: json.arc,
      thickness: json.thickness,
      mode: json.mode,
      speed: json.speed ? ValueGeneratorFromJSON(json.speed) : void 0,
      spread: json.spread
    });
  }
  clone() {
    return new _SphereEmitter({
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      mode: this.mode,
      speed: this.speed.clone(),
      spread: this.spread
    });
  }
};
var HemisphereEmitter = class _HemisphereEmitter {
  constructor(parameters = {}) {
    this.type = "hemisphere";
    this.currentValue = 0;
    this.radius = parameters.radius ?? 10;
    this.arc = parameters.arc ?? 2 * Math.PI;
    this.thickness = parameters.thickness ?? 1;
    this.mode = parameters.mode ?? EmitterMode.Random;
    this.spread = parameters.spread ?? 0;
    this.speed = parameters.speed ?? new ConstantValue(1);
    this.memory = [];
    this._m1 = new Matrix42();
  }
  update(system, delta) {
    if (EmitterMode.Random != this.mode) {
      this.currentValue += this.speed.genValue(this.memory, system.emissionState.time / system.duration) * delta;
    }
  }
  initialize(p, emissionState) {
    const u = getValueFromEmitterMode(this.mode, this.currentValue, this.spread, emissionState);
    const v2 = Math.random();
    const rand = MathUtils2.lerp(1 - this.thickness, 1, Math.random());
    const theta = u * this.arc;
    const phi = Math.acos(v2);
    const sinTheta = Math.sin(theta);
    const cosTheta = Math.cos(theta);
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    p.position.x = sinPhi * cosTheta;
    p.position.y = sinPhi * sinTheta;
    p.position.z = cosPhi;
    p.velocity.copy(p.position).multiplyScalar(p.startSpeed);
    p.position.multiplyScalar(this.radius * rand);
    if (p.rotation instanceof Quaternion2) {
      const r = p.rotation;
      if (r.x === 0 && r.y === 0 && r.z === 0 && r.w === 1) {
        this._m1.lookAt(ZERO_VEC3, p.position, UP_VEC3);
        p.rotation.setFromRotationMatrix(this._m1);
      }
    }
  }
  toJSON() {
    return {
      type: "hemisphere",
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      mode: this.mode,
      spread: this.spread,
      speed: this.speed.toJSON()
    };
  }
  static fromJSON(json) {
    return new _HemisphereEmitter({
      radius: json.radius,
      arc: json.arc,
      thickness: json.thickness,
      mode: json.mode,
      speed: json.speed ? ValueGeneratorFromJSON(json.speed) : void 0,
      spread: json.spread
    });
  }
  clone() {
    return new _HemisphereEmitter({
      radius: this.radius,
      arc: this.arc,
      thickness: this.thickness,
      mode: this.mode,
      speed: this.speed.clone(),
      spread: this.spread
    });
  }
};
var GridEmitter = class _GridEmitter {
  constructor(parameters = {}) {
    this.type = "grid";
    this.width = parameters.width ?? 1;
    this.height = parameters.height ?? 1;
    this.column = parameters.column ?? 10;
    this.row = parameters.row ?? 10;
  }
  initialize(p) {
    const r = Math.floor(Math.random() * this.row);
    const c = Math.floor(Math.random() * this.column);
    p.position.x = c * this.width / this.column - this.width / 2;
    p.position.y = r * this.height / this.row - this.height / 2;
    p.position.z = 0;
    p.velocity.set(0, 0, p.startSpeed);
  }
  toJSON() {
    return {
      type: "grid",
      width: this.width,
      height: this.height,
      column: this.column,
      row: this.row
    };
  }
  static fromJSON(json) {
    return new _GridEmitter(json);
  }
  clone() {
    return new _GridEmitter({
      width: this.width,
      height: this.height,
      column: this.column,
      row: this.row
    });
  }
  update(system, delta) {
  }
};
var RectangleEmitter = class _RectangleEmitter {
  constructor(parameters = {}) {
    this.type = "rectangle";
    this.currentValue = 0;
    this.width = parameters.width ?? 10;
    this.height = parameters.height ?? 10;
    this.thickness = parameters.thickness ?? 1;
    this.mode = parameters.mode ?? EmitterMode.Random;
    this.spread = parameters.spread ?? 0;
    this.speed = parameters.speed ?? new ConstantValue(1);
    this.memory = [];
    this._m1 = new Matrix42();
  }
  update(system, delta) {
    this.currentValue += this.speed.genValue(this.memory, system.emissionState.time / system.duration) * delta;
  }
  initialize(p, emissionState) {
    const u = getValueFromEmitterMode(this.mode, this.currentValue, this.spread, emissionState);
    const totalPerimeter = 2 * (this.width + this.height);
    const point = u * totalPerimeter;
    let x, y;
    if (point < this.width) {
      x = point - this.width / 2;
      y = -this.height / 2;
    } else if (point < this.width + this.height) {
      x = this.width / 2;
      y = point - this.width - this.height / 2;
    } else if (point < 2 * this.width + this.height) {
      x = this.width / 2 - (point - this.width - this.height);
      y = this.height / 2;
    } else {
      x = -this.width / 2;
      y = this.height / 2 - (point - 2 * this.width - this.height);
    }
    const rand = Math.random();
    const thicknessScale = 1 - this.thickness * rand;
    p.position.x = x * thicknessScale;
    p.position.y = y * thicknessScale;
    p.position.z = 0;
    p.velocity.x = x;
    p.velocity.y = y;
    p.velocity.z = 0;
    p.velocity.normalize().multiplyScalar(p.startSpeed);
    if (p.rotation instanceof Quaternion2) {
      const r = p.rotation;
      if (r.x === 0 && r.y === 0 && r.z === 0 && r.w === 1) {
        this._m1.lookAt(ZERO_VEC3, p.velocity, UP_VEC3);
        p.rotation.setFromRotationMatrix(this._m1);
      }
    }
  }
  toJSON() {
    return {
      type: "rectangle",
      width: this.width,
      height: this.height,
      thickness: this.thickness,
      mode: this.mode,
      spread: this.spread,
      speed: this.speed.toJSON()
    };
  }
  static fromJSON(json) {
    return new _RectangleEmitter({
      width: json.width,
      height: json.height,
      thickness: json.thickness,
      mode: json.mode,
      speed: json.speed ? ValueGeneratorFromJSON(json.speed) : void 0,
      spread: json.spread
    });
  }
  clone() {
    return new _RectangleEmitter({
      width: this.width,
      height: this.height,
      thickness: this.thickness,
      mode: this.mode,
      speed: this.speed.clone(),
      spread: this.spread
    });
  }
};
var EmitterShapes = {
  circle: {
    type: "circle",
    params: [
      ["radius", ["number"]],
      ["arc", ["radian"]],
      ["thickness", ["number"]],
      ["mode", ["emitterMode"]],
      ["spread", ["number"]],
      ["speed", ["valueFunc", "value"]]
    ],
    constructor: CircleEmitter,
    loadJSON: CircleEmitter.fromJSON
  },
  cone: {
    type: "cone",
    params: [
      ["radius", ["number"]],
      ["arc", ["radian"]],
      ["thickness", ["number"]],
      ["angle", ["radian"]],
      ["mode", ["emitterMode"]],
      ["spread", ["number"]],
      ["speed", ["valueFunc", "value"]]
    ],
    constructor: ConeEmitter,
    loadJSON: ConeEmitter.fromJSON
  },
  donut: {
    type: "donut",
    params: [
      ["radius", ["number"]],
      ["arc", ["radian"]],
      ["thickness", ["number"]],
      ["donutRadius", ["number"]],
      ["mode", ["emitterMode"]],
      ["spread", ["number"]],
      ["speed", ["valueFunc", "value"]]
    ],
    constructor: DonutEmitter,
    loadJSON: DonutEmitter.fromJSON
  },
  point: { type: "point", params: [], constructor: PointEmitter, loadJSON: PointEmitter.fromJSON },
  sphere: {
    type: "sphere",
    params: [
      ["radius", ["number"]],
      ["arc", ["radian"]],
      ["thickness", ["number"]],
      ["angle", ["radian"]],
      ["mode", ["emitterMode"]],
      ["spread", ["number"]],
      ["speed", ["valueFunc", "value"]]
    ],
    constructor: SphereEmitter,
    loadJSON: SphereEmitter.fromJSON
  },
  hemisphere: {
    type: "hemisphere",
    params: [
      ["radius", ["number"]],
      ["arc", ["radian"]],
      ["thickness", ["number"]],
      ["angle", ["radian"]],
      ["mode", ["emitterMode"]],
      ["spread", ["number"]],
      ["speed", ["valueFunc", "value"]]
    ],
    constructor: HemisphereEmitter,
    loadJSON: HemisphereEmitter.fromJSON
  },
  grid: {
    type: "grid",
    params: [
      ["width", ["number"]],
      ["height", ["number"]],
      ["rows", ["number"]],
      ["column", ["number"]]
    ],
    constructor: GridEmitter,
    loadJSON: GridEmitter.fromJSON
  },
  rectangle: {
    type: "rectangle",
    params: [
      ["width", ["number"]],
      ["height", ["number"]],
      ["thickness", ["number"]],
      ["mode", ["emitterMode"]],
      ["spread", ["number"]],
      ["speed", ["valueFunc", "value"]]
    ],
    constructor: RectangleEmitter,
    loadJSON: RectangleEmitter.fromJSON
  }
};
function EmitterFromJSON(json, meta) {
  return EmitterShapes[json.type].loadJSON(json, meta);
}
var ColorOverLife = class _ColorOverLife {
  constructor(color2) {
    this.color = color2;
    this.type = "ColorOverLife";
  }
  initialize(particle) {
    this.color.startGen(particle.memory);
  }
  update(particle, delta) {
    this.color.genColor(particle.memory, particle.color, particle.age / particle.life);
    particle.color.x *= particle.startColor.x;
    particle.color.y *= particle.startColor.y;
    particle.color.z *= particle.startColor.z;
    particle.color.w *= particle.startColor.w;
  }
  frameUpdate(delta) {
  }
  toJSON() {
    return {
      type: this.type,
      color: this.color.toJSON()
    };
  }
  static fromJSON(json) {
    return new _ColorOverLife(ColorGeneratorFromJSON(json.color));
  }
  clone() {
    return new _ColorOverLife(this.color.clone());
  }
  reset() {
  }
};
var RotationOverLife = class _RotationOverLife {
  constructor(angularVelocity) {
    this.angularVelocity = angularVelocity;
    this.type = "RotationOverLife";
  }
  initialize(particle) {
    if (typeof particle.rotation === "number") {
      this.angularVelocity.startGen(particle.memory);
    }
  }
  update(particle, delta) {
    if (typeof particle.rotation === "number") {
      particle.rotation += delta * this.angularVelocity.genValue(particle.memory, particle.age / particle.life);
    }
  }
  toJSON() {
    return {
      type: this.type,
      angularVelocity: this.angularVelocity.toJSON()
    };
  }
  static fromJSON(json) {
    return new _RotationOverLife(ValueGeneratorFromJSON(json.angularVelocity));
  }
  frameUpdate(delta) {
  }
  clone() {
    return new _RotationOverLife(this.angularVelocity.clone());
  }
  reset() {
  }
};
var Rotation3DOverLife = class _Rotation3DOverLife {
  constructor(angularVelocity) {
    this.angularVelocity = angularVelocity;
    this.type = "Rotation3DOverLife";
    this.tempQuat = new Quaternion2();
    this.tempQuat2 = new Quaternion2();
  }
  initialize(particle) {
    if (particle.rotation instanceof Quaternion2) {
      particle.angularVelocity = new Quaternion2();
      this.angularVelocity.startGen(particle.memory);
    }
  }
  update(particle, delta) {
    if (particle.rotation instanceof Quaternion2) {
      this.angularVelocity.genValue(particle.memory, this.tempQuat, delta, particle.age / particle.life);
      particle.rotation.multiply(this.tempQuat);
    }
  }
  toJSON() {
    return {
      type: this.type,
      angularVelocity: this.angularVelocity.toJSON()
    };
  }
  static fromJSON(json) {
    return new _Rotation3DOverLife(RotationGeneratorFromJSON(json.angularVelocity));
  }
  frameUpdate(delta) {
  }
  clone() {
    return new _Rotation3DOverLife(this.angularVelocity.clone());
  }
  reset() {
  }
};
var ForceOverLife = class _ForceOverLife {
  initialize(particle, particleSystem) {
    this.ps = particleSystem;
    this.x.startGen(particle.memory);
    this.y.startGen(particle.memory);
    this.z.startGen(particle.memory);
  }
  constructor(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.type = "ForceOverLife";
    this._temp = new Vector32();
    this._tempScale = new Vector32();
    this._tempQ = new Quaternion2();
  }
  update(particle, delta) {
    this._temp.set(this.x.genValue(particle.memory, particle.age / particle.life), this.y.genValue(particle.memory, particle.age / particle.life), this.z.genValue(particle.memory, particle.age / particle.life));
    if (this.ps.worldSpace) {
      particle.velocity.addScaledVector(this._temp, delta);
    } else {
      this._temp.multiply(this._tempScale).applyQuaternion(this._tempQ);
      particle.velocity.addScaledVector(this._temp, delta);
    }
  }
  toJSON() {
    return {
      type: this.type,
      x: this.x.toJSON(),
      y: this.y.toJSON(),
      z: this.z.toJSON()
    };
  }
  static fromJSON(json) {
    return new _ForceOverLife(ValueGeneratorFromJSON(json.x), ValueGeneratorFromJSON(json.y), ValueGeneratorFromJSON(json.z));
  }
  frameUpdate(delta) {
    if (this.ps && !this.ps.worldSpace) {
      const translation = this._temp;
      const quaternion = this._tempQ;
      const scale = this._tempScale;
      this.ps.emitter.matrixWorld.decompose(translation, quaternion, scale);
      quaternion.invert();
      scale.set(1 / scale.x, 1 / scale.y, 1 / scale.z);
    }
  }
  clone() {
    return new _ForceOverLife(this.x.clone(), this.y.clone(), this.z.clone());
  }
  reset() {
  }
};
var SizeOverLife = class _SizeOverLife {
  initialize(particle) {
    this.size.startGen(particle.memory);
  }
  constructor(size) {
    this.size = size;
    this.type = "SizeOverLife";
  }
  update(particle) {
    if (this.size instanceof Vector3Function) {
      this.size.genValue(particle.memory, particle.size, particle.age / particle.life).multiply(particle.startSize);
    } else {
      particle.size.copy(particle.startSize).multiplyScalar(this.size.genValue(particle.memory, particle.age / particle.life));
    }
  }
  toJSON() {
    return {
      type: this.type,
      size: this.size.toJSON()
    };
  }
  static fromJSON(json) {
    return new _SizeOverLife(GeneratorFromJSON(json.size));
  }
  frameUpdate(delta) {
  }
  clone() {
    return new _SizeOverLife(this.size.clone());
  }
  reset() {
  }
};
var SpeedOverLife = class _SpeedOverLife {
  initialize(particle) {
    this.speed.startGen(particle.memory);
  }
  constructor(speed) {
    this.speed = speed;
    this.type = "SpeedOverLife";
  }
  update(particle) {
    particle.speedModifier = this.speed.genValue(particle.memory, particle.age / particle.life);
  }
  toJSON() {
    return {
      type: this.type,
      speed: this.speed.toJSON()
    };
  }
  static fromJSON(json) {
    return new _SpeedOverLife(ValueGeneratorFromJSON(json.speed));
  }
  frameUpdate(delta) {
  }
  clone() {
    return new _SpeedOverLife(this.speed.clone());
  }
  reset() {
  }
};
var FrameOverLife = class _FrameOverLife {
  constructor(frame) {
    this.frame = frame;
    this.type = "FrameOverLife";
  }
  initialize(particle) {
    this.frame.startGen(particle.memory);
  }
  update(particle, delta) {
    if (this.frame instanceof PiecewiseBezier) {
      particle.uvTile = this.frame.genValue(particle.memory, particle.age / particle.life);
    }
  }
  frameUpdate(delta) {
  }
  toJSON() {
    return {
      type: this.type,
      frame: this.frame.toJSON()
    };
  }
  static fromJSON(json) {
    return new _FrameOverLife(ValueGeneratorFromJSON(json.frame));
  }
  clone() {
    return new _FrameOverLife(this.frame.clone());
  }
  reset() {
  }
};
var OrbitOverLife = class _OrbitOverLife {
  constructor(orbitSpeed, axis = new Vector32(0, 1, 0)) {
    this.orbitSpeed = orbitSpeed;
    this.axis = axis;
    this.type = "OrbitOverLife";
    this.temp = new Vector32();
    this.rotation = new Quaternion2();
  }
  initialize(particle) {
    this.orbitSpeed.startGen(particle.memory);
  }
  update(particle, delta) {
    this.temp.copy(particle.position).projectOnVector(this.axis);
    this.rotation.setFromAxisAngle(this.axis, this.orbitSpeed.genValue(particle.memory, particle.age / particle.life) * delta);
    particle.position.sub(this.temp);
    particle.position.applyQuaternion(this.rotation);
    particle.position.add(this.temp);
  }
  frameUpdate(delta) {
  }
  toJSON() {
    return {
      type: this.type,
      orbitSpeed: this.orbitSpeed.toJSON(),
      axis: [this.axis.x, this.axis.y, this.axis.z]
    };
  }
  static fromJSON(json) {
    return new _OrbitOverLife(ValueGeneratorFromJSON(json.orbitSpeed), json.axis ? new Vector32(json.axis[0], json.axis[1], json.axis[2]) : void 0);
  }
  clone() {
    return new _OrbitOverLife(this.orbitSpeed.clone());
  }
  reset() {
  }
};
var LinkedListNode = class {
  constructor(data) {
    this.data = data;
    this.next = null;
    this.prev = null;
  }
  hasPrev() {
    return this.prev !== null;
  }
  hasNext() {
    return this.next !== null;
  }
};
var LinkedList = class {
  constructor() {
    this.length = 0;
    this.head = this.tail = null;
  }
  isEmpty() {
    return this.head === null;
  }
  clear() {
    this.length = 0;
    this.head = this.tail = null;
  }
  front() {
    if (this.head === null)
      return null;
    return this.head.data;
  }
  back() {
    if (this.tail === null)
      return null;
    return this.tail.data;
  }
  dequeue() {
    if (this.head) {
      const value = this.head.data;
      this.head = this.head.next;
      if (!this.head) {
        this.tail = null;
      } else {
        this.head.prev = null;
      }
      this.length--;
      return value;
    }
    return void 0;
  }
  pop() {
    if (this.tail) {
      const value = this.tail.data;
      this.tail = this.tail.prev;
      if (!this.tail) {
        this.head = null;
      } else {
        this.tail.next = null;
      }
      this.length--;
      return value;
    }
    return void 0;
  }
  queue(data) {
    const node = new LinkedListNode(data);
    if (!this.tail) {
      this.tail = node;
    }
    if (this.head) {
      this.head.prev = node;
      node.next = this.head;
    }
    this.head = node;
    this.length++;
  }
  push(data) {
    const node = new LinkedListNode(data);
    if (!this.head) {
      this.head = node;
    }
    if (this.tail) {
      this.tail.next = node;
      node.prev = this.tail;
    }
    this.tail = node;
    this.length++;
  }
  insertBefore(node, data) {
    const newNode = new LinkedListNode(data);
    newNode.next = node;
    newNode.prev = node.prev;
    if (newNode.prev !== null) {
      newNode.prev.next = newNode;
    }
    newNode.next.prev = newNode;
    if (node == this.head) {
      this.head = newNode;
    }
    this.length++;
  }
  remove(data) {
    if (this.head === null || this.tail === null) {
      return;
    }
    let tempNode = this.head;
    if (data === this.head.data) {
      this.head = this.head.next;
    }
    if (data === this.tail.data) {
      this.tail = this.tail.prev;
    }
    while (tempNode.next !== null && tempNode.data !== data) {
      tempNode = tempNode.next;
    }
    if (tempNode.data === data) {
      if (tempNode.prev !== null)
        tempNode.prev.next = tempNode.next;
      if (tempNode.next !== null)
        tempNode.next.prev = tempNode.prev;
      this.length--;
    }
  }
  *values() {
    let current = this.head;
    while (current !== null) {
      yield current.data;
      current = current.next;
    }
  }
};
var SpriteParticle = class {
  constructor() {
    this.startSpeed = 0;
    this.startColor = new Vector42();
    this.startSize = new Vector32(1, 1, 1);
    this.position = new Vector32();
    this.velocity = new Vector32();
    this.age = 0;
    this.life = 1;
    this.size = new Vector32(1, 1, 1);
    this.speedModifier = 1;
    this.rotation = 0;
    this.color = new Vector42();
    this.uvTile = 0;
    this.memory = [];
  }
  get died() {
    return this.age >= this.life;
  }
  reset() {
    this.memory.length = 0;
  }
};
var RecordState = class {
  constructor(position, size, color2) {
    this.position = position;
    this.size = size;
    this.color = color2;
  }
};
var TrailParticle = class {
  constructor() {
    this.startSpeed = 0;
    this.startColor = new Vector42();
    this.startSize = new Vector32(1, 1, 1);
    this.position = new Vector32();
    this.velocity = new Vector32();
    this.age = 0;
    this.life = 1;
    this.size = new Vector32(1, 1, 1);
    this.length = 100;
    this.speedModifier = 1;
    this.color = new Vector42();
    this.previous = new LinkedList();
    this.uvTile = 0;
    this.memory = [];
  }
  update() {
    if (this.age <= this.life) {
      this.previous.push(new RecordState(this.position.clone(), this.size.x, this.color.clone()));
    } else {
      if (this.previous.length > 0) {
        this.previous.dequeue();
      }
    }
    while (this.previous.length > this.length) {
      this.previous.dequeue();
    }
  }
  get died() {
    return this.age >= this.life;
  }
  reset() {
    this.memory.length = 0;
    this.previous.clear();
  }
};
var WidthOverLength = class _WidthOverLength {
  initialize(particle) {
    this.width.startGen(particle.memory);
  }
  constructor(width) {
    this.width = width;
    this.type = "WidthOverLength";
  }
  update(particle) {
    if (particle instanceof TrailParticle) {
      const iter = particle.previous.values();
      for (let i = 0; i < particle.previous.length; i++) {
        const cur = iter.next();
        cur.value.size = this.width.genValue(particle.memory, (particle.previous.length - i) / particle.length);
      }
    }
  }
  frameUpdate(delta) {
  }
  toJSON() {
    return {
      type: this.type,
      width: this.width.toJSON()
    };
  }
  static fromJSON(json) {
    return new _WidthOverLength(ValueGeneratorFromJSON(json.width));
  }
  clone() {
    return new _WidthOverLength(this.width.clone());
  }
  reset() {
  }
};
var ApplyForce = class _ApplyForce {
  constructor(direction, magnitude) {
    this.direction = direction;
    this.magnitude = magnitude;
    this.type = "ApplyForce";
    this.memory = {
      data: [],
      dataCount: 0
    };
    this.magnitudeValue = this.magnitude.genValue(this.memory);
  }
  initialize(particle) {
  }
  update(particle, delta) {
    particle.velocity.addScaledVector(this.direction, this.magnitudeValue * delta);
  }
  frameUpdate(delta) {
    this.magnitudeValue = this.magnitude.genValue(this.memory);
  }
  toJSON() {
    return {
      type: this.type,
      direction: [this.direction.x, this.direction.y, this.direction.z],
      magnitude: this.magnitude.toJSON()
    };
  }
  static fromJSON(json) {
    return new _ApplyForce(new Vector32(json.direction[0], json.direction[1], json.direction[2]), ValueGeneratorFromJSON(json.magnitude ?? json.force));
  }
  clone() {
    return new _ApplyForce(this.direction.clone(), this.magnitude.clone());
  }
  reset() {
  }
};
var GravityForce = class _GravityForce {
  constructor(center, magnitude) {
    this.center = center;
    this.magnitude = magnitude;
    this.type = "GravityForce";
    this.temp = new Vector32();
  }
  initialize(particle) {
  }
  update(particle, delta) {
    this.temp.copy(this.center).sub(particle.position).normalize();
    particle.velocity.addScaledVector(this.temp, this.magnitude / particle.position.distanceToSquared(this.center) * delta);
  }
  frameUpdate(delta) {
  }
  toJSON() {
    return {
      type: this.type,
      center: [this.center.x, this.center.y, this.center.z],
      magnitude: this.magnitude
    };
  }
  static fromJSON(json) {
    return new _GravityForce(new Vector32(json.center[0], json.center[1], json.center[2]), json.magnitude);
  }
  clone() {
    return new _GravityForce(this.center.clone(), this.magnitude);
  }
  reset() {
  }
};
var ChangeEmitDirection = class _ChangeEmitDirection {
  constructor(angle) {
    this.angle = angle;
    this.type = "ChangeEmitDirection";
    this._temp = new Vector32();
    this._q = new Quaternion2();
    this.memory = { data: [], dataCount: 0 };
  }
  initialize(particle) {
    const len = particle.velocity.length();
    if (len == 0)
      return;
    particle.velocity.normalize();
    if (particle.velocity.x === 0 && particle.velocity.y === 0) {
      this._temp.set(0, particle.velocity.z, 0);
    } else {
      this._temp.set(-particle.velocity.y, particle.velocity.x, 0);
    }
    this.angle.startGen(this.memory);
    this._q.setFromAxisAngle(this._temp.normalize(), this.angle.genValue(this.memory));
    this._temp.copy(particle.velocity);
    particle.velocity.applyQuaternion(this._q);
    this._q.setFromAxisAngle(this._temp, Math.random() * Math.PI * 2);
    particle.velocity.applyQuaternion(this._q);
    particle.velocity.setLength(len);
  }
  update(particle, delta) {
  }
  frameUpdate(delta) {
  }
  toJSON() {
    return {
      type: this.type,
      angle: this.angle.toJSON()
    };
  }
  static fromJSON(json) {
    return new _ChangeEmitDirection(ValueGeneratorFromJSON(json.angle));
  }
  clone() {
    return new _ChangeEmitDirection(this.angle);
  }
  reset() {
  }
};
var SubParticleEmitMode;
(function(SubParticleEmitMode2) {
  SubParticleEmitMode2[SubParticleEmitMode2["Death"] = 0] = "Death";
  SubParticleEmitMode2[SubParticleEmitMode2["Birth"] = 1] = "Birth";
  SubParticleEmitMode2[SubParticleEmitMode2["Frame"] = 2] = "Frame";
})(SubParticleEmitMode || (SubParticleEmitMode = {}));
var EmitSubParticleSystem = class _EmitSubParticleSystem {
  constructor(particleSystem, useVelocityAsBasis, subParticleSystem, mode = SubParticleEmitMode.Frame, emitProbability = 1) {
    this.particleSystem = particleSystem;
    this.useVelocityAsBasis = useVelocityAsBasis;
    this.subParticleSystem = subParticleSystem;
    this.mode = mode;
    this.emitProbability = emitProbability;
    this.type = "EmitSubParticleSystem";
    this.q_ = new Quaternion2();
    this.v_ = new Vector32();
    this.v2_ = new Vector32();
    this.subEmissions = new Array();
    if (this.subParticleSystem && this.subParticleSystem.system) {
      this.subParticleSystem.system.onlyUsedByOther = true;
    }
  }
  initialize(particle) {
  }
  update(particle, delta) {
    if (this.mode === SubParticleEmitMode.Frame) {
      this.emit(particle, delta);
    } else if (this.mode === SubParticleEmitMode.Birth && particle.age === 0) {
      this.emit(particle, delta);
    } else if (this.mode === SubParticleEmitMode.Death && particle.age + delta >= particle.life) {
      this.emit(particle, delta);
    }
  }
  emit(particle, delta) {
    if (!this.subParticleSystem)
      return;
    if (Math.random() > this.emitProbability) {
      return;
    }
    const m2 = new Matrix42();
    this.setMatrixFromParticle(m2, particle);
    this.subEmissions.push({
      burstParticleCount: 0,
      burstParticleIndex: 0,
      isBursting: false,
      burstIndex: 0,
      burstWaveIndex: 0,
      time: 0,
      waitEmiting: 0,
      matrix: m2,
      travelDistance: 0,
      particle
    });
  }
  frameUpdate(delta) {
    if (!this.subParticleSystem)
      return;
    for (let i = 0; i < this.subEmissions.length; i++) {
      if (this.subEmissions[i].time >= this.subParticleSystem.system.duration) {
        this.subEmissions[i] = this.subEmissions[this.subEmissions.length - 1];
        this.subEmissions.length = this.subEmissions.length - 1;
        i--;
      } else {
        const subEmissionState = this.subEmissions[i];
        if (subEmissionState.particle && subEmissionState.particle.age < subEmissionState.particle.life) {
          this.setMatrixFromParticle(subEmissionState.matrix, subEmissionState.particle);
        } else {
          subEmissionState.particle = void 0;
        }
        this.subParticleSystem.system.emit(delta, subEmissionState, subEmissionState.matrix);
      }
    }
  }
  toJSON() {
    return {
      type: this.type,
      subParticleSystem: this.subParticleSystem ? this.subParticleSystem.uuid : "",
      useVelocityAsBasis: this.useVelocityAsBasis,
      mode: this.mode,
      emitProbability: this.emitProbability
    };
  }
  static fromJSON(json, particleSystem) {
    return new _EmitSubParticleSystem(particleSystem, json.useVelocityAsBasis, json.subParticleSystem, json.mode, json.emitProbability);
  }
  clone() {
    return new _EmitSubParticleSystem(this.particleSystem, this.useVelocityAsBasis, this.subParticleSystem, this.mode, this.emitProbability);
  }
  reset() {
  }
  setMatrixFromParticle(m2, particle) {
    let rotation;
    if (particle.rotation === void 0 || this.useVelocityAsBasis) {
      if (particle.velocity.x === 0 && particle.velocity.y === 0 && (particle.velocity.z === 1 || particle.velocity.z === 0)) {
        m2.set(1, 0, 0, particle.position.x, 0, 1, 0, particle.position.y, 0, 0, 1, particle.position.z, 0, 0, 0, 1);
      } else {
        this.v_.copy(Z_VEC3).cross(particle.velocity);
        this.v2_.copy(particle.velocity).cross(this.v_);
        const len = this.v_.length();
        const len2 = this.v2_.length();
        m2.set(this.v_.x / len, this.v2_.x / len2, particle.velocity.x, particle.position.x, this.v_.y / len, this.v2_.y / len2, particle.velocity.y, particle.position.y, this.v_.z / len, this.v2_.z / len2, particle.velocity.z, particle.position.z, 0, 0, 0, 1);
      }
    } else {
      if (particle.rotation instanceof Quaternion2) {
        rotation = particle.rotation;
      } else {
        this.q_.setFromAxisAngle(Z_VEC3, particle.rotation);
        rotation = this.q_;
      }
      m2.compose(particle.position, rotation, ONE_VEC3);
    }
    if (!this.particleSystem.worldSpace) {
      m2.multiplyMatrices(this.particleSystem.emitter.matrixWorld, m2);
    }
  }
};
var F2 = 0.5 * (Math.sqrt(3) - 1);
var G2 = (3 - Math.sqrt(3)) / 6;
var F3 = 1 / 3;
var G3 = 1 / 6;
var F4 = (Math.sqrt(5) - 1) / 4;
var G4 = (5 - Math.sqrt(5)) / 20;
var grad3 = new Float32Array([
  1,
  1,
  0,
  -1,
  1,
  0,
  1,
  -1,
  0,
  -1,
  -1,
  0,
  1,
  0,
  1,
  -1,
  0,
  1,
  1,
  0,
  -1,
  -1,
  0,
  -1,
  0,
  1,
  1,
  0,
  -1,
  1,
  0,
  1,
  -1,
  0,
  -1,
  -1
]);
var grad4 = new Float32Array([
  0,
  1,
  1,
  1,
  0,
  1,
  1,
  -1,
  0,
  1,
  -1,
  1,
  0,
  1,
  -1,
  -1,
  0,
  -1,
  1,
  1,
  0,
  -1,
  1,
  -1,
  0,
  -1,
  -1,
  1,
  0,
  -1,
  -1,
  -1,
  1,
  0,
  1,
  1,
  1,
  0,
  1,
  -1,
  1,
  0,
  -1,
  1,
  1,
  0,
  -1,
  -1,
  -1,
  0,
  1,
  1,
  -1,
  0,
  1,
  -1,
  -1,
  0,
  -1,
  1,
  -1,
  0,
  -1,
  -1,
  1,
  1,
  0,
  1,
  1,
  1,
  0,
  -1,
  1,
  -1,
  0,
  1,
  1,
  -1,
  0,
  -1,
  -1,
  1,
  0,
  1,
  -1,
  1,
  0,
  -1,
  -1,
  -1,
  0,
  1,
  -1,
  -1,
  0,
  -1,
  1,
  1,
  1,
  0,
  1,
  1,
  -1,
  0,
  1,
  -1,
  1,
  0,
  1,
  -1,
  -1,
  0,
  -1,
  1,
  1,
  0,
  -1,
  1,
  -1,
  0,
  -1,
  -1,
  1,
  0,
  -1,
  -1,
  -1,
  0
]);
var SimplexNoise = class {
  constructor(randomOrSeed = Math.random) {
    const random = typeof randomOrSeed == "function" ? randomOrSeed : alea(randomOrSeed);
    this.p = buildPermutationTable(random);
    this.perm = new Uint8Array(512);
    this.permMod12 = new Uint8Array(512);
    for (let i = 0; i < 512; i++) {
      this.perm[i] = this.p[i & 255];
      this.permMod12[i] = this.perm[i] % 12;
    }
  }
  noise2D(x, y) {
    const permMod12 = this.permMod12;
    const perm = this.perm;
    let n0 = 0;
    let n1 = 0;
    let n2 = 0;
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j2 = Math.floor(y + s);
    const t = (i + j2) * G2;
    const X0 = i - t;
    const Y0 = j2 - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    let i1, j1;
    if (x0 > y0) {
      i1 = 1;
      j1 = 0;
    } else {
      i1 = 0;
      j1 = 1;
    }
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255;
    const jj = j2 & 255;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      const gi0 = permMod12[ii + perm[jj]] * 3;
      t0 *= t0;
      n0 = t0 * t0 * (grad3[gi0] * x0 + grad3[gi0 + 1] * y0);
    }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      const gi1 = permMod12[ii + i1 + perm[jj + j1]] * 3;
      t1 *= t1;
      n1 = t1 * t1 * (grad3[gi1] * x1 + grad3[gi1 + 1] * y1);
    }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      const gi2 = permMod12[ii + 1 + perm[jj + 1]] * 3;
      t2 *= t2;
      n2 = t2 * t2 * (grad3[gi2] * x2 + grad3[gi2 + 1] * y2);
    }
    return 70 * (n0 + n1 + n2);
  }
  noise3D(x, y, z) {
    const permMod12 = this.permMod12;
    const perm = this.perm;
    let n0, n1, n2, n3;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s);
    const j2 = Math.floor(y + s);
    const k2 = Math.floor(z + s);
    const t = (i + j2 + k2) * G3;
    const X0 = i - t;
    const Y0 = j2 - t;
    const Z0 = k2 - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    const z0 = z - Z0;
    let i1, j1, k1;
    let i2, j22, k22;
    if (x0 >= y0) {
      if (y0 >= z0) {
        i1 = 1;
        j1 = 0;
        k1 = 0;
        i2 = 1;
        j22 = 1;
        k22 = 0;
      } else if (x0 >= z0) {
        i1 = 1;
        j1 = 0;
        k1 = 0;
        i2 = 1;
        j22 = 0;
        k22 = 1;
      } else {
        i1 = 0;
        j1 = 0;
        k1 = 1;
        i2 = 1;
        j22 = 0;
        k22 = 1;
      }
    } else {
      if (y0 < z0) {
        i1 = 0;
        j1 = 0;
        k1 = 1;
        i2 = 0;
        j22 = 1;
        k22 = 1;
      } else if (x0 < z0) {
        i1 = 0;
        j1 = 1;
        k1 = 0;
        i2 = 0;
        j22 = 1;
        k22 = 1;
      } else {
        i1 = 0;
        j1 = 1;
        k1 = 0;
        i2 = 1;
        j22 = 1;
        k22 = 0;
      }
    }
    const x1 = x0 - i1 + G3;
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3;
    const y2 = y0 - j22 + 2 * G3;
    const z2 = z0 - k22 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3;
    const y3 = y0 - 1 + 3 * G3;
    const z3 = z0 - 1 + 3 * G3;
    const ii = i & 255;
    const jj = j2 & 255;
    const kk = k2 & 255;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 < 0)
      n0 = 0;
    else {
      const gi0 = permMod12[ii + perm[jj + perm[kk]]] * 3;
      t0 *= t0;
      n0 = t0 * t0 * (grad3[gi0] * x0 + grad3[gi0 + 1] * y0 + grad3[gi0 + 2] * z0);
    }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 < 0)
      n1 = 0;
    else {
      const gi1 = permMod12[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3;
      t1 *= t1;
      n1 = t1 * t1 * (grad3[gi1] * x1 + grad3[gi1 + 1] * y1 + grad3[gi1 + 2] * z1);
    }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 < 0)
      n2 = 0;
    else {
      const gi2 = permMod12[ii + i2 + perm[jj + j22 + perm[kk + k22]]] * 3;
      t2 *= t2;
      n2 = t2 * t2 * (grad3[gi2] * x2 + grad3[gi2 + 1] * y2 + grad3[gi2 + 2] * z2);
    }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 < 0)
      n3 = 0;
    else {
      const gi3 = permMod12[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3;
      t3 *= t3;
      n3 = t3 * t3 * (grad3[gi3] * x3 + grad3[gi3 + 1] * y3 + grad3[gi3 + 2] * z3);
    }
    return 32 * (n0 + n1 + n2 + n3);
  }
  noise4D(x, y, z, w2) {
    const perm = this.perm;
    let n0, n1, n2, n3, n4;
    const s = (x + y + z + w2) * F4;
    const i = Math.floor(x + s);
    const j2 = Math.floor(y + s);
    const k2 = Math.floor(z + s);
    const l = Math.floor(w2 + s);
    const t = (i + j2 + k2 + l) * G4;
    const X0 = i - t;
    const Y0 = j2 - t;
    const Z0 = k2 - t;
    const W0 = l - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    const z0 = z - Z0;
    const w0 = w2 - W0;
    let rankx = 0;
    let ranky = 0;
    let rankz = 0;
    let rankw = 0;
    if (x0 > y0)
      rankx++;
    else
      ranky++;
    if (x0 > z0)
      rankx++;
    else
      rankz++;
    if (x0 > w0)
      rankx++;
    else
      rankw++;
    if (y0 > z0)
      ranky++;
    else
      rankz++;
    if (y0 > w0)
      ranky++;
    else
      rankw++;
    if (z0 > w0)
      rankz++;
    else
      rankw++;
    const i1 = rankx >= 3 ? 1 : 0;
    const j1 = ranky >= 3 ? 1 : 0;
    const k1 = rankz >= 3 ? 1 : 0;
    const l1 = rankw >= 3 ? 1 : 0;
    const i2 = rankx >= 2 ? 1 : 0;
    const j22 = ranky >= 2 ? 1 : 0;
    const k22 = rankz >= 2 ? 1 : 0;
    const l2 = rankw >= 2 ? 1 : 0;
    const i3 = rankx >= 1 ? 1 : 0;
    const j3 = ranky >= 1 ? 1 : 0;
    const k3 = rankz >= 1 ? 1 : 0;
    const l3 = rankw >= 1 ? 1 : 0;
    const x1 = x0 - i1 + G4;
    const y1 = y0 - j1 + G4;
    const z1 = z0 - k1 + G4;
    const w1 = w0 - l1 + G4;
    const x2 = x0 - i2 + 2 * G4;
    const y2 = y0 - j22 + 2 * G4;
    const z2 = z0 - k22 + 2 * G4;
    const w22 = w0 - l2 + 2 * G4;
    const x3 = x0 - i3 + 3 * G4;
    const y3 = y0 - j3 + 3 * G4;
    const z3 = z0 - k3 + 3 * G4;
    const w3 = w0 - l3 + 3 * G4;
    const x4 = x0 - 1 + 4 * G4;
    const y4 = y0 - 1 + 4 * G4;
    const z4 = z0 - 1 + 4 * G4;
    const w4 = w0 - 1 + 4 * G4;
    const ii = i & 255;
    const jj = j2 & 255;
    const kk = k2 & 255;
    const ll = l & 255;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0 - w0 * w0;
    if (t0 < 0)
      n0 = 0;
    else {
      const gi0 = perm[ii + perm[jj + perm[kk + perm[ll]]]] % 32 * 4;
      t0 *= t0;
      n0 = t0 * t0 * (grad4[gi0] * x0 + grad4[gi0 + 1] * y0 + grad4[gi0 + 2] * z0 + grad4[gi0 + 3] * w0);
    }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1 - w1 * w1;
    if (t1 < 0)
      n1 = 0;
    else {
      const gi1 = perm[ii + i1 + perm[jj + j1 + perm[kk + k1 + perm[ll + l1]]]] % 32 * 4;
      t1 *= t1;
      n1 = t1 * t1 * (grad4[gi1] * x1 + grad4[gi1 + 1] * y1 + grad4[gi1 + 2] * z1 + grad4[gi1 + 3] * w1);
    }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2 - w22 * w22;
    if (t2 < 0)
      n2 = 0;
    else {
      const gi2 = perm[ii + i2 + perm[jj + j22 + perm[kk + k22 + perm[ll + l2]]]] % 32 * 4;
      t2 *= t2;
      n2 = t2 * t2 * (grad4[gi2] * x2 + grad4[gi2 + 1] * y2 + grad4[gi2 + 2] * z2 + grad4[gi2 + 3] * w22);
    }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3 - w3 * w3;
    if (t3 < 0)
      n3 = 0;
    else {
      const gi3 = perm[ii + i3 + perm[jj + j3 + perm[kk + k3 + perm[ll + l3]]]] % 32 * 4;
      t3 *= t3;
      n3 = t3 * t3 * (grad4[gi3] * x3 + grad4[gi3 + 1] * y3 + grad4[gi3 + 2] * z3 + grad4[gi3 + 3] * w3);
    }
    let t4 = 0.6 - x4 * x4 - y4 * y4 - z4 * z4 - w4 * w4;
    if (t4 < 0)
      n4 = 0;
    else {
      const gi4 = perm[ii + 1 + perm[jj + 1 + perm[kk + 1 + perm[ll + 1]]]] % 32 * 4;
      t4 *= t4;
      n4 = t4 * t4 * (grad4[gi4] * x4 + grad4[gi4 + 1] * y4 + grad4[gi4 + 2] * z4 + grad4[gi4 + 3] * w4);
    }
    return 27 * (n0 + n1 + n2 + n3 + n4);
  }
};
function buildPermutationTable(random) {
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    p[i] = i;
  }
  for (let i = 0; i < 255; i++) {
    const r = i + ~~(random() * (256 - i));
    const aux = p[i];
    p[i] = p[r];
    p[r] = aux;
  }
  return p;
}
function alea(seed) {
  let s0 = 0;
  let s1 = 0;
  let s2 = 0;
  let c = 1;
  const mash = masher();
  s0 = mash(" ");
  s1 = mash(" ");
  s2 = mash(" ");
  s0 -= mash(seed);
  if (s0 < 0) {
    s0 += 1;
  }
  s1 -= mash(seed);
  if (s1 < 0) {
    s1 += 1;
  }
  s2 -= mash(seed);
  if (s2 < 0) {
    s2 += 1;
  }
  return function() {
    const t = 2091639 * s0 + c * 23283064365386963e-26;
    s0 = s1;
    s1 = s2;
    return s2 = t - (c = t | 0);
  };
}
function masher() {
  let n = 4022871197;
  return function(data) {
    data = data.toString();
    for (let i = 0; i < data.length; i++) {
      n += data.charCodeAt(i);
      let h = 0.02519603282416938 * n;
      n = h >>> 0;
      h -= n;
      h *= n;
      n = h >>> 0;
      h -= n;
      n += h * 4294967296;
    }
    return (n >>> 0) * 23283064365386963e-26;
  };
}
var TurbulenceField = class _TurbulenceField {
  constructor(scale, octaves, velocityMultiplier, timeScale) {
    this.scale = scale;
    this.octaves = octaves;
    this.velocityMultiplier = velocityMultiplier;
    this.timeScale = timeScale;
    this.type = "TurbulenceField";
    this.generator = new SimplexNoise();
    this.timeOffset = new Vector32();
    this.temp = new Vector32();
    this.temp2 = new Vector32();
    this.timeOffset.x = Math.random() / this.scale.x * this.timeScale.x;
    this.timeOffset.y = Math.random() / this.scale.y * this.timeScale.y;
    this.timeOffset.z = Math.random() / this.scale.z * this.timeScale.z;
  }
  initialize(particle) {
  }
  update(particle, delta) {
    const x = particle.position.x / this.scale.x;
    const y = particle.position.y / this.scale.y;
    const z = particle.position.z / this.scale.z;
    this.temp.set(0, 0, 0);
    let lvl = 1;
    for (let i = 0; i < this.octaves; i++) {
      this.temp2.set(this.generator.noise4D(x * lvl, y * lvl, z * lvl, this.timeOffset.x * lvl) / lvl, this.generator.noise4D(x * lvl, y * lvl, z * lvl, this.timeOffset.y * lvl) / lvl, this.generator.noise4D(x * lvl, y * lvl, z * lvl, this.timeOffset.z * lvl) / lvl);
      this.temp.add(this.temp2);
      lvl *= 2;
    }
    this.temp.multiply(this.velocityMultiplier);
    particle.velocity.addScaledVector(this.temp, delta);
  }
  toJSON() {
    return {
      type: this.type,
      scale: [this.scale.x, this.scale.y, this.scale.z],
      octaves: this.octaves,
      velocityMultiplier: [this.velocityMultiplier.x, this.velocityMultiplier.y, this.velocityMultiplier.z],
      timeScale: [this.timeScale.x, this.timeScale.y, this.timeScale.z]
    };
  }
  frameUpdate(delta) {
    this.timeOffset.x += delta * this.timeScale.x;
    this.timeOffset.y += delta * this.timeScale.y;
    this.timeOffset.z += delta * this.timeScale.z;
  }
  static fromJSON(json) {
    return new _TurbulenceField(new Vector32(json.scale[0], json.scale[1], json.scale[2]), json.octaves, new Vector32(json.velocityMultiplier[0], json.velocityMultiplier[1], json.velocityMultiplier[2]), new Vector32(json.timeScale[0], json.timeScale[1], json.timeScale[2]));
  }
  clone() {
    return new _TurbulenceField(this.scale.clone(), this.octaves, this.velocityMultiplier.clone(), this.timeScale.clone());
  }
  reset() {
  }
};
var generators = [];
var tempV = new Vector32();
var tempQ = new Quaternion2();
var Noise = class _Noise {
  constructor(frequency, power, positionAmount = new ConstantValue(1), rotationAmount = new ConstantValue(0)) {
    this.frequency = frequency;
    this.power = power;
    this.positionAmount = positionAmount;
    this.rotationAmount = rotationAmount;
    this.type = "Noise";
    this.duration = 0;
    if (generators.length === 0) {
      for (let i = 0; i < 100; i++) {
        generators.push(new SimplexNoise());
      }
    }
  }
  initialize(particle) {
    particle.lastPosNoise = new Vector32();
    if (typeof particle.rotation === "number") {
      particle.lastRotNoise = 0;
    } else {
      particle.lastRotNoise = new Quaternion2();
    }
    particle.generatorIndex = [randomInt(0, 100), randomInt(0, 100), randomInt(0, 100), randomInt(0, 100)];
    this.positionAmount.startGen(particle.memory);
    this.rotationAmount.startGen(particle.memory);
    this.frequency.startGen(particle.memory);
    this.power.startGen(particle.memory);
  }
  update(particle, _2) {
    let frequency = this.frequency.genValue(particle.memory, particle.age / particle.life);
    let power = this.power.genValue(particle.memory, particle.age / particle.life);
    let positionAmount = this.positionAmount.genValue(particle.memory, particle.age / particle.life);
    let rotationAmount = this.rotationAmount.genValue(particle.memory, particle.age / particle.life);
    if (positionAmount > 0 && particle.lastPosNoise !== void 0) {
      particle.position.sub(particle.lastPosNoise);
      tempV.set(generators[particle.generatorIndex[0]].noise2D(0, particle.age * frequency) * power * positionAmount, generators[particle.generatorIndex[1]].noise2D(0, particle.age * frequency) * power * positionAmount, generators[particle.generatorIndex[2]].noise2D(0, particle.age * frequency) * power * positionAmount);
      particle.position.add(tempV);
      particle.lastPosNoise.copy(tempV);
    }
    if (rotationAmount > 0 && particle.lastRotNoise !== void 0) {
      if (typeof particle.rotation === "number") {
        particle.rotation -= particle.lastRotNoise;
        particle.rotation += generators[particle.generatorIndex[3]].noise2D(0, particle.age * frequency) * Math.PI * power * rotationAmount;
      } else {
        particle.lastRotNoise.invert();
        particle.rotation.multiply(particle.lastRotNoise);
        tempQ.set(generators[particle.generatorIndex[0]].noise2D(0, particle.age * frequency) * power * rotationAmount, generators[particle.generatorIndex[1]].noise2D(0, particle.age * frequency) * power * rotationAmount, generators[particle.generatorIndex[2]].noise2D(0, particle.age * frequency) * power * rotationAmount, generators[particle.generatorIndex[3]].noise2D(0, particle.age * frequency) * power * rotationAmount).normalize();
        particle.rotation.multiply(tempQ);
        particle.lastRotNoise.copy(tempQ);
      }
    }
  }
  toJSON() {
    return {
      type: this.type,
      frequency: this.frequency.toJSON(),
      power: this.power.toJSON(),
      positionAmount: this.positionAmount.toJSON(),
      rotationAmount: this.rotationAmount.toJSON()
    };
  }
  frameUpdate(delta) {
    this.duration += delta;
  }
  static fromJSON(json) {
    return new _Noise(ValueGeneratorFromJSON(json.frequency), ValueGeneratorFromJSON(json.power), ValueGeneratorFromJSON(json.positionAmount), ValueGeneratorFromJSON(json.rotationAmount));
  }
  clone() {
    return new _Noise(this.frequency.clone(), this.power.clone(), this.positionAmount.clone(), this.rotationAmount.clone());
  }
  reset() {
  }
};
var TextureSequencer = class _TextureSequencer {
  constructor(scaleX = 0, scaleY = 0, position = new Vector32()) {
    this.scaleX = scaleX;
    this.scaleY = scaleY;
    this.position = position;
    this.locations = [];
  }
  transform(position, index) {
    position.x = this.locations[index % this.locations.length].x * this.scaleX + this.position.x;
    position.y = this.locations[index % this.locations.length].y * this.scaleY + this.position.y;
    position.z = this.position.z;
  }
  static fromJSON(json) {
    const textureSequencer = new _TextureSequencer(json.scaleX, json.scaleY, new Vector32(json.position[0], json.position[1], json.position[2]));
    textureSequencer.locations = json.locations.map((loc) => new Vector22(loc.x, loc.y));
    return textureSequencer;
  }
  clone() {
    const textureSequencer = new _TextureSequencer(this.scaleX, this.scaleY, this.position.clone());
    textureSequencer.locations = this.locations.map((loc) => loc.clone());
    return textureSequencer;
  }
  toJSON() {
    return {
      scaleX: this.scaleX,
      scaleY: this.scaleY,
      position: this.position,
      locations: this.locations.map((loc) => ({
        x: loc.x,
        y: loc.y
      }))
    };
  }
  fromImage(img, threshold) {
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height, { colorSpace: "srgb" });
    canvas.remove();
    this.locations.length = 0;
    for (let i = 0; i < data.height; i++) {
      for (let j2 = 0; j2 < data.width; j2++) {
        if (data.data[(i * data.width + j2) * 4 + 3] > threshold) {
          this.locations.push(new Vector22(j2, data.height - i));
        }
      }
    }
  }
};
function SequencerFromJSON(json) {
  switch (json.type) {
    case "TextureSequencer":
      return TextureSequencer.fromJSON(json);
    default:
      return new TextureSequencer();
  }
}
var ApplySequences = class _ApplySequences {
  constructor(delayBetweenParticles) {
    this.type = "ApplySequences";
    this.sequencers = [];
    this.time = 0;
    this.index = 0;
    this.pCount = 0;
    this.tempV = new Vector32();
    this.delay = delayBetweenParticles;
  }
  initialize(particle) {
    particle.id = this.pCount;
    particle.dst = new Vector32();
    particle.begin = new Vector32();
    particle.inMotion = false;
    this.pCount++;
  }
  reset() {
    this.time = 0;
    this.index = 0;
    this.pCount = 0;
  }
  update(particle, delta) {
    const sequencer = this.sequencers[this.index];
    const delay = particle.id * this.delay;
    if (this.time >= sequencer[0].a + delay && this.time <= sequencer[0].b + delay) {
      if (!particle.inMotion) {
        particle.inMotion = true;
        particle.begin.copy(particle.position);
        sequencer[1].transform(particle.dst, particle.id);
      }
      particle.position.lerpVectors(particle.begin, particle.dst, _ApplySequences.BEZIER.genValue((this.time - sequencer[0].a - delay) / (sequencer[0].b - sequencer[0].a)));
    } else if (this.time > sequencer[0].b + delay) {
      particle.inMotion = false;
    }
  }
  frameUpdate(delta) {
    while (this.index + 1 < this.sequencers.length && this.time >= this.sequencers[this.index + 1][0].a) {
      this.index++;
    }
    this.time += delta;
  }
  appendSequencer(range, sequencer) {
    this.sequencers.push([range, sequencer]);
  }
  toJSON() {
    return {
      type: this.type,
      delay: this.delay,
      sequencers: this.sequencers.map(([range, sequencer]) => ({
        range: range.toJSON(),
        sequencer: sequencer.toJSON()
      }))
    };
  }
  static fromJSON(json) {
    const seq = new _ApplySequences(json.delay);
    json.sequencers.forEach((sequencerJson) => {
      seq.sequencers.push([
        ValueGeneratorFromJSON(sequencerJson.range),
        SequencerFromJSON(sequencerJson.sequencer)
      ]);
    });
    return seq;
  }
  clone() {
    const applySequences = new _ApplySequences(this.delay);
    applySequences.sequencers = this.sequencers.map((seq) => [seq[0].clone(), seq[1].clone()]);
    return applySequences;
  }
};
ApplySequences.BEZIER = new Bezier(0, 0, 1, 1);
var ColorBySpeed = class _ColorBySpeed {
  constructor(color2, speedRange) {
    this.color = color2;
    this.speedRange = speedRange;
    this.type = "ColorBySpeed";
  }
  initialize(particle) {
    this.color.startGen(particle.memory);
  }
  update(particle, delta) {
    const t = (particle.startSpeed - this.speedRange.a) / (this.speedRange.b - this.speedRange.a);
    this.color.genColor(particle.memory, particle.color, t);
    particle.color.x *= particle.startColor.x;
    particle.color.y *= particle.startColor.y;
    particle.color.z *= particle.startColor.z;
    particle.color.w *= particle.startColor.w;
  }
  frameUpdate(delta) {
  }
  toJSON() {
    return {
      type: this.type,
      color: this.color.toJSON(),
      speedRange: this.speedRange.toJSON()
    };
  }
  static fromJSON(json) {
    return new _ColorBySpeed(ColorGeneratorFromJSON(json.color), IntervalValue.fromJSON(json.speedRange));
  }
  clone() {
    return new _ColorBySpeed(this.color.clone(), this.speedRange.clone());
  }
  reset() {
  }
};
var SizeBySpeed = class _SizeBySpeed {
  initialize(particle) {
    this.size.startGen(particle.memory);
  }
  constructor(size, speedRange) {
    this.size = size;
    this.speedRange = speedRange;
    this.type = "SizeBySpeed";
  }
  update(particle) {
    const t = (particle.startSpeed - this.speedRange.a) / (this.speedRange.b - this.speedRange.a);
    if (this.size instanceof Vector3Function) {
      this.size.genValue(particle.memory, particle.size, t).multiply(particle.startSize);
    } else {
      particle.size.copy(particle.startSize).multiplyScalar(this.size.genValue(particle.memory, t));
    }
  }
  toJSON() {
    return {
      type: this.type,
      size: this.size.toJSON(),
      speedRange: this.speedRange.toJSON()
    };
  }
  static fromJSON(json) {
    return new _SizeBySpeed(GeneratorFromJSON(json.size), IntervalValue.fromJSON(json.speedRange));
  }
  frameUpdate(delta) {
  }
  clone() {
    return new _SizeBySpeed(this.size.clone(), this.speedRange.clone());
  }
  reset() {
  }
};
var RotationBySpeed = class _RotationBySpeed {
  constructor(angularVelocity, speedRange) {
    this.angularVelocity = angularVelocity;
    this.speedRange = speedRange;
    this.type = "RotationBySpeed";
    this.tempQuat = new Quaternion2();
  }
  initialize(particle) {
    if (typeof particle.rotation === "number") {
      this.angularVelocity.startGen(particle.memory);
    }
  }
  update(particle, delta) {
    if (typeof particle.rotation === "number") {
      const t = (particle.startSpeed - this.speedRange.a) / (this.speedRange.b - this.speedRange.a);
      particle.rotation += delta * this.angularVelocity.genValue(particle.memory, t);
    }
  }
  toJSON() {
    return {
      type: this.type,
      angularVelocity: this.angularVelocity.toJSON(),
      speedRange: this.speedRange.toJSON()
    };
  }
  static fromJSON(json) {
    return new _RotationBySpeed(ValueGeneratorFromJSON(json.angularVelocity), IntervalValue.fromJSON(json.speedRange));
  }
  frameUpdate(delta) {
  }
  clone() {
    return new _RotationBySpeed(this.angularVelocity.clone(), this.speedRange.clone());
  }
  reset() {
  }
};
var LimitSpeedOverLife = class _LimitSpeedOverLife {
  initialize(particle) {
    this.speed.startGen(particle.memory);
  }
  constructor(speed, dampen) {
    this.speed = speed;
    this.dampen = dampen;
    this.type = "LimitSpeedOverLife";
  }
  update(particle, delta) {
    let speed = particle.velocity.length();
    let limit = this.speed.genValue(particle.memory, particle.age / particle.life);
    if (speed > limit) {
      const percent = (speed - limit) / speed;
      particle.velocity.multiplyScalar(1 - percent * this.dampen * delta * 20);
    }
  }
  toJSON() {
    return {
      type: this.type,
      speed: this.speed.toJSON(),
      dampen: this.dampen
    };
  }
  static fromJSON(json) {
    return new _LimitSpeedOverLife(ValueGeneratorFromJSON(json.speed), json.dampen);
  }
  frameUpdate(delta) {
  }
  clone() {
    return new _LimitSpeedOverLife(this.speed.clone(), this.dampen);
  }
  reset() {
  }
};
var BehaviorTypes = {
  ApplyForce: {
    type: "ApplyForce",
    constructor: ApplyForce,
    params: [
      ["direction", ["vec3"]],
      ["magnitude", ["value"]]
    ],
    loadJSON: ApplyForce.fromJSON
  },
  Noise: {
    type: "Noise",
    constructor: Noise,
    params: [
      ["frequency", ["value"]],
      ["power", ["value"]],
      ["positionAmount", ["value"]],
      ["rotationAmount", ["value"]]
    ],
    loadJSON: Noise.fromJSON
  },
  TurbulenceField: {
    type: "TurbulenceField",
    constructor: TurbulenceField,
    params: [
      ["scale", ["vec3"]],
      ["octaves", ["number"]],
      ["velocityMultiplier", ["vec3"]],
      ["timeScale", ["vec3"]]
    ],
    loadJSON: TurbulenceField.fromJSON
  },
  GravityForce: {
    type: "GravityForce",
    constructor: GravityForce,
    params: [
      ["center", ["vec3"]],
      ["magnitude", ["number"]]
    ],
    loadJSON: GravityForce.fromJSON
  },
  ColorOverLife: {
    type: "ColorOverLife",
    constructor: ColorOverLife,
    params: [["color", ["colorFunc"]]],
    loadJSON: ColorOverLife.fromJSON
  },
  RotationOverLife: {
    type: "RotationOverLife",
    constructor: RotationOverLife,
    params: [["angularVelocity", ["value", "valueFunc"]]],
    loadJSON: RotationOverLife.fromJSON
  },
  Rotation3DOverLife: {
    type: "Rotation3DOverLife",
    constructor: Rotation3DOverLife,
    params: [["angularVelocity", ["rotationFunc"]]],
    loadJSON: Rotation3DOverLife.fromJSON
  },
  SizeOverLife: {
    type: "SizeOverLife",
    constructor: SizeOverLife,
    params: [["size", ["value", "valueFunc", "vec3Func"]]],
    loadJSON: SizeOverLife.fromJSON
  },
  ColorBySpeed: {
    type: "ColorBySpeed",
    constructor: ColorBySpeed,
    params: [
      ["color", ["colorFunc"]],
      ["speedRange", ["range"]]
    ],
    loadJSON: ColorBySpeed.fromJSON
  },
  RotationBySpeed: {
    type: "RotationBySpeed",
    constructor: RotationBySpeed,
    params: [
      ["angularVelocity", ["value", "valueFunc"]],
      ["speedRange", ["range"]]
    ],
    loadJSON: RotationBySpeed.fromJSON
  },
  SizeBySpeed: {
    type: "SizeBySpeed",
    constructor: SizeBySpeed,
    params: [
      ["size", ["value", "valueFunc", "vec3Func"]],
      ["speedRange", ["range"]]
    ],
    loadJSON: SizeBySpeed.fromJSON
  },
  SpeedOverLife: {
    type: "SpeedOverLife",
    constructor: SpeedOverLife,
    params: [["speed", ["value", "valueFunc"]]],
    loadJSON: SpeedOverLife.fromJSON
  },
  FrameOverLife: {
    type: "FrameOverLife",
    constructor: FrameOverLife,
    params: [["frame", ["value", "valueFunc"]]],
    loadJSON: FrameOverLife.fromJSON
  },
  ForceOverLife: {
    type: "ForceOverLife",
    constructor: ForceOverLife,
    params: [
      ["x", ["value", "valueFunc"]],
      ["y", ["value", "valueFunc"]],
      ["z", ["value", "valueFunc"]]
    ],
    loadJSON: ForceOverLife.fromJSON
  },
  OrbitOverLife: {
    type: "OrbitOverLife",
    constructor: OrbitOverLife,
    params: [
      ["orbitSpeed", ["value", "valueFunc"]],
      ["axis", ["vec3"]]
    ],
    loadJSON: OrbitOverLife.fromJSON
  },
  WidthOverLength: {
    type: "WidthOverLength",
    constructor: WidthOverLength,
    params: [["width", ["value", "valueFunc"]]],
    loadJSON: WidthOverLength.fromJSON
  },
  ChangeEmitDirection: {
    type: "ChangeEmitDirection",
    constructor: ChangeEmitDirection,
    params: [["angle", ["value"]]],
    loadJSON: ChangeEmitDirection.fromJSON
  },
  EmitSubParticleSystem: {
    type: "EmitSubParticleSystem",
    constructor: EmitSubParticleSystem,
    params: [
      ["particleSystem", ["self"]],
      ["useVelocityAsBasis", ["boolean"]],
      ["subParticleSystem", ["particleSystem"]],
      ["mode", ["number"]],
      ["emitProbability", ["number"]]
    ],
    loadJSON: EmitSubParticleSystem.fromJSON
  },
  LimitSpeedOverLife: {
    type: "LimitSpeedOverLife",
    constructor: LimitSpeedOverLife,
    params: [
      ["speed", ["value", "valueFunc"]],
      ["dampen", ["number"]]
    ],
    loadJSON: LimitSpeedOverLife.fromJSON
  }
};
function BehaviorFromJSON(json, particleSystem) {
  if (BehaviorTypes[json.type]) {
    return BehaviorTypes[json.type].loadJSON(json, particleSystem);
  }
  return null;
}
var Plugins = [];
function loadPlugin(plugin) {
  const existing = Plugins.find((item) => item.id === plugin.id);
  if (!existing) {
    plugin.initialize();
    for (const emitterShape of plugin.emitterShapes) {
      if (!EmitterShapes[emitterShape.type]) {
        EmitterShapes[emitterShape.type] = emitterShape;
      }
    }
    for (const behavior of plugin.behaviors) {
      if (!BehaviorTypes[behavior.type]) {
        BehaviorTypes[behavior.type] = behavior;
      }
    }
  }
}

// ../biomesss/node_modules/three.quarks/dist/three.quarks.esm.js
var MeshSurfaceEmitter = class _MeshSurfaceEmitter {
  get geometry() {
    return this._geometry;
  }
  set geometry(geometry) {
    this._geometry = geometry;
    if (geometry === void 0) {
      return;
    }
    if (typeof geometry === "string") {
      return;
    }
    const tri = new Triangle();
    this._triangleIndexToArea.length = 0;
    let area2 = 0;
    if (!geometry.getIndex()) {
      return;
    }
    const array = geometry.getIndex().array;
    const triCount = array.length / 3;
    this._triangleIndexToArea.push(0);
    for (let i = 0; i < triCount; i++) {
      tri.setFromAttributeAndIndices(geometry.getAttribute("position"), array[i * 3], array[i * 3 + 1], array[i * 3 + 2]);
      area2 += tri.getArea();
      this._triangleIndexToArea.push(area2);
    }
    geometry.userData.triangleIndexToArea = this._triangleIndexToArea;
  }
  constructor(geometry) {
    this.type = "mesh_surface";
    this._triangleIndexToArea = [];
    this._tempA = new Vector3();
    this._tempB = new Vector3();
    this._tempC = new Vector3();
    if (!geometry) {
      return;
    }
    this.geometry = geometry;
  }
  initialize(p) {
    const geometry = this._geometry;
    if (!geometry || geometry.getIndex() === null) {
      p.position.set(0, 0, 0);
      p.velocity.set(0, 0, 1).multiplyScalar(p.startSpeed);
      return;
    }
    const triCount = this._triangleIndexToArea.length - 1;
    let left = 0, right = triCount;
    const target = Math.random() * this._triangleIndexToArea[triCount];
    while (left + 1 < right) {
      const mid = Math.floor((left + right) / 2);
      if (target < this._triangleIndexToArea[mid]) {
        right = mid;
      } else {
        left = mid;
      }
    }
    let u1 = Math.random();
    let u2 = Math.random();
    if (u1 + u2 > 1) {
      u1 = 1 - u1;
      u2 = 1 - u2;
    }
    const index1 = geometry.getIndex().array[left * 3];
    const index2 = geometry.getIndex().array[left * 3 + 1];
    const index3 = geometry.getIndex().array[left * 3 + 2];
    const positionBuffer = geometry.getAttribute("position");
    this._tempA.fromBufferAttribute(positionBuffer, index1);
    this._tempB.fromBufferAttribute(positionBuffer, index2);
    this._tempC.fromBufferAttribute(positionBuffer, index3);
    this._tempB.sub(this._tempA);
    this._tempC.sub(this._tempA);
    this._tempA.addScaledVector(this._tempB, u1).addScaledVector(this._tempC, u2);
    p.position.copy(this._tempA);
    this._tempA.copy(this._tempB).cross(this._tempC).normalize();
    p.velocity.copy(this._tempA).normalize().multiplyScalar(p.startSpeed);
  }
  toJSON() {
    return {
      type: "mesh_surface",
      mesh: this._geometry ? this._geometry.uuid : ""
    };
  }
  static fromJSON(json, meta) {
    return new _MeshSurfaceEmitter(meta.geometries[json.geometry]);
  }
  clone() {
    return new _MeshSurfaceEmitter(this._geometry);
  }
  update(system, delta) {
  }
};
var MeshSurfaceEmitterPlugin = {
  id: "three.quarks",
  initialize: () => {
  },
  emitterShapes: [{
    type: "mesh_surface",
    params: [["geometry", ["geometry"]]],
    constructor: MeshSurfaceEmitter,
    loadJSON: MeshSurfaceEmitter.fromJSON
  }],
  behaviors: []
};
var soft_fragment = `
#ifdef SOFT_PARTICLES

    /* #ifdef LOGDEPTH
    float distSample = linearize_depth_log(sampleDepth, near, far);
    #else
    float distSample = ortho ? linearize_depth_ortho(sampleDepth, near, far) : linearize_depth(sampleDepth, near, far);
    #endif */

    vec2 p2 = projPosition.xy / projPosition.w;
    
    p2 = 0.5 * p2 + 0.5;

    float readDepth = texture2D(depthTexture, p2.xy).r;
    float viewDepth = linearize_depth(readDepth);

    float softParticlesFade = saturate(SOFT_INV_FADE_DISTANCE * ((viewDepth - SOFT_NEAR_FADE) - linearDepth));
    
    gl_FragColor *= softParticlesFade;

    //gl_FragColor = vec4(softParticlesFade , 0, 0, 1);
#endif
`;
var soft_pars_fragment = `
#ifdef SOFT_PARTICLES

    uniform sampler2D depthTexture;
    uniform vec4 projParams;
    uniform vec2 softParams;

    varying vec4 projPosition;
    varying float linearDepth;

    #define SOFT_NEAR_FADE softParams.x
    #define SOFT_INV_FADE_DISTANCE softParams.y

    #define zNear projParams.x
    #define zFar projParams.y

    float linearize_depth(float d)
    {
        return (zFar * zNear) / (zFar - d * (zFar - zNear));
    }

#endif
`;
var soft_pars_vertex = `
#ifdef SOFT_PARTICLES
    varying vec4 projPosition;
    varying float linearDepth;
#endif
`;
var soft_vertex = `
#ifdef SOFT_PARTICLES
    projPosition = gl_Position;
    linearDepth = -mvPosition.z;
#endif
`;
var tile_fragment = `
#ifdef USE_MAP
    vec4 texelColor = texture2D( map, vUv);
    #ifdef TILE_BLEND
        texelColor = mix( texelColor, texture2D( map, vUvNext ), vUvBlend );
    #endif
    diffuseColor *= texelColor;
#endif
`;
var tile_pars_fragment = `
#if defined( USE_UV ) || defined( USE_ANISOTROPY )

	varying vec2 vUv;
#ifdef TILE_BLEND
    varying vec2 vUvNext;
    varying float vUvBlend;
#endif

#endif
#ifdef USE_MAP

	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#ifdef TILE_BLEND
    varying vec2 vMapUvNext;
#endif

#endif
#ifdef USE_ALPHAMAP

	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;

#endif
#ifdef USE_LIGHTMAP

	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;

#endif
#ifdef USE_AOMAP

	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;

#endif
#ifdef USE_BUMPMAP

	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;

#endif
#ifdef USE_NORMALMAP

	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;

#endif
#ifdef USE_DISPLACEMENTMAP

	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;

#endif
#ifdef USE_EMISSIVEMAP

	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;

#endif
#ifdef USE_METALNESSMAP

	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;

#endif
#ifdef USE_ROUGHNESSMAP

	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;

#endif
#ifdef USE_ANISOTROPYMAP

	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;

#endif
#ifdef USE_CLEARCOATMAP

	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;

#endif
#ifdef USE_CLEARCOAT_NORMALMAP

	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;

#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP

	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;

#endif
#ifdef USE_SHEEN_COLORMAP

	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;

#endif
#ifdef USE_SHEEN_ROUGHNESSMAP

	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;

#endif
#ifdef USE_IRIDESCENCEMAP

	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;

#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP

	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;

#endif
#ifdef USE_SPECULARMAP

	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;

#endif
#ifdef USE_SPECULAR_COLORMAP

	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;

#endif
#ifdef USE_SPECULAR_INTENSITYMAP

	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;

#endif
#ifdef USE_TRANSMISSIONMAP

	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;

#endif
#ifdef USE_THICKNESSMAP

	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;

#endif
`;
var tile_pars_vertex = `
#ifdef UV_TILE
    attribute float uvTile;
    uniform vec2 tileCount;
    
    mat3 makeTileTransform(float uvTile) {
        float col = mod(uvTile, tileCount.x);
        float row = (tileCount.y - floor(uvTile / tileCount.x) - 1.0);
        
        return mat3(
          1.0 / tileCount.x, 0.0, 0.0,
          0.0, 1.0 / tileCount.y, 0.0, 
          col / tileCount.x, row / tileCount.y, 1.0);
    }
#else
    mat3 makeTileTransform(float uvTile) {
        return mat3(1.0, 0.0, 0.0, 0.0, 1.0, 0.0, 0.0, 0.0, 1.0);
    }
#endif

#if defined( USE_UV ) || defined( USE_ANISOTROPY )

	varying vec2 vUv;
#ifdef TILE_BLEND
    varying vec2 vUvNext;
    varying float vUvBlend;
#endif

#endif
#ifdef USE_MAP

	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#ifdef TILE_BLEND
    varying vec2 vMapUvNext;
#endif

#endif
#ifdef USE_ALPHAMAP

	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;

#endif
#ifdef USE_LIGHTMAP

	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;

#endif
#ifdef USE_AOMAP

	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;

#endif
#ifdef USE_BUMPMAP

	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;

#endif
#ifdef USE_NORMALMAP

	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;

#endif
#ifdef USE_DISPLACEMENTMAP

	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;

#endif
#ifdef USE_EMISSIVEMAP

	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;

#endif
#ifdef USE_METALNESSMAP

	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;

#endif
#ifdef USE_ROUGHNESSMAP

	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;

#endif
#ifdef USE_ANISOTROPYMAP

	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;

#endif
#ifdef USE_CLEARCOATMAP

	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;

#endif
#ifdef USE_CLEARCOAT_NORMALMAP

	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;

#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP

	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;

#endif
#ifdef USE_SHEEN_COLORMAP

	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;

#endif
#ifdef USE_SHEEN_ROUGHNESSMAP

	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;

#endif
#ifdef USE_IRIDESCENCEMAP

	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;

#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP

	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;

#endif
#ifdef USE_SPECULARMAP

	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;

#endif
#ifdef USE_SPECULAR_COLORMAP

	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;

#endif
#ifdef USE_SPECULAR_INTENSITYMAP

	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;

#endif
#ifdef USE_TRANSMISSIONMAP

	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;

#endif
#ifdef USE_THICKNESSMAP

	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;

#endif
`;
var tile_vertex = `
#ifdef UV_TILE
    mat3 tileTransform = makeTileTransform(floor(uvTile));
    #ifdef TILE_BLEND
        mat3 nextTileTransform = makeTileTransform(ceil(uvTile));
        vUvBlend = fract(uvTile);
    #endif
#else
    mat3 tileTransform = makeTileTransform(0.0);
#endif

#if defined( USE_UV ) || defined( USE_ANISOTROPY )

vUv = (tileTransform *vec3( uv, 1 )).xy;
#if defined( TILE_BLEND ) && defined( UV_TILE )
    vUvNext = (nextTileTransform *vec3( uv, 1 )).xy;
#endif

#endif
#ifdef USE_MAP

vMapUv = ( tileTransform * (mapTransform * vec3( MAP_UV, 1 ) )).xy;
#if defined( TILE_BLEND ) && defined( UV_TILE )
    vMapUvNext = (nextTileTransform * (mapTransform * vec3( MAP_UV, 1 ))).xy;
#endif

#endif
#ifdef USE_ALPHAMAP

vAlphaMapUv = ( tileTransform * (alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) )).xy;
    
#endif
#ifdef USE_LIGHTMAP

vLightMapUv = ( tileTransform * (lightMapTransform * vec3( LIGHTMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_AOMAP

vAoMapUv = ( tileTransform * (aoMapTransform * vec3( AOMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_BUMPMAP

vBumpMapUv = ( tileTransform * (bumpMapTransform * vec3( BUMPMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_NORMALMAP

vNormalMapUv = ( tileTransform * (normalMapTransform * vec3( NORMALMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_DISPLACEMENTMAP

vDisplacementMapUv = ( tileTransform * (displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_EMISSIVEMAP

vEmissiveMapUv = ( tileTransform * (emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_METALNESSMAP

vMetalnessMapUv = ( tileTransform * (metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_ROUGHNESSMAP

vRoughnessMapUv = ( tileTransform * (roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_ANISOTROPYMAP

vAnisotropyMapUv = ( tileTransform * (anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_CLEARCOATMAP

vClearcoatMapUv = ( tileTransform * (clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_CLEARCOAT_NORMALMAP

vClearcoatNormalMapUv = ( tileTransform * (clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP

vClearcoatRoughnessMapUv = ( tileTransform * (clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_IRIDESCENCEMAP

vIridescenceMapUv = ( tileTransform * (iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP

vIridescenceThicknessMapUv = ( tileTransform * (iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_SHEEN_COLORMAP

vSheenColorMapUv = ( tileTransform * (sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_SHEEN_ROUGHNESSMAP

vSheenRoughnessMapUv = ( tileTransform * (sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_SPECULARMAP

vSpecularMapUv = ( tileTransform * (specularMapTransform * vec3( SPECULARMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_SPECULAR_COLORMAP

vSpecularColorMapUv = ( tileTransform * (specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_SPECULAR_INTENSITYMAP

vSpecularIntensityMapUv = ( tileTransform * (specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_TRANSMISSIONMAP

vTransmissionMapUv = ( tileTransform * transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) )).xy;

#endif
#ifdef USE_THICKNESSMAP

vThicknessMapUv = ( tileTransform * thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) )).xy;

#endif

`;
function registerShaderChunks() {
  const ShaderChunk2 = ShaderChunk;
  if (!ShaderChunk2)
    return;
  ShaderChunk2["tile_pars_vertex"] = tile_pars_vertex;
  ShaderChunk2["tile_vertex"] = tile_vertex;
  ShaderChunk2["tile_pars_fragment"] = tile_pars_fragment;
  ShaderChunk2["tile_fragment"] = tile_fragment;
  ShaderChunk2["soft_pars_vertex"] = soft_pars_vertex;
  ShaderChunk2["soft_vertex"] = soft_vertex;
  ShaderChunk2["soft_pars_fragment"] = soft_pars_fragment;
  ShaderChunk2["soft_fragment"] = soft_fragment;
}
var ParticleEmitter = class extends Object3D {
  constructor(system) {
    super();
    this.type = "ParticleEmitter";
    this.system = system;
  }
  clone() {
    const system = this.system.clone();
    system.emitter.copy(this, true);
    return system.emitter;
  }
  dispose() {
  }
  extractFromCache(cache) {
    const values = [];
    for (const key in cache) {
      const data = cache[key];
      delete data.metadata;
      values.push(data);
    }
    return values;
  }
  toJSON(meta, options = {}) {
    const children = this.children;
    this.children = this.children.filter((child) => child.type !== "ParticleSystemPreview");
    const data = super.toJSON(meta);
    this.children = children;
    if (this.system !== null)
      data.object.ps = this.system.toJSON(meta, options);
    return data;
  }
};
var RenderMode;
(function(RenderMode2) {
  RenderMode2[RenderMode2["BillBoard"] = 0] = "BillBoard";
  RenderMode2[RenderMode2["StretchedBillBoard"] = 1] = "StretchedBillBoard";
  RenderMode2[RenderMode2["Mesh"] = 2] = "Mesh";
  RenderMode2[RenderMode2["Trail"] = 3] = "Trail";
  RenderMode2[RenderMode2["HorizontalBillBoard"] = 4] = "HorizontalBillBoard";
  RenderMode2[RenderMode2["VerticalBillBoard"] = 5] = "VerticalBillBoard";
})(RenderMode || (RenderMode = {}));
var VFXBatch = class extends Mesh {
  constructor(settings) {
    super();
    this.type = "VFXBatch";
    this.visibleSystems_ = [];
    this.maxParticles = 1e3;
    this.systems = /* @__PURE__ */ new Set();
    const layers = new Layers();
    layers.mask = settings.layers.mask;
    const newMat = settings.material.clone();
    newMat.defines = {};
    Object.assign(newMat.defines, settings.material.defines);
    this.settings = {
      instancingGeometry: settings.instancingGeometry,
      renderMode: settings.renderMode,
      renderOrder: settings.renderOrder,
      material: newMat,
      uTileCount: settings.uTileCount,
      vTileCount: settings.vTileCount,
      blendTiles: settings.blendTiles,
      softParticles: settings.softParticles,
      softNearFade: settings.softNearFade,
      softFarFade: settings.softFarFade,
      layers
    };
    this.frustumCulled = false;
    this.renderOrder = this.settings.renderOrder;
  }
  addSystem(system) {
    this.systems.add(system);
  }
  removeSystem(system) {
    this.systems.delete(system);
  }
  applyDepthTexture(depthTexture) {
    const uniform = this.material.uniforms["depthTexture"];
    if (uniform) {
      if (uniform.value !== depthTexture) {
        uniform.value = depthTexture;
        this.material.needsUpdate = true;
      }
    }
  }
  getVisibleSystems() {
    return Array.from(this.systems).filter((system) => system.emitter.visible);
  }
  collectVisibleSystems() {
    const result = this.visibleSystems_;
    result.length = 0;
    for (const system of this.systems) {
      if (system.emitter.visible)
        result.push(system);
    }
    return result;
  }
};
var UP = new Vector32(0, 0, 1);
var tempQ2 = new Quaternion2();
var tempV2 = new Vector32();
var tempV22 = new Vector32();
new Vector32();
var PREWARM_FPS = 60;
var DEFAULT_GEOMETRY = new PlaneGeometry(1, 1, 1, 1);
var ParticleSystem = class _ParticleSystem {
  set time(time) {
    this.emissionState.time = time;
  }
  get time() {
    return this.emissionState.time;
  }
  get layers() {
    return this.rendererSettings.layers;
  }
  get texture() {
    return this.rendererSettings.material.map;
  }
  set texture(texture) {
    this.rendererSettings.material.map = texture;
    this.neededToUpdateRender = true;
  }
  get material() {
    return this.rendererSettings.material;
  }
  set material(material) {
    this.rendererSettings.material = material;
    this.neededToUpdateRender = true;
  }
  get uTileCount() {
    return this.rendererSettings.uTileCount;
  }
  set uTileCount(u) {
    this.rendererSettings.uTileCount = u;
    this.neededToUpdateRender = true;
  }
  get vTileCount() {
    return this.rendererSettings.vTileCount;
  }
  set vTileCount(v2) {
    this.rendererSettings.vTileCount = v2;
    this.neededToUpdateRender = true;
  }
  get blendTiles() {
    return this.rendererSettings.blendTiles;
  }
  set blendTiles(v2) {
    this.rendererSettings.blendTiles = v2;
    this.neededToUpdateRender = true;
  }
  get softParticles() {
    return this.rendererSettings.softParticles;
  }
  set softParticles(v2) {
    this.rendererSettings.softParticles = v2;
    this.neededToUpdateRender = true;
  }
  get softNearFade() {
    return this.rendererSettings.softNearFade;
  }
  set softNearFade(v2) {
    this.rendererSettings.softNearFade = v2;
    this.neededToUpdateRender = true;
  }
  get softFarFade() {
    return this.rendererSettings.softFarFade;
  }
  set softFarFade(v2) {
    this.rendererSettings.softFarFade = v2;
    this.neededToUpdateRender = true;
  }
  get instancingGeometry() {
    return this.rendererSettings.instancingGeometry;
  }
  set instancingGeometry(geometry) {
    this.restart();
    this.particles.length = 0;
    this.rendererSettings.instancingGeometry = geometry;
    this.neededToUpdateRender = true;
  }
  get renderMode() {
    return this.rendererSettings.renderMode;
  }
  set renderMode(renderMode) {
    if (this.rendererSettings.renderMode !== renderMode) {
      let needRestart = false;
      if (this.rendererSettings.renderMode === RenderMode.Trail) {
        needRestart = true;
      }
      if (this.rendererSettings.renderMode === RenderMode.Mesh) {
        this.startRotation = new ConstantValue(0);
      }
      switch (renderMode) {
        case RenderMode.Trail:
          this.rendererEmitterSettings = {
            startLength: new ConstantValue(30),
            followLocalOrigin: false
          };
          needRestart = true;
          break;
        case RenderMode.Mesh:
          this.rendererEmitterSettings = {
            geometry: DEFAULT_GEOMETRY
          };
          this.startRotation = new AxisAngleGenerator(new Vector32(0, 1, 0), new ConstantValue(0));
          break;
        case RenderMode.StretchedBillBoard:
          this.rendererEmitterSettings = { speedFactor: 0, lengthFactor: 2 };
          this.rendererSettings.instancingGeometry = DEFAULT_GEOMETRY;
          break;
        case RenderMode.BillBoard:
        case RenderMode.VerticalBillBoard:
        case RenderMode.HorizontalBillBoard:
          this.rendererEmitterSettings = {};
          this.rendererSettings.instancingGeometry = DEFAULT_GEOMETRY;
          break;
      }
      this.rendererSettings.renderMode = renderMode;
      if (needRestart) {
        this.restart();
        this.particles.length = 0;
      }
      this.neededToUpdateRender = true;
    }
  }
  get renderOrder() {
    return this.rendererSettings.renderOrder;
  }
  set renderOrder(renderOrder) {
    this.rendererSettings.renderOrder = renderOrder;
    this.neededToUpdateRender = true;
  }
  get blending() {
    return this.rendererSettings.material.blending;
  }
  set blending(blending) {
    this.rendererSettings.material.blending = blending;
    this.neededToUpdateRender = true;
  }
  constructor(parameters) {
    this.temp = new Vector32();
    this.travelDistance = 0;
    this.normalMatrix = new Matrix3();
    this.memory = [];
    this.listeners = {};
    this.firstTimeUpdate = true;
    this.autoDestroy = parameters.autoDestroy === void 0 ? false : parameters.autoDestroy;
    this.duration = parameters.duration ?? 1;
    this.looping = parameters.looping === void 0 ? true : parameters.looping;
    this.prewarm = parameters.prewarm === void 0 ? false : parameters.prewarm;
    this.startLife = parameters.startLife ?? new ConstantValue(5);
    this.startSpeed = parameters.startSpeed ?? new ConstantValue(0);
    this.startRotation = parameters.startRotation ?? new ConstantValue(0);
    this.startSize = parameters.startSize ?? new ConstantValue(1);
    this.startColor = parameters.startColor ?? new ConstantColor(new Vector42(1, 1, 1, 1));
    this.emissionOverTime = parameters.emissionOverTime ?? new ConstantValue(10);
    this.emissionOverDistance = parameters.emissionOverDistance ?? new ConstantValue(0);
    this.emissionBursts = parameters.emissionBursts ?? [];
    this.onlyUsedByOther = parameters.onlyUsedByOther ?? false;
    this.emitterShape = parameters.shape ?? new SphereEmitter();
    this.behaviors = parameters.behaviors ?? new Array();
    this.worldSpace = parameters.worldSpace ?? false;
    this.rendererEmitterSettings = parameters.rendererEmitterSettings ?? {};
    if (parameters.renderMode === RenderMode.StretchedBillBoard) {
      const stretchedBillboardSettings = this.rendererEmitterSettings;
      if (parameters.speedFactor !== void 0) {
        stretchedBillboardSettings.speedFactor = parameters.speedFactor;
      }
      stretchedBillboardSettings.speedFactor = stretchedBillboardSettings.speedFactor ?? 0;
      stretchedBillboardSettings.lengthFactor = stretchedBillboardSettings.lengthFactor ?? 0;
    }
    this.rendererSettings = {
      instancingGeometry: parameters.instancingGeometry ?? DEFAULT_GEOMETRY,
      renderMode: parameters.renderMode ?? RenderMode.BillBoard,
      renderOrder: parameters.renderOrder ?? 0,
      material: parameters.material,
      uTileCount: parameters.uTileCount ?? 1,
      vTileCount: parameters.vTileCount ?? 1,
      blendTiles: parameters.blendTiles ?? false,
      softParticles: parameters.softParticles ?? false,
      softNearFade: parameters.softNearFade ?? 0,
      softFarFade: parameters.softFarFade ?? 0,
      layers: parameters.layers ?? new Layers()
    };
    this.neededToUpdateRender = true;
    this.particles = new Array();
    this.startTileIndex = parameters.startTileIndex || new ConstantValue(0);
    this.emitter = new ParticleEmitter(this);
    this.paused = false;
    this.particleNum = 0;
    this.emissionState = {
      isBursting: false,
      burstParticleIndex: 0,
      burstParticleCount: 0,
      burstIndex: 0,
      burstWaveIndex: 0,
      time: 0,
      waitEmiting: 0,
      travelDistance: 0
    };
    this.emissionBursts.forEach((burst) => burst.count.startGen(this.memory));
    this.emissionOverDistance.startGen(this.memory);
    this.emitEnded = false;
    this.markForDestroy = false;
    this.prewarmed = false;
  }
  pause() {
    this.paused = true;
  }
  play() {
    this.paused = false;
  }
  stop() {
    this.restart();
    this.pause();
  }
  spawn(count, emissionState, matrix) {
    tempQ2.setFromRotationMatrix(matrix);
    const translation = tempV2;
    const quaternion = tempQ2;
    const scale = tempV22;
    matrix.decompose(translation, quaternion, scale);
    for (let i = 0; i < count; i++) {
      emissionState.burstParticleIndex = i;
      this.particleNum++;
      while (this.particles.length < this.particleNum) {
        if (this.rendererSettings.renderMode === RenderMode.Trail) {
          this.particles.push(new TrailParticle());
        } else {
          this.particles.push(new SpriteParticle());
        }
      }
      const particle = this.particles[this.particleNum - 1];
      particle.reset();
      particle.speedModifier = 1;
      this.startColor.startGen(particle.memory);
      this.startColor.genColor(particle.memory, particle.startColor, this.emissionState.time);
      particle.color.copy(particle.startColor);
      this.startSpeed.startGen(particle.memory);
      particle.startSpeed = this.startSpeed.genValue(particle.memory, emissionState.time / this.duration);
      this.startLife.startGen(particle.memory);
      particle.life = this.startLife.genValue(particle.memory, emissionState.time / this.duration);
      particle.age = 0;
      this.startSize.startGen(particle.memory);
      if (this.startSize.type === "vec3function") {
        this.startSize.genValue(particle.memory, particle.startSize, emissionState.time / this.duration);
      } else {
        const size = this.startSize.genValue(particle.memory, emissionState.time / this.duration);
        particle.startSize.set(size, size, size);
      }
      this.startTileIndex.startGen(particle.memory);
      particle.uvTile = this.startTileIndex.genValue(particle.memory);
      particle.size.copy(particle.startSize);
      if (this.rendererSettings.renderMode === RenderMode.Mesh || this.rendererSettings.renderMode === RenderMode.BillBoard || this.rendererSettings.renderMode === RenderMode.VerticalBillBoard || this.rendererSettings.renderMode === RenderMode.HorizontalBillBoard || this.rendererSettings.renderMode === RenderMode.StretchedBillBoard) {
        const sprite = particle;
        this.startRotation.startGen(particle.memory);
        if (this.rendererSettings.renderMode === RenderMode.Mesh) {
          if (!(sprite.rotation instanceof Quaternion2)) {
            sprite.rotation = new Quaternion2();
          }
          if (this.startRotation.type === "rotation") {
            this.startRotation.genValue(particle.memory, sprite.rotation, 1, emissionState.time / this.duration);
          } else {
            sprite.rotation.setFromAxisAngle(UP, this.startRotation.genValue(sprite.memory, emissionState.time / this.duration));
          }
        } else {
          if (this.startRotation.type === "rotation") {
            sprite.rotation = 0;
          } else {
            sprite.rotation = this.startRotation.genValue(sprite.memory, emissionState.time / this.duration);
          }
        }
      } else if (this.rendererSettings.renderMode === RenderMode.Trail) {
        const trail = particle;
        this.rendererEmitterSettings.startLength.startGen(trail.memory);
        trail.length = this.rendererEmitterSettings.startLength.genValue(trail.memory, emissionState.time / this.duration);
      }
      this.emitterShape.initialize(particle, emissionState);
      if (this.rendererSettings.renderMode === RenderMode.Trail && this.rendererEmitterSettings.followLocalOrigin) {
        const trail = particle;
        trail.localPosition = new Vector32().copy(trail.position);
      }
      if (this.worldSpace) {
        particle.position.applyMatrix4(matrix);
        particle.startSize.multiply(scale).abs();
        particle.size.copy(particle.startSize);
        particle.velocity.multiply(scale).applyMatrix3(this.normalMatrix);
        if (particle.rotation && particle.rotation instanceof Quaternion2) {
          particle.rotation.multiplyQuaternions(tempQ2, particle.rotation);
        }
      } else {
        if (this.onlyUsedByOther) {
          particle.parentMatrix = matrix;
        }
      }
      for (let j2 = 0; j2 < this.behaviors.length; j2++) {
        this.behaviors[j2].initialize(particle, this);
      }
    }
  }
  endEmit() {
    this.emitEnded = true;
    if (this.autoDestroy) {
      this.markForDestroy = true;
    }
    this.fire({ type: "emitEnd", particleSystem: this });
  }
  dispose() {
    if (this._renderer)
      this._renderer.deleteSystem(this);
    this.emitter.dispose();
    if (this.emitter.parent)
      this.emitter.parent.remove(this.emitter);
    this.fire({ type: "destroy", particleSystem: this });
  }
  restart() {
    this.memory.length = 0;
    this.paused = false;
    this.particleNum = 0;
    this.emissionState.isBursting = false;
    this.emissionState.burstIndex = 0;
    this.emissionState.burstWaveIndex = 0;
    this.emissionState.time = 0;
    this.emissionState.waitEmiting = 0;
    this.behaviors.forEach((behavior) => {
      behavior.reset();
    });
    this.emitEnded = false;
    this.markForDestroy = false;
    this.prewarmed = false;
    this.emissionBursts.forEach((burst) => burst.count.startGen(this.memory));
    this.emissionOverDistance.startGen(this.memory);
  }
  update(delta) {
    if (this.paused)
      return;
    let currentParent = this.emitter;
    while (currentParent.parent) {
      currentParent = currentParent.parent;
    }
    if (currentParent.type !== "Scene") {
      this.dispose();
      return;
    }
    if (this.firstTimeUpdate) {
      this.firstTimeUpdate = false;
      this.emitter.updateWorldMatrix(true, false);
    }
    if (this.emitEnded && this.particleNum === 0) {
      if (this.markForDestroy && this.emitter.parent)
        this.dispose();
      return;
    }
    if (this.looping && this.prewarm && !this.prewarmed) {
      this.prewarmed = true;
      for (let i = 0; i < this.duration * PREWARM_FPS; i++) {
        this.update(1 / PREWARM_FPS);
      }
    }
    if (delta > 0.1) {
      delta = 0.1;
    }
    if (this.neededToUpdateRender) {
      if (this._renderer)
        this._renderer.updateSystem(this);
      this.neededToUpdateRender = false;
    }
    if (!this.onlyUsedByOther) {
      this.emit(delta, this.emissionState, this.emitter.matrixWorld);
    }
    this.emitterShape.update(this, delta);
    for (let j2 = 0; j2 < this.behaviors.length; j2++) {
      this.behaviors[j2].frameUpdate(delta);
      for (let i = 0; i < this.particleNum; i++) {
        if (!this.particles[i].died) {
          this.behaviors[j2].update(this.particles[i], delta);
        }
      }
    }
    for (let i = 0; i < this.particleNum; i++) {
      if (this.rendererEmitterSettings.followLocalOrigin && this.particles[i].localPosition) {
        this.particles[i].position.copy(this.particles[i].localPosition);
        if (this.particles[i].parentMatrix) {
          this.particles[i].position.applyMatrix4(this.particles[i].parentMatrix);
        } else {
          this.particles[i].position.applyMatrix4(this.emitter.matrixWorld);
        }
      } else {
        this.particles[i].position.addScaledVector(this.particles[i].velocity, delta * this.particles[i].speedModifier);
      }
      this.particles[i].age += delta;
    }
    if (this.rendererSettings.renderMode === RenderMode.Trail) {
      for (let i = 0; i < this.particleNum; i++) {
        const particle = this.particles[i];
        particle.update();
      }
    }
    for (let i = 0; i < this.particleNum; i++) {
      const particle = this.particles[i];
      if (particle.died && (!(particle instanceof TrailParticle) || particle.previous.length === 0)) {
        this.particles[i] = this.particles[this.particleNum - 1];
        this.particles[this.particleNum - 1] = particle;
        this.particleNum--;
        i--;
        this.fire({ type: "particleDied", particleSystem: this, particle });
      }
    }
  }
  emit(delta, emissionState, emitterMatrix) {
    if (emissionState.time > this.duration) {
      if (this.looping) {
        emissionState.time -= this.duration;
        emissionState.burstIndex = 0;
        this.behaviors.forEach((behavior) => {
          behavior.reset();
        });
      } else {
        if (!this.emitEnded && !this.onlyUsedByOther) {
          this.endEmit();
        }
      }
    }
    this.normalMatrix.getNormalMatrix(emitterMatrix);
    const totalSpawn = Math.ceil(emissionState.waitEmiting);
    this.spawn(totalSpawn, emissionState, emitterMatrix);
    emissionState.waitEmiting -= totalSpawn;
    while (emissionState.burstIndex < this.emissionBursts.length && this.emissionBursts[emissionState.burstIndex].time <= emissionState.time) {
      if (Math.random() < this.emissionBursts[emissionState.burstIndex].probability) {
        const count = this.emissionBursts[emissionState.burstIndex].count.genValue(this.memory, this.time);
        emissionState.isBursting = true;
        emissionState.burstParticleCount = count;
        this.spawn(count, emissionState, emitterMatrix);
        emissionState.isBursting = false;
      }
      emissionState.burstIndex++;
    }
    if (!this.emitEnded) {
      emissionState.waitEmiting += delta * this.emissionOverTime.genValue(this.memory, emissionState.time / this.duration);
      if (emissionState.previousWorldPos != void 0) {
        this.temp.set(emitterMatrix.elements[12], emitterMatrix.elements[13], emitterMatrix.elements[14]);
        emissionState.travelDistance += emissionState.previousWorldPos.distanceTo(this.temp);
        const emitPerMeter = this.emissionOverDistance.genValue(this.memory, emissionState.time / this.duration);
        if (emissionState.travelDistance * emitPerMeter > 0) {
          const count = Math.floor(emissionState.travelDistance * emitPerMeter);
          emissionState.travelDistance -= count / emitPerMeter;
          emissionState.waitEmiting += count;
        }
      }
    }
    if (emissionState.previousWorldPos === void 0)
      emissionState.previousWorldPos = new Vector32();
    emissionState.previousWorldPos.set(emitterMatrix.elements[12], emitterMatrix.elements[13], emitterMatrix.elements[14]);
    emissionState.time += delta;
  }
  toJSON(meta, options = {}) {
    const isRootObject = meta === void 0 || typeof meta === "string";
    if (isRootObject) {
      meta = {
        geometries: {},
        materials: {},
        textures: {},
        images: {},
        shapes: {},
        skeletons: {},
        animations: {},
        nodes: {}
      };
    }
    meta.materials[this.rendererSettings.material.uuid] = this.rendererSettings.material.toJSON(meta);
    if (options.useUrlForImage) {
      if (this.texture?.source !== void 0) {
        const image = this.texture.source;
        meta.images[image.uuid] = {
          uuid: image.uuid,
          url: this.texture.image.url
        };
      }
    }
    let rendererSettingsJSON;
    if (this.renderMode === RenderMode.Trail) {
      rendererSettingsJSON = {
        startLength: this.rendererEmitterSettings.startLength.toJSON(),
        followLocalOrigin: this.rendererEmitterSettings.followLocalOrigin
      };
    } else if (this.renderMode === RenderMode.Mesh) {
      rendererSettingsJSON = {};
    } else if (this.renderMode === RenderMode.StretchedBillBoard) {
      rendererSettingsJSON = {
        speedFactor: this.rendererEmitterSettings.speedFactor,
        lengthFactor: this.rendererEmitterSettings.lengthFactor
      };
    } else {
      rendererSettingsJSON = {};
    }
    const geometry = this.rendererSettings.instancingGeometry;
    if (meta.geometries && !meta.geometries[geometry.uuid]) {
      meta.geometries[geometry.uuid] = geometry.toJSON();
    }
    return {
      version: "3.0",
      autoDestroy: this.autoDestroy,
      looping: this.looping,
      prewarm: this.prewarm,
      duration: this.duration,
      shape: this.emitterShape.toJSON(),
      startLife: this.startLife.toJSON(),
      startSpeed: this.startSpeed.toJSON(),
      startRotation: this.startRotation.toJSON(),
      startSize: this.startSize.toJSON(),
      startColor: this.startColor.toJSON(),
      emissionOverTime: this.emissionOverTime.toJSON(),
      emissionOverDistance: this.emissionOverDistance.toJSON(),
      emissionBursts: this.emissionBursts.map((burst) => ({
        time: burst.time,
        count: burst.count.toJSON(),
        probability: burst.probability,
        interval: burst.interval,
        cycle: burst.cycle
      })),
      onlyUsedByOther: this.onlyUsedByOther,
      instancingGeometry: this.rendererSettings.instancingGeometry.uuid,
      renderOrder: this.renderOrder,
      renderMode: this.renderMode,
      rendererEmitterSettings: rendererSettingsJSON,
      material: this.rendererSettings.material.uuid,
      layers: this.layers.mask,
      startTileIndex: this.startTileIndex.toJSON(),
      uTileCount: this.uTileCount,
      vTileCount: this.vTileCount,
      blendTiles: this.blendTiles,
      softParticles: this.rendererSettings.softParticles,
      softFarFade: this.rendererSettings.softFarFade,
      softNearFade: this.rendererSettings.softNearFade,
      behaviors: this.behaviors.map((behavior) => behavior.toJSON()),
      worldSpace: this.worldSpace
    };
  }
  static fromJSON(json, meta, dependencies) {
    const shape = EmitterFromJSON(json.shape, meta);
    let rendererEmitterSettings;
    if (json.renderMode === RenderMode.Trail) {
      const trailSettings = json.rendererEmitterSettings;
      rendererEmitterSettings = {
        startLength: trailSettings.startLength != void 0 ? ValueGeneratorFromJSON(trailSettings.startLength) : new ConstantValue(30),
        followLocalOrigin: trailSettings.followLocalOrigin
      };
    } else if (json.renderMode === RenderMode.Mesh) {
      rendererEmitterSettings = {};
    } else if (json.renderMode === RenderMode.StretchedBillBoard) {
      rendererEmitterSettings = json.rendererEmitterSettings;
      if (json.speedFactor != void 0) {
        rendererEmitterSettings.speedFactor = json.speedFactor;
      }
    } else {
      rendererEmitterSettings = {};
    }
    const layers = new Layers();
    if (json.layers) {
      layers.mask = json.layers;
    }
    const ps = new _ParticleSystem({
      autoDestroy: json.autoDestroy,
      looping: json.looping,
      prewarm: json.prewarm,
      duration: json.duration,
      shape,
      startLife: ValueGeneratorFromJSON(json.startLife),
      startSpeed: ValueGeneratorFromJSON(json.startSpeed),
      startRotation: GeneratorFromJSON(json.startRotation),
      startSize: GeneratorFromJSON(json.startSize),
      startColor: ColorGeneratorFromJSON(json.startColor),
      emissionOverTime: ValueGeneratorFromJSON(json.emissionOverTime),
      emissionOverDistance: ValueGeneratorFromJSON(json.emissionOverDistance),
      emissionBursts: json.emissionBursts?.map((burst) => ({
        time: burst.time,
        count: typeof burst.count === "number" ? new ConstantValue(burst.count) : ValueGeneratorFromJSON(burst.count),
        probability: burst.probability ?? 1,
        interval: burst.interval ?? 0.1,
        cycle: burst.cycle ?? 1
      })),
      onlyUsedByOther: json.onlyUsedByOther,
      instancingGeometry: meta.geometries[json.instancingGeometry],
      renderMode: json.renderMode,
      rendererEmitterSettings,
      renderOrder: json.renderOrder,
      layers,
      material: json.material ? meta.materials[json.material] : json.texture ? new MeshBasicMaterial({
        map: meta.textures[json.texture],
        transparent: json.transparent ?? true,
        blending: json.blending,
        side: DoubleSide
      }) : new MeshBasicMaterial({
        color: 16777215,
        transparent: true,
        blending: AdditiveBlending,
        side: DoubleSide
      }),
      startTileIndex: typeof json.startTileIndex === "number" ? new ConstantValue(json.startTileIndex) : ValueGeneratorFromJSON(json.startTileIndex),
      uTileCount: json.uTileCount,
      vTileCount: json.vTileCount,
      blendTiles: json.blendTiles,
      softParticles: json.softParticles,
      softFarFade: json.softFarFade,
      softNearFade: json.softNearFade,
      behaviors: [],
      worldSpace: json.worldSpace
    });
    ps.behaviors = json.behaviors.map((behaviorJson) => {
      const behavior = BehaviorFromJSON(behaviorJson, ps);
      if (behavior && behavior.type === "EmitSubParticleSystem") {
        dependencies[behaviorJson.subParticleSystem] = behavior;
      }
      return behavior;
    }).filter((behavior) => behavior !== null);
    return ps;
  }
  addBehavior(behavior) {
    this.behaviors.push(behavior);
  }
  getRendererSettings() {
    return this.rendererSettings;
  }
  addEventListener(event, callback) {
    if (!this.listeners[event])
      this.listeners[event] = [];
    this.listeners[event].push(callback);
  }
  removeAllEventListeners(event) {
    if (this.listeners[event])
      this.listeners[event] = [];
  }
  removeEventListener(event, callback) {
    if (this.listeners[event]) {
      const index = this.listeners[event].indexOf(callback);
      if (index !== -1) {
        this.listeners[event].splice(index, 1);
      }
    }
  }
  fire(event) {
    if (this.listeners[event.type]) {
      this.listeners[event.type].forEach((callback) => callback(event));
    }
  }
  clone() {
    const newEmissionBursts = [];
    for (const emissionBurst of this.emissionBursts) {
      const newEmissionBurst = {};
      Object.assign(newEmissionBurst, emissionBurst);
      newEmissionBursts.push(newEmissionBurst);
    }
    const newBehaviors = [];
    for (const behavior of this.behaviors) {
      newBehaviors.push(behavior.clone());
    }
    let rendererEmitterSettings;
    if (this.renderMode === RenderMode.Trail) {
      rendererEmitterSettings = {
        startLength: this.rendererEmitterSettings.startLength.clone(),
        followLocalOrigin: this.rendererEmitterSettings.followLocalOrigin
      };
    } else if (this.renderMode === RenderMode.StretchedBillBoard) {
      rendererEmitterSettings = {
        lengthFactor: this.rendererEmitterSettings.lengthFactor,
        speedFactor: this.rendererEmitterSettings.speedFactor
      };
    } else {
      rendererEmitterSettings = {};
    }
    const layers = new Layers();
    layers.mask = this.layers.mask;
    return new _ParticleSystem({
      autoDestroy: this.autoDestroy,
      looping: this.looping,
      duration: this.duration,
      shape: this.emitterShape.clone(),
      startLife: this.startLife.clone(),
      startSpeed: this.startSpeed.clone(),
      startRotation: this.startRotation.clone(),
      startSize: this.startSize.clone(),
      startColor: this.startColor.clone(),
      emissionOverTime: this.emissionOverTime.clone(),
      emissionOverDistance: this.emissionOverDistance.clone(),
      emissionBursts: newEmissionBursts,
      onlyUsedByOther: this.onlyUsedByOther,
      instancingGeometry: this.rendererSettings.instancingGeometry,
      renderMode: this.renderMode,
      renderOrder: this.renderOrder,
      rendererEmitterSettings,
      material: this.rendererSettings.material,
      startTileIndex: this.startTileIndex,
      uTileCount: this.uTileCount,
      vTileCount: this.vTileCount,
      blendTiles: this.blendTiles,
      softParticles: this.softParticles,
      softFarFade: this.softFarFade,
      softNearFade: this.softNearFade,
      behaviors: newBehaviors,
      worldSpace: this.worldSpace,
      layers
    });
  }
};
function layout(buffers, fields) {
  const bytesPerInstance = buffers.reduce((sum, b) => sum + b.stride * (b.half ? 2 : 4), 0);
  return { buffers, bytesPerInstance, ...fields };
}
var BILLBOARD_LAYOUT = layout([
  {
    stride: 12,
    half: false,
    attributes: [
      { name: "offset", itemSize: 3, offset: 0 },
      { name: "rotation", itemSize: 1, offset: 3 },
      { name: "size", itemSize: 3, offset: 4 },
      { name: "uvTile", itemSize: 1, offset: 7 },
      { name: "color", itemSize: 4, offset: 8 }
    ]
  }
], {
  offset: { buffer: 0, offset: 0 },
  rotation: { buffer: 0, offset: 3 },
  rotationSize: 1,
  size: { buffer: 0, offset: 4 },
  uvTile: { buffer: 0, offset: 7 },
  color: { buffer: 0, offset: 8 },
  velocity: null
});
var STRETCHED_BILLBOARD_LAYOUT = layout([
  {
    stride: 16,
    half: false,
    attributes: [...BILLBOARD_LAYOUT.buffers[0].attributes, { name: "velocity", itemSize: 4, offset: 12 }]
  }
], {
  offset: { buffer: 0, offset: 0 },
  rotation: { buffer: 0, offset: 3 },
  rotationSize: 1,
  size: { buffer: 0, offset: 4 },
  uvTile: { buffer: 0, offset: 7 },
  color: { buffer: 0, offset: 8 },
  velocity: { buffer: 0, offset: 12 }
});
var MESH_LAYOUT = layout([
  {
    stride: 16,
    half: false,
    attributes: [
      { name: "offset", itemSize: 3, offset: 0 },
      { name: "uvTile", itemSize: 1, offset: 3 },
      { name: "rotation", itemSize: 4, offset: 4 },
      { name: "size", itemSize: 3, offset: 8 },
      { name: "color", itemSize: 4, offset: 12 }
    ]
  }
], {
  offset: { buffer: 0, offset: 0 },
  uvTile: { buffer: 0, offset: 3 },
  rotation: { buffer: 0, offset: 4 },
  rotationSize: 4,
  size: { buffer: 0, offset: 8 },
  color: { buffer: 0, offset: 12 },
  velocity: null
});
var BILLBOARD_HALF_LAYOUT = layout([
  {
    stride: 5,
    half: false,
    attributes: [
      { name: "offset", itemSize: 3, offset: 0 },
      { name: "rotation", itemSize: 1, offset: 3 },
      { name: "uvTile", itemSize: 1, offset: 4 }
    ]
  },
  {
    stride: 8,
    half: true,
    attributes: [
      { name: "color", itemSize: 4, offset: 0 },
      { name: "size", itemSize: 4, offset: 4 }
    ]
  }
], {
  offset: { buffer: 0, offset: 0 },
  rotation: { buffer: 0, offset: 3 },
  rotationSize: 1,
  uvTile: { buffer: 0, offset: 4 },
  color: { buffer: 1, offset: 0 },
  size: { buffer: 1, offset: 4 },
  velocity: null
});
var STRETCHED_BILLBOARD_HALF_LAYOUT = layout([
  BILLBOARD_HALF_LAYOUT.buffers[0],
  {
    stride: 12,
    half: true,
    attributes: [...BILLBOARD_HALF_LAYOUT.buffers[1].attributes, { name: "velocity", itemSize: 4, offset: 8 }]
  }
], {
  offset: { buffer: 0, offset: 0 },
  rotation: { buffer: 0, offset: 3 },
  rotationSize: 1,
  uvTile: { buffer: 0, offset: 4 },
  color: { buffer: 1, offset: 0 },
  size: { buffer: 1, offset: 4 },
  velocity: { buffer: 1, offset: 8 }
});
var MESH_HALF_LAYOUT = layout([
  {
    stride: 4,
    half: false,
    attributes: [
      { name: "offset", itemSize: 3, offset: 0 },
      { name: "uvTile", itemSize: 1, offset: 3 }
    ]
  },
  {
    stride: 12,
    half: true,
    attributes: [
      { name: "rotation", itemSize: 4, offset: 0 },
      { name: "color", itemSize: 4, offset: 4 },
      { name: "size", itemSize: 4, offset: 8 }
    ]
  }
], {
  offset: { buffer: 0, offset: 0 },
  uvTile: { buffer: 0, offset: 3 },
  rotation: { buffer: 1, offset: 0 },
  rotationSize: 4,
  color: { buffer: 1, offset: 4 },
  size: { buffer: 1, offset: 8 },
  velocity: null
});
function supportsFloat16Array() {
  return typeof globalThis.Float16Array === "function";
}
function getSpriteInstanceLayout(renderMode, options = {}) {
  const half = options.halfFloat === true && supportsFloat16Array();
  switch (renderMode) {
    case RenderMode.Mesh:
      return half ? MESH_HALF_LAYOUT : MESH_LAYOUT;
    case RenderMode.StretchedBillBoard:
      return half ? STRETCHED_BILLBOARD_HALF_LAYOUT : STRETCHED_BILLBOARD_LAYOUT;
    case RenderMode.BillBoard:
    case RenderMode.HorizontalBillBoard:
    case RenderMode.VerticalBillBoard:
      return half ? BILLBOARD_HALF_LAYOUT : BILLBOARD_LAYOUT;
    default:
      throw new Error("render mode unavailable");
  }
}
var TRAIL_VERTEX_LAYOUT = {
  stride: 17,
  position: 0,
  previous: 3,
  next: 6,
  side: 9,
  width: 10,
  uv: 11,
  color: 13,
  attributes: [
    { name: "position", itemSize: 3, offset: 0 },
    { name: "previous", itemSize: 3, offset: 3 },
    { name: "next", itemSize: 3, offset: 6 },
    { name: "side", itemSize: 1, offset: 9 },
    { name: "width", itemSize: 1, offset: 10 },
    { name: "uv", itemSize: 2, offset: 11 },
    { name: "color", itemSize: 4, offset: 13 }
  ]
};
var BaseSpriteBatch = class extends VFXBatch {
  get instanceBuffer() {
    return this.instanceBuffers[0];
  }
  constructor(settings) {
    super(settings);
    this.instanceBuffers = [];
    this.scratch_ = null;
    this.repack_ = null;
    this.vector_ = new Vector32();
    this.vector2_ = new Vector32();
    this.vector3_ = new Vector32();
    this.quaternion_ = new Quaternion2();
    this.quaternion2_ = new Quaternion2();
    this.quaternion3_ = new Quaternion2();
    this.rotationMat_ = new Matrix3();
    this.rotationMat2_ = new Matrix3();
    this.maxParticles = 1e3;
    this.layout = getSpriteInstanceLayout(settings.renderMode);
  }
  get fullLayout() {
    return getSpriteInstanceLayout(this.settings.renderMode);
  }
  buildExpandableBuffers() {
    this.instanceBuffers = this.layout.buffers.map((bufferLayout) => {
      const length = this.maxParticles * bufferLayout.stride;
      const array = bufferLayout.half ? new globalThis.Float16Array(length) : new Float32Array(length);
      const buffer = new InstancedInterleavedBuffer(array, bufferLayout.stride, 1);
      buffer.setUsage(DynamicDrawUsage);
      for (const attribute of bufferLayout.attributes) {
        this.geometry.setAttribute(attribute.name, new InterleavedBufferAttribute(buffer, attribute.itemSize, attribute.offset));
      }
      return buffer;
    });
    const full = this.fullLayout;
    if (this.layout !== full) {
      this.scratch_ = new Float32Array(this.maxParticles * full.buffers[0].stride);
      const sources = full.buffers[0].attributes;
      const table = [];
      this.layout.buffers.forEach((bufferLayout, b) => {
        for (const attribute of bufferLayout.attributes) {
          const source = sources.find((s) => s.name === attribute.name);
          table.push(b, attribute.offset, source.offset, Math.min(attribute.itemSize, source.itemSize));
        }
      });
      this.repack_ = new Int32Array(table);
    } else {
      this.scratch_ = null;
      this.repack_ = null;
    }
  }
  setupBuffers() {
    if (this.geometry)
      this.geometry.dispose();
    this.geometry = new InstancedBufferGeometry();
    this.geometry.instanceCount = 0;
    this.geometry.setIndex(this.settings.instancingGeometry.getIndex());
    if (this.settings.instancingGeometry.hasAttribute("normal")) {
      this.geometry.setAttribute("normal", this.settings.instancingGeometry.getAttribute("normal"));
    }
    this.geometry.setAttribute("position", this.settings.instancingGeometry.getAttribute("position"));
    if (this.settings.instancingGeometry.hasAttribute("uv")) {
      this.geometry.setAttribute("uv", this.settings.instancingGeometry.getAttribute("uv"));
    }
    this.buildExpandableBuffers();
  }
  expandBuffers(target) {
    while (target >= this.maxParticles) {
      this.maxParticles *= 2;
    }
    this.setupBuffers();
  }
  update() {
    const visibleSystems = this.collectVisibleSystems();
    let particleCount = 0;
    for (let s = 0; s < visibleSystems.length; s++) {
      particleCount += visibleSystems[s].particleNum;
    }
    if (particleCount > this.maxParticles) {
      this.expandBuffers(particleCount);
    }
    const full = this.fullLayout;
    const stride = full.buffers[0].stride;
    const oOffset = full.offset.offset;
    const oRotation = full.rotation.offset;
    const oSize = full.size.offset;
    const oUvTile = full.uvTile.offset;
    const oColor = full.color.offset;
    const oVelocity = full.velocity ? full.velocity.offset : -1;
    const isMesh = this.settings.renderMode === RenderMode.Mesh;
    const array = this.scratch_ ?? this.instanceBuffers[0].array;
    let index = 0;
    for (let s = 0; s < visibleSystems.length; s++) {
      const system = visibleSystems[s];
      const emitter = system.emitter;
      if (emitter.updateMatrixWorld) {
        emitter.updateWorldMatrix(true, false);
        emitter.updateMatrixWorld(true);
      }
      const particles = system.particles;
      const particleNum = system.particleNum;
      const rotation = this.quaternion2_;
      const translation = this.vector2_;
      const scale = this.vector3_;
      system.emitter.matrixWorld.decompose(translation, rotation, scale);
      this.rotationMat_.setFromMatrix4(system.emitter.matrixWorld);
      const worldSpace = system.worldSpace;
      const emitterMatrix = system.emitter.matrixWorld.elements;
      const scaleX = Math.abs(scale.x);
      const scaleY = Math.abs(scale.y);
      const scaleZ = Math.abs(scale.z);
      let speedFactor = 0;
      let lengthFactor = 0;
      if (oVelocity >= 0) {
        speedFactor = system.rendererEmitterSettings.speedFactor;
        if (speedFactor === 0)
          speedFactor = 1e-3;
        lengthFactor = system.rendererEmitterSettings.lengthFactor;
      }
      for (let j2 = 0; j2 < particleNum; j2++, index++) {
        const particle = particles[j2];
        const base = index * stride;
        if (isMesh) {
          let q2;
          if (worldSpace) {
            q2 = particle.rotation;
          } else {
            let parentQ;
            if (particle.parentMatrix) {
              parentQ = this.quaternion3_.setFromRotationMatrix(particle.parentMatrix);
            } else {
              parentQ = rotation;
            }
            q2 = this.quaternion_;
            q2.copy(parentQ).multiply(particle.rotation);
          }
          array[base + oRotation] = q2.x;
          array[base + oRotation + 1] = q2.y;
          array[base + oRotation + 2] = q2.z;
          array[base + oRotation + 3] = q2.w;
        } else {
          array[base + oRotation] = particle.rotation;
        }
        const position = particle.position;
        const size = particle.size;
        if (worldSpace) {
          array[base + oOffset] = position.x;
          array[base + oOffset + 1] = position.y;
          array[base + oOffset + 2] = position.z;
          array[base + oSize] = size.x;
          array[base + oSize + 1] = size.y;
          array[base + oSize + 2] = size.z;
        } else {
          const e = particle.parentMatrix ? particle.parentMatrix.elements : emitterMatrix;
          const x = position.x, y = position.y, z = position.z;
          const w2 = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
          array[base + oOffset] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w2;
          array[base + oOffset + 1] = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w2;
          array[base + oOffset + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w2;
          if (particle.parentMatrix) {
            array[base + oSize] = size.x;
            array[base + oSize + 1] = size.y;
            array[base + oSize + 2] = size.z;
          } else {
            array[base + oSize] = size.x * scaleX;
            array[base + oSize + 1] = size.y * scaleY;
            array[base + oSize + 2] = size.z * scaleZ;
          }
        }
        const color2 = particle.color;
        array[base + oColor] = color2.x;
        array[base + oColor + 1] = color2.y;
        array[base + oColor + 2] = color2.z;
        array[base + oColor + 3] = color2.w;
        array[base + oUvTile] = particle.uvTile;
        if (oVelocity >= 0) {
          let vec;
          if (worldSpace) {
            vec = particle.velocity;
          } else {
            vec = this.vector_;
            if (particle.parentMatrix) {
              this.rotationMat2_.setFromMatrix4(particle.parentMatrix);
              vec.copy(particle.velocity).applyMatrix3(this.rotationMat2_);
            } else {
              vec.copy(particle.velocity).applyMatrix3(this.rotationMat_);
            }
          }
          array[base + oVelocity] = vec.x * speedFactor;
          array[base + oVelocity + 1] = vec.y * speedFactor;
          array[base + oVelocity + 2] = vec.z * speedFactor;
          array[base + oVelocity + 3] = lengthFactor;
        }
      }
    }
    this.geometry.instanceCount = index;
    if (this.repack_ !== null)
      this.repack(index, stride);
    if (index > 0) {
      for (let b = 0; b < this.instanceBuffers.length; b++) {
        const buffer = this.instanceBuffers[b];
        buffer.clearUpdateRanges();
        buffer.addUpdateRange(0, index * this.layout.buffers[b].stride);
        buffer.needsUpdate = true;
      }
    }
  }
  repack(count, sourceStride) {
    const source = this.scratch_;
    const table = this.repack_;
    const buffers = this.layout.buffers;
    for (let t = 0; t < table.length; t += 4) {
      const b = table[t];
      const target = this.instanceBuffers[b].array;
      const targetStride = buffers[b].stride;
      const dstOffset = table[t + 1];
      const srcOffset = table[t + 2];
      const n = table[t + 3];
      for (let i = 0; i < count; i++) {
        const d = i * targetStride + dstOffset;
        const s = i * sourceStride + srcOffset;
        for (let k2 = 0; k2 < n; k2++)
          target[d + k2] = source[s + k2];
      }
    }
  }
  dispose() {
    this.geometry.dispose();
  }
};
var BaseTrailBatch = class extends VFXBatch {
  constructor(settings) {
    super(settings);
    this.vector_ = new Vector32();
    this.vector2_ = new Vector32();
    this.vector3_ = new Vector32();
    this.quaternion_ = new Quaternion2();
    this.maxParticles = 1e4;
  }
  setupBuffers() {
    if (this.geometry)
      this.geometry.dispose();
    this.geometry = new BufferGeometry();
    this.geometry.setDrawRange(0, 0);
    const vertexCapacity = this.maxParticles * 2;
    const indexArray = vertexCapacity <= 65536 ? new Uint16Array(this.maxParticles * 6) : new Uint32Array(this.maxParticles * 6);
    this.indexBuffer = new BufferAttribute(indexArray, 1);
    this.indexBuffer.setUsage(DynamicDrawUsage);
    this.geometry.setIndex(this.indexBuffer);
    const layout2 = TRAIL_VERTEX_LAYOUT;
    this.vertexBuffer = new InterleavedBuffer(new Float32Array(vertexCapacity * layout2.stride), layout2.stride);
    this.vertexBuffer.setUsage(DynamicDrawUsage);
    for (const attribute of layout2.attributes) {
      this.geometry.setAttribute(attribute.name, new InterleavedBufferAttribute(this.vertexBuffer, attribute.itemSize, attribute.offset));
    }
  }
  expandBuffers(target) {
    while (target >= this.maxParticles) {
      this.maxParticles *= 2;
    }
    this.setupBuffers();
  }
  update() {
    let index = 0;
    let triangles = 0;
    let particleCount = 0;
    const visibleSystems = this.collectVisibleSystems();
    for (let s = 0; s < visibleSystems.length; s++) {
      const system = visibleSystems[s];
      for (let j2 = 0; j2 < system.particleNum; j2++) {
        particleCount += system.particles[j2].previous.length * 2;
      }
    }
    if (particleCount > this.maxParticles) {
      this.expandBuffers(particleCount);
    }
    const layout2 = TRAIL_VERTEX_LAYOUT;
    const stride = layout2.stride;
    const oPosition = layout2.position;
    const oPrevious = layout2.previous;
    const oNext = layout2.next;
    const oSide = layout2.side;
    const oWidth = layout2.width;
    const oUv = layout2.uv;
    const oColor = layout2.color;
    const array = this.vertexBuffer.array;
    const indices = this.indexBuffer.array;
    const uTileCount = this.settings.uTileCount;
    const vTileCount = this.settings.vTileCount;
    const tileWidth = 1 / uTileCount;
    const tileHeight = 1 / vTileCount;
    for (let s = 0; s < visibleSystems.length; s++) {
      const system = visibleSystems[s];
      const emitter = system.emitter;
      if (emitter.updateMatrixWorld) {
        emitter.updateWorldMatrix(true, false);
        emitter.updateMatrixWorld(true);
      }
      const rotation = this.quaternion_;
      const translation = this.vector2_;
      const scale = this.vector3_;
      system.emitter.matrixWorld.decompose(translation, rotation, scale);
      const objectScale = (Math.abs(scale.x) + Math.abs(scale.y) + Math.abs(scale.z)) / 3;
      const worldSpace = system.worldSpace;
      const emitterMatrix = system.emitter.matrixWorld.elements;
      const particles = system.particles;
      const particleNum = system.particleNum;
      for (let j2 = 0; j2 < particleNum; j2++) {
        const particle = particles[j2];
        const col = particle.uvTile % vTileCount;
        const row = Math.floor(particle.uvTile / vTileCount + 1e-3);
        const e = worldSpace ? null : particle.parentMatrix ? particle.parentMatrix.elements : emitterMatrix;
        const widthScale = worldSpace || particle.parentMatrix ? 1 : objectScale;
        const trailLength = particle.previous.length;
        const iter = particle.previous.values();
        let curIter = iter.next();
        let previous = curIter.value;
        let current = previous;
        if (!curIter.done)
          curIter = iter.next();
        let next;
        if (curIter.value !== void 0) {
          next = curIter.value;
        } else {
          next = current;
        }
        for (let i = 0; i < trailLength; i++, index += 2) {
          const b0 = index * stride;
          const b1 = b0 + stride;
          writePoint(array, b0 + oPosition, b1 + oPosition, current.position, e);
          writePoint(array, b0 + oPrevious, b1 + oPrevious, previous.position, e);
          writePoint(array, b0 + oNext, b1 + oNext, next.position, e);
          array[b0 + oSide] = 1;
          array[b1 + oSide] = -1;
          const width = current.size * widthScale;
          array[b0 + oWidth] = width;
          array[b1 + oWidth] = width;
          const u = (i / trailLength + col) * tileWidth;
          array[b0 + oUv] = u;
          array[b0 + oUv + 1] = (vTileCount - row - 1) * tileHeight;
          array[b1 + oUv] = u;
          array[b1 + oUv + 1] = (vTileCount - row) * tileHeight;
          const color2 = current.color;
          array[b0 + oColor] = color2.x;
          array[b0 + oColor + 1] = color2.y;
          array[b0 + oColor + 2] = color2.z;
          array[b0 + oColor + 3] = color2.w;
          array[b1 + oColor] = color2.x;
          array[b1 + oColor + 1] = color2.y;
          array[b1 + oColor + 2] = color2.z;
          array[b1 + oColor + 3] = color2.w;
          if (i + 1 < trailLength) {
            const t = triangles * 3;
            indices[t] = index;
            indices[t + 1] = index + 1;
            indices[t + 2] = index + 2;
            indices[t + 3] = index + 2;
            indices[t + 4] = index + 1;
            indices[t + 5] = index + 3;
            triangles += 2;
          }
          previous = current;
          current = next;
          if (!curIter.done) {
            curIter = iter.next();
            if (curIter.value !== void 0) {
              next = curIter.value;
            }
          }
        }
      }
    }
    this.vertexBuffer.clearUpdateRanges();
    this.vertexBuffer.addUpdateRange(0, index * stride);
    this.vertexBuffer.needsUpdate = true;
    this.indexBuffer.clearUpdateRanges();
    this.indexBuffer.addUpdateRange(0, triangles * 3);
    this.indexBuffer.needsUpdate = true;
    this.geometry.setDrawRange(0, triangles * 3);
  }
  dispose() {
    this.geometry.dispose();
  }
};
function writePoint(array, o0, o1, p, e) {
  let x = p.x, y = p.y, z = p.z;
  if (e !== null) {
    const w2 = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    const tx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w2;
    const ty = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w2;
    const tz = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w2;
    x = tx;
    y = ty;
    z = tz;
  }
  array[o0] = x;
  array[o0 + 1] = y;
  array[o0 + 2] = z;
  array[o1] = x;
  array[o1 + 1] = y;
  array[o1 + 2] = z;
}
var particle_frag = `

#include <common>
#include <color_pars_fragment>
#include <map_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
#include <alphatest_pars_fragment>

#include <tile_pars_fragment>
#include <soft_pars_fragment>

void main() {

    #include <clipping_planes_fragment>
    
    vec3 outgoingLight = vec3( 0.0 );
    vec4 diffuseColor = vColor;
    
    #include <logdepthbuf_fragment>
    
    #include <tile_fragment>
    #include <alphatest_fragment>

    outgoingLight = diffuseColor.rgb;
    
    #ifdef USE_COLOR_AS_ALPHA
    gl_FragColor = vec4( outgoingLight, diffuseColor.r );
    #else
    gl_FragColor = vec4( outgoingLight, diffuseColor.a );
    #endif
    
    #include <soft_fragment>
    #include <tonemapping_fragment>
}
`;
var particle_vert = `
#include <common>
#include <color_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>

#include <tile_pars_vertex>
#include <soft_pars_vertex>

attribute vec3 offset;
attribute float rotation;
attribute vec3 size;

void main() {
	
    vec2 alignedPosition = position.xy * size.xy;
    
    vec2 rotatedPosition;
    rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
    rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
#ifdef HORIZONTAL
    vec4 mvPosition = modelMatrix * vec4( offset, 1.0 );
    mvPosition.x += rotatedPosition.x;
    mvPosition.z -= rotatedPosition.y;
    mvPosition = viewMatrix * mvPosition;
#elif defined(VERTICAL)
    vec4 mvPosition = modelMatrix * vec4( offset, 1.0 );
    mvPosition.y += rotatedPosition.y;
    mvPosition = viewMatrix * mvPosition;
    mvPosition.x += rotatedPosition.x;
#else
    vec4 mvPosition = modelViewMatrix * vec4( offset, 1.0 );
    mvPosition.xy += rotatedPosition;
#endif

	vColor = color;

	gl_Position = projectionMatrix * mvPosition;

	#include <logdepthbuf_vertex>

	#include <clipping_planes_vertex>

	#include <tile_vertex>
	#include <soft_vertex>
}
`;
var local_particle_vert = `
#include <common>
#include <color_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#include <tile_pars_vertex>
#include <soft_pars_vertex>

attribute vec3 offset;
attribute vec4 rotation;
attribute vec3 size;
// attribute vec4 color;

void main() {

    float x2 = rotation.x + rotation.x, y2 = rotation.y + rotation.y, z2 = rotation.z + rotation.z;
    float xx = rotation.x * x2, xy = rotation.x * y2, xz = rotation.x * z2;
    float yy = rotation.y * y2, yz = rotation.y * z2, zz = rotation.z * z2;
    float wx = rotation.w * x2, wy = rotation.w * y2, wz = rotation.w * z2;
    float sx = size.x, sy = size.y, sz = size.z;
    
    mat4 matrix = mat4(( 1.0 - ( yy + zz ) ) * sx, ( xy + wz ) * sx, ( xz - wy ) * sx, 0.0,  // 1. column
                      ( xy - wz ) * sy, ( 1.0 - ( xx + zz ) ) * sy, ( yz + wx ) * sy, 0.0,  // 2. column
                      ( xz + wy ) * sz, ( yz - wx ) * sz, ( 1.0 - ( xx + yy ) ) * sz, 0.0,  // 3. column
                      offset.x, offset.y, offset.z, 1.0);
    
    vec4 mvPosition = modelViewMatrix * (matrix * vec4( position, 1.0 ));

	vColor = color;

	gl_Position = projectionMatrix * mvPosition;

	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
    #include <tile_vertex>
    #include <soft_vertex>
}
`;
var local_particle_physics_vert = `
#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>

attribute vec3 offset;
attribute vec4 rotation;
attribute vec3 size;
#include <tile_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>

void main() {

    #include <tile_vertex>
    float x2 = rotation.x + rotation.x, y2 = rotation.y + rotation.y, z2 = rotation.z + rotation.z;
    float xx = rotation.x * x2, xy = rotation.x * y2, xz = rotation.x * z2;
    float yy = rotation.y * y2, yz = rotation.y * z2, zz = rotation.z * z2;
    float wx = rotation.w * x2, wy = rotation.w * y2, wz = rotation.w * z2;
    float sx = size.x, sy = size.y, sz = size.z;

    mat4 particleMatrix = mat4(( 1.0 - ( yy + zz ) ) * sx, ( xy + wz ) * sx, ( xz - wy ) * sx, 0.0,  // 1. column
                      ( xy - wz ) * sy, ( 1.0 - ( xx + zz ) ) * sy, ( yz + wx ) * sy, 0.0,  // 2. column
                      ( xz + wy ) * sz, ( yz - wx ) * sz, ( 1.0 - ( xx + yy ) ) * sz, 0.0,  // 3. column
                      offset.x, offset.y, offset.z, 1.0);

#include <color_vertex>
#include <morphinstance_vertex>
#include <morphcolor_vertex>
#include <batching_vertex>

#include <beginnormal_vertex>
#include <morphnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>

	// replace defaultnormal_vertex
	vec3 transformedNormal = objectNormal;
    mat3 m = mat3( particleMatrix );
    transformedNormal /= vec3( dot( m[ 0 ], m[ 0 ] ), dot( m[ 1 ], m[ 1 ] ), dot( m[ 2 ], m[ 2 ] ) );
    transformedNormal = m * transformedNormal;
    transformedNormal = normalMatrix * transformedNormal;
    #ifdef FLIP_SIDED
        transformedNormal = - transformedNormal;
    #endif
    #ifdef USE_TANGENT
        vec3 transformedTangent = ( modelViewMatrix * vec4( objectTangent, 0.0 ) ).xyz;
        #ifdef FLIP_SIDED
        transformedTangent = - transformedTangent;
        #endif
    #endif

	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>

	// replace include <project_vertex>
  vec4 mvPosition = vec4( transformed, 1.0 );
  mvPosition = modelViewMatrix * (particleMatrix * mvPosition);
	gl_Position = projectionMatrix * mvPosition;

	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	
	vViewPosition = - mvPosition.xyz;
	
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
    vWorldPosition = worldPosition.xyz;
#endif
}
`;
var stretched_bb_particle_vert = `
#include <common>
#include <color_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>

#include <tile_pars_vertex>
#include <soft_pars_vertex>

attribute vec3 offset;
attribute float rotation;
attribute vec3 size;
attribute vec4 velocity;

uniform float speedFactor;

void main() {
    float lengthFactor = velocity.w;
    float avgSize = (size.x + size.y) * 0.5;
#ifdef USE_SKEW
    vec4 mvPosition = modelViewMatrix * vec4( offset, 1.0 );
    vec3 viewVelocity = normalMatrix * velocity.xyz;

    vec3 scaledPos = vec3(position.xy * size.xy, position.z);
    float vlength = length(viewVelocity);
    vec3 projVelocity =  dot(scaledPos, viewVelocity) * viewVelocity / vlength;
    mvPosition.xyz += scaledPos + projVelocity * (speedFactor / avgSize + lengthFactor / vlength);
#else
    vec4 mvPosition = modelViewMatrix * vec4( offset, 1.0 );
    vec3 viewVelocity = normalMatrix * velocity.xyz;
    float vlength = length(viewVelocity); 
    mvPosition.xyz += position.y * normalize(cross(mvPosition.xyz, viewVelocity)) * avgSize; // switch the cross to  match unity implementation
    mvPosition.xyz -= (position.x + 0.5) * viewVelocity * (1.0 + lengthFactor / vlength) * avgSize; // minus position.x to match unity implementation
#endif
	vColor = color;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <tile_vertex>
	#include <soft_vertex>
}
`;
function getMaterialUVChannelName(value) {
  if (value === 0)
    return "uv";
  return `uv${value}`;
}
var ParticleMeshStandardMaterial = class extends MeshStandardMaterial {
  constructor(parameters) {
    super(parameters);
  }
  onBeforeCompile(parameters, renderer) {
    super.onBeforeCompile(parameters, renderer);
    parameters.vertexShader = local_particle_physics_vert;
  }
};
var ParticleMeshPhysicsMaterial = class extends MeshPhysicalMaterial {
  constructor(parameters) {
    super(parameters);
  }
  onBeforeCompile(parameters, renderer) {
    super.onBeforeCompile(parameters, renderer);
    parameters.vertexShader = local_particle_physics_vert;
  }
};
var SpriteBatch = class extends BaseSpriteBatch {
  constructor(settings) {
    super(settings);
    this.setupBuffers();
    this.rebuildMaterial();
  }
  rebuildMaterial() {
    this.layers.mask = this.settings.layers.mask;
    const uniforms = {};
    const defines = {};
    if (this.settings.material.type !== "MeshStandardMaterial" && this.settings.material.type !== "MeshPhysicalMaterial") {
      uniforms["map"] = new Uniform(this.settings.material.map);
    }
    if (this.settings.material.alphaTest) {
      defines["USE_ALPHATEST"] = "";
      uniforms["alphaTest"] = new Uniform(this.settings.material.alphaTest);
    }
    defines["USE_UV"] = "";
    const uTileCount = this.settings.uTileCount;
    const vTileCount = this.settings.vTileCount;
    if (uTileCount > 1 || vTileCount > 1) {
      defines["UV_TILE"] = "";
      uniforms["tileCount"] = new Uniform(new Vector22(uTileCount, vTileCount));
    }
    if (this.settings.material.defines && this.settings.material.defines["USE_COLOR_AS_ALPHA"] !== void 0) {
      defines["USE_COLOR_AS_ALPHA"] = "";
    }
    if (this.settings.material.normalMap) {
      defines["USE_NORMALMAP"] = "";
      defines["NORMALMAP_UV"] = getMaterialUVChannelName(this.settings.material.normalMap.channel);
      uniforms["normalMapTransform"] = new Uniform(new Matrix3().copy(this.settings.material.normalMap.matrix));
    }
    if (this.settings.material.map) {
      defines["USE_MAP"] = "";
      if (this.settings.blendTiles)
        defines["TILE_BLEND"] = "";
      defines["MAP_UV"] = getMaterialUVChannelName(this.settings.material.map.channel);
      uniforms["mapTransform"] = new Uniform(new Matrix3().copy(this.settings.material.map.matrix));
    }
    defines["USE_COLOR_ALPHA"] = "";
    let onBeforeRender;
    if (this.settings.softParticles) {
      defines["SOFT_PARTICLES"] = "";
      const nearFade = this.settings.softNearFade;
      const invFadeDistance = 1 / (this.settings.softFarFade - this.settings.softNearFade);
      uniforms["softParams"] = new Uniform(new Vector22(nearFade, invFadeDistance));
      uniforms["depthTexture"] = new Uniform(null);
      const projParams = uniforms["projParams"] = new Uniform(new Vector42());
      onBeforeRender = (_renderer, _scene, camera) => {
        projParams.value.set(camera.near, camera.far, 0, 0);
      };
    }
    let needLights = false;
    if (this.settings.renderMode === RenderMode.BillBoard || this.settings.renderMode === RenderMode.VerticalBillBoard || this.settings.renderMode === RenderMode.HorizontalBillBoard || this.settings.renderMode === RenderMode.Mesh) {
      let vertexShader;
      let fragmentShader;
      if (this.settings.renderMode === RenderMode.Mesh) {
        if (this.settings.material.type === "MeshStandardMaterial" || this.settings.material.type === "MeshPhysicalMaterial") {
          defines["USE_COLOR"] = "";
          vertexShader = local_particle_physics_vert;
          fragmentShader = particle_frag;
          needLights = true;
        } else {
          vertexShader = local_particle_vert;
          fragmentShader = particle_frag;
        }
      } else {
        vertexShader = particle_vert;
        fragmentShader = particle_frag;
      }
      if (this.settings.renderMode === RenderMode.VerticalBillBoard) {
        defines["VERTICAL"] = "";
      } else if (this.settings.renderMode === RenderMode.HorizontalBillBoard) {
        defines["HORIZONTAL"] = "";
      }
      let specialMats = false;
      if (this.settings.renderMode === RenderMode.Mesh) {
        if (this.settings.material.type === "MeshStandardMaterial") {
          this.material = new ParticleMeshStandardMaterial({});
          this.material.copy(this.settings.material);
          this.material.uniforms = uniforms;
          this.material.defines = defines;
          specialMats = true;
        } else if (this.settings.material.type === "MeshPhysicalMaterial") {
          this.material = new ParticleMeshPhysicsMaterial({});
          this.material.copy(this.settings.material);
          this.material.uniforms = uniforms;
          this.material.defines = defines;
          specialMats = true;
        }
      }
      if (!specialMats) {
        this.material = new ShaderMaterial({
          uniforms,
          defines,
          vertexShader,
          fragmentShader,
          transparent: this.settings.material.transparent,
          depthWrite: !this.settings.material.transparent,
          blending: this.settings.material.blending,
          blendDst: this.settings.material.blendDst,
          blendSrc: this.settings.material.blendSrc,
          blendEquation: this.settings.material.blendEquation,
          premultipliedAlpha: this.settings.material.premultipliedAlpha,
          side: this.settings.material.side,
          alphaTest: this.settings.material.alphaTest,
          depthTest: this.settings.material.depthTest,
          lights: needLights
        });
      }
    } else if (this.settings.renderMode === RenderMode.StretchedBillBoard) {
      uniforms["speedFactor"] = new Uniform(1);
      this.material = new ShaderMaterial({
        uniforms,
        defines,
        vertexShader: stretched_bb_particle_vert,
        fragmentShader: particle_frag,
        transparent: this.settings.material.transparent,
        depthWrite: !this.settings.material.transparent,
        blending: this.settings.material.blending,
        blendDst: this.settings.material.blendDst,
        blendSrc: this.settings.material.blendSrc,
        blendEquation: this.settings.material.blendEquation,
        premultipliedAlpha: this.settings.material.premultipliedAlpha,
        side: this.settings.material.side,
        alphaTest: this.settings.material.alphaTest,
        depthTest: this.settings.material.depthTest
      });
    } else {
      throw new Error("render mode unavailable");
    }
    if (this.material && onBeforeRender) {
      this.material.onBeforeRender = onBeforeRender;
    }
  }
};
var trail_frag = `

#include <common>
#include <tile_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>

uniform sampler2D alphaMap;
uniform float useAlphaMap;
uniform float visibility;
uniform float alphaTest;

varying vec4 vColor;
    
void main() {
    #include <clipping_planes_fragment>
    #include <logdepthbuf_fragment>

    vec4 diffuseColor = vColor;
    
    #ifdef USE_MAP
    #include <tile_fragment>
    #ifndef USE_COLOR_AS_ALPHA
    #endif
    #endif
    if( useAlphaMap == 1. ) diffuseColor.a *= texture2D( alphaMap, vUv).a;
    if( diffuseColor.a < alphaTest ) discard;
    gl_FragColor = diffuseColor;

    #include <fog_fragment>
    #include <tonemapping_fragment>
}`;
var trail_vert = `
#include <common>
#include <tile_pars_vertex>
#include <color_pars_vertex>
#include <clipping_planes_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <fog_pars_vertex>

attribute vec3 previous;
attribute vec3 next;
attribute float side;
attribute float width;

uniform vec2 resolution;
uniform float lineWidth;
uniform float sizeAttenuation;
    
vec2 fix(vec4 i, float aspect) {
    vec2 res = i.xy / i.w;
    res.x *= aspect;
    return res;
}
    
void main() {

    #include <tile_vertex>
    
    float aspect = resolution.x / resolution.y;

    vColor = color;

    mat4 m = projectionMatrix * modelViewMatrix;
    vec4 finalPosition = m * vec4( position, 1.0 );
    vec4 prevPos = m * vec4( previous, 1.0 );
    vec4 nextPos = m * vec4( next, 1.0 );

    vec2 currentP = fix( finalPosition, aspect );
    vec2 prevP = fix( prevPos, aspect );
    vec2 nextP = fix( nextPos, aspect );

    float w = lineWidth * width;

    vec2 dir;
    if( nextP == currentP ) dir = normalize( currentP - prevP );
    else if( prevP == currentP ) dir = normalize( nextP - currentP );
    else {
        vec2 dir1 = normalize( currentP - prevP );
        vec2 dir2 = normalize( nextP - currentP );
        dir = normalize( dir1 + dir2 );

        vec2 perp = vec2( -dir1.y, dir1.x );
        vec2 miter = vec2( -dir.y, dir.x );
        //w = clamp( w / dot( miter, perp ), 0., 4., * lineWidth * width );

    }

    //vec2 normal = ( cross( vec3( dir, 0. ) vec3( 0., 0., 1. ) ) ).xy;
    vec4 normal = vec4( -dir.y, dir.x, 0., 1. );
    normal.xy *= .5 * w;
    normal *= projectionMatrix;
    if( sizeAttenuation == 0. ) {
        normal.xy *= finalPosition.w;
        normal.xy /= ( vec4( resolution, 0., 1. ) * projectionMatrix ).xy;
    }

    finalPosition.xy += normal.xy * side;

    gl_Position = finalPosition;

    vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );

	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`;
var TrailBatch = class extends BaseTrailBatch {
  constructor(settings) {
    super(settings);
    this.setupBuffers();
    this.rebuildMaterial();
  }
  rebuildMaterial() {
    this.layers.mask = this.settings.layers.mask;
    const uniforms = {
      lineWidth: { value: 1 },
      map: { value: null },
      useMap: { value: 0 },
      alphaMap: { value: null },
      useAlphaMap: { value: 0 },
      resolution: { value: new Vector22(1, 1) },
      sizeAttenuation: { value: 1 },
      visibility: { value: 1 },
      alphaTest: { value: 0 }
    };
    const defines = {};
    defines["USE_UV"] = "";
    defines["USE_COLOR_ALPHA"] = "";
    if (this.settings.material.map) {
      defines["USE_MAP"] = "";
      defines["MAP_UV"] = getMaterialUVChannelName(this.settings.material.map.channel);
      uniforms["map"] = new Uniform(this.settings.material.map);
      uniforms["mapTransform"] = new Uniform(new Matrix3().copy(this.settings.material.map.matrix));
    }
    if (this.settings.material.defines && this.settings.material.defines["USE_COLOR_AS_ALPHA"] !== void 0) {
      defines["USE_COLOR_AS_ALPHA"] = "";
    }
    if (this.settings.renderMode === RenderMode.Trail) {
      this.material = new ShaderMaterial({
        uniforms,
        defines,
        vertexShader: trail_vert,
        fragmentShader: trail_frag,
        transparent: this.settings.material.transparent,
        depthWrite: !this.settings.material.transparent,
        side: this.settings.material.side,
        blending: this.settings.material.blending || AdditiveBlending,
        blendDst: this.settings.material.blendDst,
        blendSrc: this.settings.material.blendSrc,
        blendEquation: this.settings.material.blendEquation,
        premultipliedAlpha: this.settings.material.premultipliedAlpha
      });
    } else {
      throw new Error("render mode unavailable");
    }
  }
};
var BaseBatchedRenderer = class _BaseBatchedRenderer extends Object3D {
  constructor() {
    super();
    this.batches = [];
    this.systemToBatchIndex = /* @__PURE__ */ new Map();
    this.type = "BatchedRenderer";
    this.depthTexture = null;
  }
  static equals(a, b) {
    return a.material.side === b.material.side && a.material.blending === b.material.blending && a.material.blendSrc === b.material.blendSrc && a.material.blendDst === b.material.blendDst && a.material.blendEquation === b.material.blendEquation && a.material.premultipliedAlpha === b.material.premultipliedAlpha && a.material.transparent === b.material.transparent && a.material.depthTest === b.material.depthTest && a.material.type === b.material.type && a.material.alphaTest === b.material.alphaTest && a.material.map === b.material.map && a.renderMode === b.renderMode && a.blendTiles === b.blendTiles && a.softParticles === b.softParticles && a.softFarFade === b.softFarFade && a.softNearFade === b.softNearFade && a.uTileCount === b.uTileCount && a.vTileCount === b.vTileCount && a.instancingGeometry === b.instancingGeometry && a.renderOrder === b.renderOrder && a.layers.mask === b.layers.mask;
  }
  addSystem(system) {
    system._renderer = this;
    const settings = system.getRendererSettings();
    for (let i = 0; i < this.batches.length; i++) {
      if (_BaseBatchedRenderer.equals(this.batches[i].settings, settings)) {
        this.batches[i].addSystem(system);
        this.systemToBatchIndex.set(system, i);
        return;
      }
    }
    const batch = this.createBatch(settings);
    if (this.depthTexture) {
      batch.applyDepthTexture(this.depthTexture);
    }
    batch.addSystem(system);
    this.batches.push(batch);
    this.systemToBatchIndex.set(system, this.batches.length - 1);
    this.add(batch);
  }
  deleteSystem(system) {
    const batchIndex = this.systemToBatchIndex.get(system);
    if (batchIndex != void 0) {
      this.batches[batchIndex].removeSystem(system);
      this.systemToBatchIndex.delete(system);
    }
  }
  setDepthTexture(depthTexture) {
    this.depthTexture = depthTexture;
    for (const batch of this.batches) {
      batch.applyDepthTexture(depthTexture);
    }
  }
  updateSystem(system) {
    this.deleteSystem(system);
    this.addSystem(system);
  }
  update(delta) {
    this.systemToBatchIndex.forEach((value, ps) => {
      ps.update(delta);
    });
    for (let i = 0; i < this.batches.length; i++) {
      this.batches[i].update();
    }
  }
};
var BatchedRenderer = class extends BaseBatchedRenderer {
  constructor() {
    super();
  }
  createBatch(settings) {
    switch (settings.renderMode) {
      case RenderMode.Trail:
        return new TrailBatch(settings);
      case RenderMode.Mesh:
      case RenderMode.BillBoard:
      case RenderMode.VerticalBillBoard:
      case RenderMode.HorizontalBillBoard:
      case RenderMode.StretchedBillBoard:
        return new SpriteBatch(settings);
    }
    throw new Error("render mode unavailable");
  }
};
registerShaderChunks();
loadPlugin(MeshSurfaceEmitterPlugin);
console.log("%c Particle system powered by three.quarks. https://quarks.art/", "font-size: 14px; font-weight: bold;");

// src/gl/wake.js
async function opacityAtlas(signal) {
  const response = await fetch(fluidUrl, { signal });
  if (!response.ok) throw Error("fluid pack unavailable");
  const layers = fluidSlices(new Uint8Array(await response.arrayBuffer()));
  if (!layers) throw Error("invalid fluid pack");
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 1024;
  const ctx = canvas.getContext("2d");
  for (let layer = 0; layer < 2; layer++) {
    const image = await createImageBitmap(
      new Blob([layers[5 + 2 * layer]], { type: "image/webp" }),
      { resizeWidth: 512, resizeHeight: 512, resizeQuality: "high" }
    );
    ctx.drawImage(image, 0, 512 * layer);
    image.close();
  }
  const atlas = new CanvasTexture(canvas);
  atlas.flipY = false;
  return atlas;
}
function flightWake(scene, map) {
  const abort = new AbortController(), pool = new WindWake(map);
  const geometry = new InstancedBufferGeometry();
  geometry.setIndex([0, 1, 2, 2, 1, 3]);
  geometry.setAttribute("position", new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  const batch = new InstancedInterleavedBuffer(pool.data.subarray(4), STRIDE);
  batch.setUsage(DynamicDrawUsage);
  geometry.setAttribute("centre", new InterleavedBufferAttribute(batch, 4, 0));
  geometry.setAttribute("motion", new InterleavedBufferAttribute(batch, 4, 4));
  geometry.setAttribute("tip", new InterleavedBufferAttribute(batch, 4, 8));
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { atlas: { value: null }, powder: { value: new Color(pool.snow ? 12966908 : 14064474) } },
    vertexShader: `
      attribute vec4 centre,motion,tip;
      uniform vec3 powder;
      varying vec4 tint;
      varying vec2 coord,corner;
      varying float trail;
      void main(){
        vec4 eye=modelViewMatrix*vec4(centre.xyz,1.);
        float depth=-eye.z;
        bool mist=motion.w==1.||motion.w==2.;
        float radius=min(centre.w,max(0.,depth)*.17);
        vec2 q=position.xy;
        q.y*=motion.w==0.?.53:.90;
        vec2 axis=vec2(cos(motion.y),sin(motion.y));
        eye.xy+=radius*mat2(axis,vec2(-axis.y,axis.x))*q;
        gl_Position=projectionMatrix*eye;
        coord=position.xy*vec2(motion.y<0.?-.5:.5,-.5)+.5;
        float frame=floor(min(63.,motion.x*64.));
        corner=vec2(mod(frame,8.),floor(frame/8.)+(mist?8.:0.));
        tint=vec4(mist?vec3(.75,.89,1.):powder,motion.z*smoothstep(.85,4.,depth));
        trail=motion.w==1.?1.:0.;
        if(trail>0.){
          if(powder.b>powder.r)tint.rgb=vec3(.24,.55,.88);
          vec4 front=modelViewMatrix*vec4(tip.xyz,1.);
          vec4 tail=modelViewMatrix*vec4(centre.xyz,1.);
          tail=mix(tail,front,clamp((1.+tail.z)/max(.001,tail.z-front.z),0.,1.));
          front=mix(front,tail,clamp((1.+front.z)/max(.001,front.z-tail.z),0.,1.));
          vec2 axis=front.xy/max(.1,-front.z)-tail.xy/max(.1,-tail.z);
          vec2 normal=vec2(-axis.y,axis.x)*inversesqrt(max(.00001,dot(axis,axis)));
          eye=mix(tail,front,.5+.5*position.y);
          float age=mix(motion.x,tip.w,.5+.5*position.y);
          eye.xy+=normal*position.x*min(centre.w*(.38+.62*smoothstep(0.,.24,age)),max(0.,-eye.z)*.067);
          gl_Position=projectionMatrix*eye;
          coord=vec2(.5+.5*position.x,.32+age*.55);
          tint.a=motion.z*smoothstep(1.,3.8,-eye.z)*smoothstep(0.,.06,age)*(1.-smoothstep(.48,1.,age));
        }
      }
    `,
    fragmentShader: `
      uniform sampler2D atlas;
      varying vec4 tint;
      varying vec2 coord,corner;
      varying float trail;
      void main(){
        vec2 st=(corner+clamp(coord,.032,.968))/vec2(8.,16.);
        float lod=clamp(log2(max(1.,64.*max(fwidth(coord.x),fwidth(coord.y)))),0.,2.);
        float a=textureLod(atlas,st,lod).r;
        vec2 edge=abs(coord-.5);
        gl_FragColor=vec4(tint.rgb,tint.a*a*(1.-smoothstep(.005,.165,dot(edge,edge)))*.69);
        if(trail>0.){
          float falloff=max(0.,1.-4.*edge.x*edge.x);
          gl_FragColor.a=tint.a*falloff*falloff*(.62+.38*a);
          gl_FragColor.rgb+=vec3(.35*(1.-smoothstep(0.,.125,edge.x)));
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const cloud = new Mesh(geometry, material);
  cloud.visible = false;
  geometry.boundingSphere = new Sphere();
  scene.add(cloud);
  opacityAtlas(abort.signal).then((texture) => {
    if (abort.signal.aborted) texture.dispose();
    else material.uniforms.atlas.value = texture;
  }).catch((err) => {
    if (!abort.signal.aborted) console.warn("Wake unavailable", err.message);
  });
  return {
    update(dt, p, wind, wet, scale) {
      if (!material.uniforms.atlas.value) return;
      geometry.instanceCount = pool.update(dt, p, wind, wet, scale, null, null, null);
      cloud.visible = geometry.instanceCount > 0;
      if (cloud.visible) {
        const sphere = geometry.boundingSphere;
        sphere.center.set(p.x, p.y, p.z);
        let far = 0;
        for (let j2 = 4; j2 < 4 + STRIDE * pool.count; j2 += STRIDE) {
          const u = pool.data;
          far = Math.max(far, Math.hypot(p.x - u[j2], p.y - u[j2 + 1], p.z - u[j2 + 2]) + u[j2 + 3] * 1.42);
        }
        sphere.radius = far;
        batch.needsUpdate = true;
      }
    },
    dispose() {
      abort.abort();
      scene.remove(cloud);
      material.uniforms.atlas.value?.dispose();
      geometry.dispose();
      material.dispose();
    }
  };
}

// src/gl/weather.js
var DriftGrid = class extends GridEmitter {
  constructor(options, wind, weight) {
    super(options);
    this.dx = wind[0] * weight;
    this.dz = wind[1] * weight;
  }
  initialize(particle) {
    super.initialize(particle);
    particle.velocity.x += this.dx;
    particle.velocity.y += this.dz;
  }
};
function weather(scene, land) {
  if (!weatherOn) return null;
  const cold = land.meta.id === "snow", fit = windProfile(land.meta.id);
  const wake = tempest ? flightWake(scene, land) : null;
  const batch = new BatchedRenderer({ target: "mobile" }), budget = new WeatherBudget();
  const image = document.createElement("canvas");
  image.width = image.height = 32;
  const ctx = image.getContext("2d"), grad = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "white");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 32, 32);
  const map = new CanvasTexture(image);
  const material = new MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  scene.add(batch);
  const systems = [];
  function emit(width, life, speed, size, color2, mode, settings, drift) {
    const rate = new ConstantValue(0);
    const options = { width, height: width, row: 100, column: 100 };
    const system = new ParticleSystem({
      shape: drift ? new DriftGrid(options, land.meta.wind, drift) : new GridEmitter(options),
      startLife: new ConstantValue(life),
      startSpeed: new ConstantValue(speed),
      startColor: new ConstantColor(new Vector4(...color2)),
      startSize: new IntervalValue(size * 0.7, size * 1.25),
      emissionOverTime: rate,
      worldSpace: true,
      looping: true,
      duration: 4,
      material,
      renderMode: mode,
      rendererEmitterSettings: settings
    });
    scene.add(system.emitter);
    batch.addSystem(system);
    system.emitter.rotation.x = Math.PI * 0.5;
    systems.push(system);
    return { rate, source: system.emitter };
  }
  const dust = rainDemo ? null : emit(13, 3, 0.18, 0.058, [1, 0.85, 0.44, 0.58], RenderMode.BillBoard, void 0, fit?.pollen);
  const rain = rainDemo ? emit(
    15,
    cold ? 4 : 0.85,
    cold ? 1.8 : 13,
    cold ? 0.07 : 0.043,
    [0.8, 0.91, 1, 0.68],
    cold ? RenderMode.BillBoard : RenderMode.StretchedBillBoard,
    { speedFactor: 0.016, lengthFactor: 1 },
    cold ? fit?.snow : fit?.rain
  ) : null;
  const trail = flightTrails && emit(
    1.9,
    0.23,
    0,
    0.036,
    [0.74, 0.92, 1, 0.36],
    RenderMode.Trail,
    { startLength: new ConstantValue(6), followLocalOrigin: true }
  );
  let last = 0;
  return {
    update(dt, p, ms) {
      budget.update(ms * 1e-3, last);
      const start = performance.now();
      if (dust) {
        dust.source.position.set(p.x, p.y + 1.4, p.z);
        dust.rate.value = p.onGround ? 16 * budget.scale : 0;
      }
      if (rain) {
        rain.source.position.set(p.x, p.y + 5, p.z);
        rain.rate.value = (cold ? 42 : 185) * budget.scale;
      }
      if (trail) {
        trail.source.position.set(p.x, p.y + 1, p.z);
        trail.rate.value = p.flying && p.airSpeed > 7 ? 15 * budget.scale : 0;
      }
      batch.update(dt);
      wake?.update(dt, p, land.meta.wind, rainDemo ? 1 : 0, budget.scale);
      last = (performance.now() - start) * 1e-3;
    },
    dispose() {
      wake?.dispose();
      for (const system of systems) system.dispose();
      map.dispose();
      material.dispose();
    }
  };
}

// ../biomesss/node_modules/postprocessing/build/index.js
var fullscreenGeometry = /* @__PURE__ */ (() => {
  const vertices = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
  const uvs = new Float32Array([0, 0, 2, 0, 0, 2]);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  return geometry;
})();
var Pass = class _Pass {
  /**
   * A shared fullscreen triangle.
   *
   * The screen size is 2x2 units (NDC). A triangle needs to be 4x4 units to fill the screen.
   * @see https://michaldrobot.com/2014/04/01/gcn-execution-patterns-in-full-screen-passes/
   * @type {BufferGeometry}
   * @internal
   */
  static get fullscreenGeometry() {
    return fullscreenGeometry;
  }
  /**
   * Constructs a new pass.
   *
   * @param {String} [name] - The name of this pass. Does not have to be unique.
   * @param {Scene} [scene] - The scene to render. The default scene contains a single mesh that fills the screen.
   * @param {Camera} [camera] - A camera. Fullscreen effect passes don't require a camera.
   */
  constructor(name = "Pass", scene = new Scene(), camera = new OrthographicCamera()) {
    this.name = name;
    this.renderer = null;
    this.scene = scene;
    this.camera = camera;
    this.screen = null;
    this.rtt = true;
    this.needsSwap = true;
    this.needsDepthBlit = false;
    this.needsDepthTexture = false;
    this.enabled = true;
  }
  /**
   * Sets the render to screen flag.
   *
   * If this flag is changed, the fullscreen material will be updated as well.
   *
   * @type {Boolean}
   */
  get renderToScreen() {
    return !this.rtt;
  }
  set renderToScreen(value) {
    if (this.rtt === value) {
      const material = this.fullscreenMaterial;
      if (material !== null) {
        material.needsUpdate = true;
      }
      this.rtt = !value;
    }
  }
  /**
   * Sets the main scene.
   *
   * @type {Scene}
   */
  set mainScene(value) {
  }
  /**
   * Sets the main camera.
   *
   * @type {Camera}
   */
  set mainCamera(value) {
  }
  /**
   * Sets the renderer
   *
   * @deprecated
   * @param {WebGLRenderer} renderer - The renderer.
   */
  setRenderer(renderer) {
    this.renderer = renderer;
  }
  /**
   * Indicates whether this pass is enabled.
   *
   * @deprecated Use enabled instead.
   * @return {Boolean} Whether this pass is enabled.
   */
  isEnabled() {
    return this.enabled;
  }
  /**
   * Enables or disables this pass.
   *
   * @deprecated Use enabled instead.
   * @param {Boolean} value - Whether the pass should be enabled.
   */
  setEnabled(value) {
    this.enabled = value;
  }
  /**
   * The fullscreen material.
   *
   * @type {Material}
   */
  get fullscreenMaterial() {
    return this.screen !== null ? this.screen.material : null;
  }
  set fullscreenMaterial(value) {
    let screen = this.screen;
    if (screen !== null) {
      screen.material = value;
    } else {
      screen = new Mesh(_Pass.fullscreenGeometry, value);
      screen.frustumCulled = false;
      if (this.scene === null) {
        this.scene = new Scene();
      }
      this.scene.add(screen);
      this.screen = screen;
    }
  }
  /**
   * Returns the current fullscreen material.
   *
   * @deprecated Use fullscreenMaterial instead.
   * @return {Material} The current fullscreen material, or null if there is none.
   */
  getFullscreenMaterial() {
    return this.fullscreenMaterial;
  }
  /**
   * Sets the fullscreen material.
   *
   * @deprecated Use fullscreenMaterial instead.
   * @protected
   * @param {Material} value - A fullscreen material.
   */
  setFullscreenMaterial(value) {
    this.fullscreenMaterial = value;
  }
  /**
   * Returns the current depth texture.
   *
   * @return {Texture} The current depth texture, or null if there is none.
   */
  getDepthTexture() {
    return null;
  }
  /**
   * Sets the depth texture.
   *
   * This method will be called automatically by the {@link EffectComposer}.
   * You may override this method if your pass relies on the depth information of a preceding {@link RenderPass}.
   *
   * @param {Texture} depthTexture - A depth texture.
   * @param {DepthPackingStrategy} [depthPacking=BasicDepthPacking] - The depth packing.
   */
  setDepthTexture(depthTexture, depthPacking = BasicDepthPacking) {
  }
  /**
   * Renders this pass.
   *
   * This is an abstract method that must be overridden.
   *
   * @abstract
   * @throws {Error} An error is thrown if the method is not overridden.
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    throw new Error("Render method not implemented!");
  }
  /**
   * Sets the size.
   *
   * You may override this method if you want to be informed about the size of the backbuffer/canvas.
   * This method is called before {@link initialize} and every time the size of the {@link EffectComposer} changes.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
  }
  /**
   * Performs initialization tasks.
   *
   * This method is called when this pass is added to an {@link EffectComposer}.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel or not.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
  }
  /**
   * Performs a shallow search for disposable properties and deletes them.
   *
   * The {@link EffectComposer} calls this method when it is being destroyed. You can use it independently to free
   * memory when you're certain that you don't need this pass anymore.
   */
  dispose() {
    for (const key of Object.keys(this)) {
      const property = this[key];
      const isDisposable = property instanceof WebGLRenderTarget || property instanceof Material || property instanceof Texture || property instanceof _Pass;
      if (isDisposable) {
        this[key].dispose();
      }
    }
    if (this.fullscreenMaterial !== null) {
      this.fullscreenMaterial.dispose();
    }
  }
};
var ClearMaskPass = class extends Pass {
  /**
   * Constructs a new clear mask pass.
   */
  constructor() {
    super("ClearMaskPass", null, null);
    this.needsSwap = false;
  }
  /**
   * Disables the global stencil test.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    const stencil = renderer.state.buffers.stencil;
    stencil.setLocked(false);
    stencil.setTest(false);
  }
};
var copy_default = `#ifdef COLOR_WRITE
#include <common>
#include <dithering_pars_fragment>
#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#endif
#ifdef DEPTH_WRITE
#include <packing>
#ifdef GL_FRAGMENT_PRECISION_HIGH
uniform highp sampler2D depthBuffer;
#else
uniform mediump sampler2D depthBuffer;
#endif
float readDepth(const in vec2 uv){
#if DEPTH_PACKING == 3201
return unpackRGBAToDepth(texture2D(depthBuffer,uv));
#else
return texture2D(depthBuffer,uv).r;
#endif
}
#endif
#ifdef USE_WEIGHTS
uniform vec4 channelWeights;
#endif
uniform float opacity;varying vec2 vUv;void main(){
#ifdef COLOR_WRITE
vec4 texel=texture2D(inputBuffer,vUv);
#ifdef USE_WEIGHTS
texel*=channelWeights;
#endif
gl_FragColor=opacity*texel;
#ifdef COLOR_SPACE_CONVERSION
#include <colorspace_fragment>
#endif
#include <dithering_fragment>
#else
gl_FragColor=vec4(0.0);
#endif
#ifdef DEPTH_WRITE
gl_FragDepth=readDepth(vUv);
#endif
}`;
var common_default = `varying vec2 vUv;void main(){vUv=position.xy*0.5+0.5;gl_Position=vec4(position.xy,1.0,1.0);}`;
var CopyMaterial = class extends ShaderMaterial {
  /**
   * Constructs a new copy material.
   */
  constructor() {
    super({
      name: "CopyMaterial",
      defines: {
        COLOR_SPACE_CONVERSION: "1",
        DEPTH_PACKING: "0",
        COLOR_WRITE: "1"
      },
      uniforms: {
        inputBuffer: new Uniform(null),
        depthBuffer: new Uniform(null),
        channelWeights: new Uniform(null),
        opacity: new Uniform(1)
      },
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fragmentShader: copy_default,
      vertexShader: common_default
    });
    this.depthFunc = AlwaysDepth;
  }
  /**
   * The input buffer.
   *
   * @type {Texture}
   */
  get inputBuffer() {
    return this.uniforms.inputBuffer.value;
  }
  set inputBuffer(value) {
    const colorWrite = value !== null;
    if (this.colorWrite !== colorWrite) {
      if (colorWrite) {
        this.defines.COLOR_WRITE = true;
      } else {
        delete this.defines.COLOR_WRITE;
      }
      this.colorWrite = colorWrite;
      this.needsUpdate = true;
    }
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * A depth buffer.
   *
   * @type {Texture}
   */
  get depthBuffer() {
    return this.uniforms.depthBuffer.value;
  }
  set depthBuffer(value) {
    const depthWrite = value !== null;
    if (this.depthWrite !== depthWrite) {
      if (depthWrite) {
        this.defines.DEPTH_WRITE = true;
      } else {
        delete this.defines.DEPTH_WRITE;
      }
      this.depthTest = depthWrite;
      this.depthWrite = depthWrite;
      this.needsUpdate = true;
    }
    this.uniforms.depthBuffer.value = value;
  }
  /**
   * The depth packing strategy of the depth buffer.
   *
   * @type {DepthPackingStrategies}
   */
  set depthPacking(value) {
    this.defines.DEPTH_PACKING = value.toFixed(0);
    this.needsUpdate = true;
  }
  /**
   * Indicates whether output color space conversion is enabled.
   *
   * @type {Boolean}
   */
  get colorSpaceConversion() {
    return this.defines.COLOR_SPACE_CONVERSION !== void 0;
  }
  set colorSpaceConversion(value) {
    if (this.colorSpaceConversion !== value) {
      if (value) {
        this.defines.COLOR_SPACE_CONVERSION = true;
      } else {
        delete this.defines.COLOR_SPACE_CONVERSION;
      }
      this.needsUpdate = true;
    }
  }
  /**
   * Color channel weights that modulate texels from the input buffer.
   *
   * Set to `null` to disable.
   *
   * @type {Vector4 | null}
   */
  get channelWeights() {
    return this.uniforms.channelWeights.value;
  }
  set channelWeights(value) {
    if (value !== null) {
      this.defines.USE_WEIGHTS = "1";
      this.uniforms.channelWeights.value = value;
    } else {
      delete this.defines.USE_WEIGHTS;
    }
    this.needsUpdate = true;
  }
  /**
   * Sets the input buffer.
   *
   * @deprecated Use inputBuffer instead.
   * @param {Number} value - The buffer.
   */
  setInputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * Returns the opacity.
   *
   * @deprecated Use opacity instead.
   * @return {Number} The opacity.
   */
  getOpacity(value) {
    return this.uniforms.opacity.value;
  }
  /**
   * Sets the opacity.
   *
   * @deprecated Use opacity instead.
   * @param {Number} value - The opacity.
   */
  setOpacity(value) {
    this.uniforms.opacity.value = value;
  }
};
var CopyPass = class extends Pass {
  /**
   * Constructs a new save pass.
   *
   * @param {WebGLRenderTarget} [renderTarget] - A render target.
   * @param {Boolean} [autoResize=true] - Whether the render target size should be updated automatically.
   */
  constructor(renderTarget, autoResize = true) {
    super("CopyPass");
    this.fullscreenMaterial = new CopyMaterial();
    this.needsSwap = false;
    this.renderTarget = renderTarget;
    if (renderTarget === void 0) {
      this.renderTarget = new WebGLRenderTarget(1, 1, {
        minFilter: LinearFilter,
        magFilter: LinearFilter,
        stencilBuffer: false,
        depthBuffer: false
      });
      this.renderTarget.texture.name = "CopyPass.Target";
    }
    this.autoResize = autoResize;
  }
  /**
   * Enables or disables auto resizing of the render target.
   *
   * @deprecated Use autoResize instead.
   * @type {Boolean}
   */
  get resize() {
    return this.autoResize;
  }
  set resize(value) {
    this.autoResize = value;
  }
  /**
   * The output texture.
   *
   * @type {Texture}
   */
  get texture() {
    return this.renderTarget.texture;
  }
  /**
   * Returns the output texture.
   *
   * @deprecated Use texture instead.
   * @return {Texture} The texture.
   */
  getTexture() {
    return this.renderTarget.texture;
  }
  /**
   * Enables or disables auto resizing of the render target.
   *
   * @deprecated Use autoResize instead.
   * @param {Boolean} value - Whether the render target size should be updated automatically.
   */
  setAutoResizeEnabled(value) {
    this.autoResize = value;
  }
  /**
   * Saves the input buffer.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    this.fullscreenMaterial.inputBuffer = inputBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : this.renderTarget);
    renderer.render(this.scene, this.camera);
  }
  /**
   * Updates the size of this pass.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    if (this.autoResize) {
      this.renderTarget.setSize(width, height);
    }
  }
  /**
   * Performs initialization tasks.
   *
   * @param {WebGLRenderer} renderer - A renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
    if (frameBufferType !== void 0) {
      this.renderTarget.texture.type = frameBufferType;
      if (frameBufferType !== UnsignedByteType) {
        this.fullscreenMaterial.defines.FRAMEBUFFER_PRECISION_HIGH = "1";
      } else if (renderer !== null && renderer.outputColorSpace === SRGBColorSpace) {
        this.renderTarget.texture.colorSpace = SRGBColorSpace;
      }
    }
  }
};
var color = /* @__PURE__ */ new Color();
var ClearPass = class extends Pass {
  /**
   * Constructs a new clear pass.
   *
   * @param {Boolean} [color=true] - Determines whether the color buffer should be cleared.
   * @param {Boolean} [depth=true] - Determines whether the depth buffer should be cleared.
   * @param {Boolean} [stencil=false] - Determines whether the stencil buffer should be cleared.
   */
  constructor(color2 = true, depth = true, stencil = false) {
    super("ClearPass", null, null);
    this.needsSwap = false;
    this.color = color2;
    this.depth = depth;
    this.stencil = stencil;
    this.overrideClearColor = null;
    this.overrideClearAlpha = -1;
  }
  /**
   * Sets the clear flags.
   *
   * @param {Boolean} color - Whether the color buffer should be cleared.
   * @param {Boolean} depth - Whether the depth buffer should be cleared.
   * @param {Boolean} stencil - Whether the stencil buffer should be cleared.
   */
  setClearFlags(color2, depth, stencil) {
    this.color = color2;
    this.depth = depth;
    this.stencil = stencil;
  }
  /**
   * Returns the override clear color. Default is null.
   *
   * @deprecated Use overrideClearColor instead.
   * @return {Color} The clear color.
   */
  getOverrideClearColor() {
    return this.overrideClearColor;
  }
  /**
   * Sets the override clear color.
   *
   * @deprecated Use overrideClearColor instead.
   * @param {Color} value - The clear color.
   */
  setOverrideClearColor(value) {
    this.overrideClearColor = value;
  }
  /**
   * Returns the override clear alpha. Default is -1.
   *
   * @deprecated Use overrideClearAlpha instead.
   * @return {Number} The clear alpha.
   */
  getOverrideClearAlpha() {
    return this.overrideClearAlpha;
  }
  /**
   * Sets the override clear alpha.
   *
   * @deprecated Use overrideClearAlpha instead.
   * @param {Number} value - The clear alpha.
   */
  setOverrideClearAlpha(value) {
    this.overrideClearAlpha = value;
  }
  /**
   * Clears the input buffer or the screen.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    const overrideClearColor = this.overrideClearColor;
    const overrideClearAlpha = this.overrideClearAlpha;
    const clearAlpha = renderer.getClearAlpha();
    const hasOverrideClearColor = overrideClearColor !== null;
    const hasOverrideClearAlpha = overrideClearAlpha >= 0;
    if (hasOverrideClearColor) {
      renderer.getClearColor(color);
      renderer.setClearColor(overrideClearColor, hasOverrideClearAlpha ? overrideClearAlpha : clearAlpha);
    } else if (hasOverrideClearAlpha) {
      renderer.setClearAlpha(overrideClearAlpha);
    }
    renderer.setRenderTarget(this.renderToScreen ? null : inputBuffer);
    renderer.clear(this.color, this.depth, this.stencil);
    if (hasOverrideClearColor) {
      renderer.setClearColor(color, clearAlpha);
    } else if (hasOverrideClearAlpha) {
      renderer.setClearAlpha(clearAlpha);
    }
  }
};
var MaskPass = class extends Pass {
  /**
   * Constructs a new mask pass.
   *
   * @param {Scene} scene - The scene to render.
   * @param {Camera} camera - The camera to use.
   */
  constructor(scene, camera) {
    super("MaskPass", scene, camera);
    this.needsSwap = false;
    this.clearPass = new ClearPass(false, false, true);
    this.inverse = false;
  }
  set mainScene(value) {
    this.scene = value;
  }
  set mainCamera(value) {
    this.camera = value;
  }
  /**
   * Indicates whether the mask should be inverted.
   *
   * @type {Boolean}
   */
  get inverted() {
    return this.inverse;
  }
  set inverted(value) {
    this.inverse = value;
  }
  /**
   * Indicates whether this pass should clear the stencil buffer.
   *
   * @type {Boolean}
   * @deprecated Use clearPass.enabled instead.
   */
  get clear() {
    return this.clearPass.enabled;
  }
  set clear(value) {
    this.clearPass.enabled = value;
  }
  /**
   * Returns the internal clear pass.
   *
   * @deprecated Use clearPass.enabled instead.
   * @return {ClearPass} The clear pass.
   */
  getClearPass() {
    return this.clearPass;
  }
  /**
   * Indicates whether the mask is inverted.
   *
   * @deprecated Use inverted instead.
   * @return {Boolean} Whether the mask is inverted.
   */
  isInverted() {
    return this.inverted;
  }
  /**
   * Enables or disable mask inversion.
   *
   * @deprecated Use inverted instead.
   * @param {Boolean} value - Whether the mask should be inverted.
   */
  setInverted(value) {
    this.inverted = value;
  }
  /**
   * Renders the effect.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    const context = renderer.getContext();
    const buffers = renderer.state.buffers;
    const scene = this.scene;
    const camera = this.camera;
    const clearPass = this.clearPass;
    const writeValue = this.inverted ? 0 : 1;
    const clearValue = 1 - writeValue;
    buffers.color.setMask(false);
    buffers.depth.setMask(false);
    buffers.color.setLocked(true);
    buffers.depth.setLocked(true);
    buffers.stencil.setTest(true);
    buffers.stencil.setOp(context.REPLACE, context.REPLACE, context.REPLACE);
    buffers.stencil.setFunc(context.ALWAYS, writeValue, 4294967295);
    buffers.stencil.setClear(clearValue);
    buffers.stencil.setLocked(true);
    if (this.clearPass.enabled) {
      if (this.renderToScreen) {
        clearPass.render(renderer, null);
      } else {
        clearPass.render(renderer, inputBuffer);
        clearPass.render(renderer, outputBuffer);
      }
    }
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    } else {
      renderer.setRenderTarget(inputBuffer);
      renderer.render(scene, camera);
      renderer.setRenderTarget(outputBuffer);
      renderer.render(scene, camera);
    }
    buffers.color.setLocked(false);
    buffers.depth.setLocked(false);
    buffers.stencil.setLocked(false);
    buffers.stencil.setFunc(context.EQUAL, 1, 4294967295);
    buffers.stencil.setOp(context.KEEP, context.KEEP, context.KEEP);
    buffers.stencil.setLocked(true);
  }
};
function getSafeSamples(renderer, samples) {
  const gl = renderer.getContext();
  if (samples <= 0 || typeof gl.renderbufferStorageMultisample !== "function") {
    return 0;
  }
  const maxSamples = gl.getParameter(gl.MAX_SAMPLES);
  const safeSamples = Math.min(samples, maxSamples);
  if (safeSamples <= 0) {
    return 0;
  }
  const previousRenderbuffer = gl.getParameter(gl.RENDERBUFFER_BINDING);
  const renderbuffer = gl.createRenderbuffer();
  try {
    gl.bindRenderbuffer(gl.RENDERBUFFER, renderbuffer);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, safeSamples, gl.RGBA8, 1, 1);
    return safeSamples;
  } catch (e) {
    return 0;
  } finally {
    gl.bindRenderbuffer(gl.RENDERBUFFER, previousRenderbuffer);
    gl.deleteRenderbuffer(renderbuffer);
  }
}
var MILLISECONDS_TO_SECONDS = 1 / 1e3;
var SECONDS_TO_MILLISECONDS = 1e3;
var Timer = class {
  /**
   * Constructs a new timer.
   */
  constructor() {
    this.startTime = performance.now();
    this.previousTime = 0;
    this.currentTime = 0;
    this._delta = 0;
    this._elapsed = 0;
    this._fixedDelta = 1e3 / 60;
    this.timescale = 1;
    this.useFixedDelta = false;
    this._autoReset = false;
  }
  /**
   * Enables or disables auto reset based on page visibility.
   *
   * If enabled, the timer will be reset when the page becomes visible. This effectively pauses the timer when the page
   * is hidden. Has no effect if the API is not supported.
   *
   * @type {Boolean}
   * @see https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API
   */
  get autoReset() {
    return this._autoReset;
  }
  set autoReset(value) {
    if (typeof document !== "undefined" && document.hidden !== void 0) {
      if (value) {
        document.addEventListener("visibilitychange", this);
      } else {
        document.removeEventListener("visibilitychange", this);
      }
      this._autoReset = value;
    }
  }
  get delta() {
    return this._delta * MILLISECONDS_TO_SECONDS;
  }
  get fixedDelta() {
    return this._fixedDelta * MILLISECONDS_TO_SECONDS;
  }
  set fixedDelta(value) {
    this._fixedDelta = value * SECONDS_TO_MILLISECONDS;
  }
  get elapsed() {
    return this._elapsed * MILLISECONDS_TO_SECONDS;
  }
  /**
   * Updates this timer.
   *
   * @param {Boolean} [timestamp] - The current time in milliseconds.
   */
  update(timestamp) {
    if (this.useFixedDelta) {
      this._delta = this.fixedDelta;
    } else {
      this.previousTime = this.currentTime;
      this.currentTime = (timestamp !== void 0 ? timestamp : performance.now()) - this.startTime;
      this._delta = this.currentTime - this.previousTime;
    }
    this._delta *= this.timescale;
    this._elapsed += this._delta;
  }
  /**
   * Resets this timer.
   */
  reset() {
    this._delta = 0;
    this._elapsed = 0;
    this.currentTime = performance.now() - this.startTime;
  }
  getDelta() {
    return this.delta;
  }
  getElapsed() {
    return this.elapsed;
  }
  handleEvent(e) {
    if (!document.hidden) {
      this.currentTime = performance.now() - this.startTime;
    }
  }
  dispose() {
    this.autoReset = false;
  }
};
var EffectComposer = class {
  /**
   * Constructs a new effect composer.
   *
   * @param {WebGLRenderer} renderer - The renderer that should be used.
   * @param {Object} [options] - The options.
   * @param {Boolean} [options.depthBuffer=true] - Whether the main render targets should have a depth buffer.
   * @param {Boolean} [options.stencilBuffer=false] - Whether the main render targets should have a stencil buffer.
   * @param {Number} [options.multisampling=0] - The number of samples used for multisample antialiasing. Requires WebGL 2.
   * @param {TextureDataType} [options.frameBufferType=UnsignedByteType] - The type of the internal frame buffers. It's recommended to use HalfFloatType if possible.
   */
  constructor(renderer = null, {
    depthBuffer = true,
    stencilBuffer = false,
    multisampling = 0,
    frameBufferType = UnsignedByteType
  } = {}) {
    this.renderer = null;
    this.inputBuffer = this.createBuffer(depthBuffer, stencilBuffer, frameBufferType, multisampling);
    this.outputBuffer = this.inputBuffer.clone();
    this.copyPass = new CopyPass();
    this.depthRenderTarget = null;
    this.passes = [];
    this.timer = new Timer();
    this.autoRenderToScreen = true;
    this.setRenderer(renderer);
  }
  /**
   * A stable depth texture to be used by depth-aware passes.
   *
   * @type {DepthTexture}
   * @private
   */
  get stableDepthTexture() {
    return this.depthRenderTarget === null ? null : this.depthRenderTarget.depthTexture;
  }
  /**
   * The current amount of samples used for multisample anti-aliasing.
   *
   * @type {Number}
   */
  get multisampling() {
    return this.inputBuffer.samples;
  }
  /**
   * Sets the amount of MSAA samples.
   *
   * Requires WebGL 2. Set to zero to disable multisampling.
   *
   * @type {Number}
   */
  set multisampling(value) {
    const samples = this.renderer === null ? value : getSafeSamples(this.renderer, value);
    if (this.multisampling === samples) {
      return;
    }
    this.inputBuffer.samples = samples;
    this.outputBuffer.samples = samples;
    this.inputBuffer.dispose();
    this.outputBuffer.dispose();
  }
  /**
   * Returns the internal timer.
   *
   * @return {Timer} The timer.
   */
  getTimer() {
    return this.timer;
  }
  /**
   * Returns the renderer.
   *
   * @return {WebGLRenderer} The renderer.
   */
  getRenderer() {
    return this.renderer;
  }
  /**
   * Sets the renderer.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   */
  setRenderer(renderer) {
    this.renderer = renderer;
    if (renderer !== null) {
      const size = renderer.getSize(new Vector2());
      const alpha = renderer.getContext().getContextAttributes().alpha;
      const frameBufferType = this.inputBuffer.texture.type;
      if (frameBufferType === UnsignedByteType && renderer.outputColorSpace === SRGBColorSpace) {
        this.inputBuffer.texture.colorSpace = SRGBColorSpace;
        this.outputBuffer.texture.colorSpace = SRGBColorSpace;
        this.inputBuffer.dispose();
        this.outputBuffer.dispose();
      }
      const samples = this.multisampling;
      this.multisampling = samples;
      renderer.autoClear = false;
      this.setSize(size.width, size.height);
      for (const pass of this.passes) {
        pass.initialize(renderer, alpha, frameBufferType);
      }
    }
  }
  /**
   * Replaces the current renderer with the given one.
   *
   * The auto clear mechanism of the provided renderer will be disabled. If the new render size differs from the
   * previous one, all passes will be updated.
   *
   * By default, the DOM element of the current renderer will automatically be removed from its parent node and the DOM
   * element of the new renderer will take its place.
   *
   * @deprecated Use setRenderer instead.
   * @param {WebGLRenderer} renderer - The new renderer.
   * @param {Boolean} updateDOM - Indicates whether the old canvas should be replaced by the new one in the DOM.
   * @return {WebGLRenderer} The old renderer.
   */
  replaceRenderer(renderer, updateDOM = true) {
    const oldRenderer = this.renderer;
    const parent = oldRenderer.domElement.parentNode;
    this.setRenderer(renderer);
    if (updateDOM && parent !== null) {
      parent.removeChild(oldRenderer.domElement);
      parent.appendChild(renderer.domElement);
    }
    return oldRenderer;
  }
  /**
   * Creates a depth texture attachment that will be provided to all passes.
   *
   * To prevent errors or incorrect behavior when the same depth buffer is attached to the input and output buffers,
   * a separate stable depth target is created alongside the ping-pong buffers. All passes receive the stable target's
   * depth texture, which is never used as a render output and therefore cannot create a feedback loop.  The stable
   * texture is populated each frame via blitFramebuffer immediately before the first buffer swap.
   *
   * @private
   */
  createDepthTexture() {
    const inputDepthTexture = new DepthTexture();
    inputDepthTexture.name = "EffectComposer.InputDepth";
    if (this.inputBuffer.stencilBuffer) {
      inputDepthTexture.format = DepthStencilFormat;
      inputDepthTexture.type = UnsignedInt248Type;
    } else {
      inputDepthTexture.type = FloatType;
    }
    const outputDepthTexture = new DepthTexture();
    outputDepthTexture.format = inputDepthTexture.format;
    outputDepthTexture.type = inputDepthTexture.type;
    outputDepthTexture.name = "EffectComposer.OutputDepth";
    const stableDepthTexture = new DepthTexture();
    stableDepthTexture.format = inputDepthTexture.format;
    stableDepthTexture.type = inputDepthTexture.type;
    stableDepthTexture.name = "EffectComposer.StableDepth";
    this.inputBuffer.depthTexture = inputDepthTexture;
    this.outputBuffer.depthTexture = outputDepthTexture;
    this.inputBuffer.dispose();
    this.outputBuffer.dispose();
    const { width, height } = this.inputBuffer;
    this.depthRenderTarget = new WebGLRenderTarget(width, height, {
      depthBuffer: true,
      stencilBuffer: this.inputBuffer.stencilBuffer,
      depthTexture: stableDepthTexture
    });
  }
  /**
   * Copies the depth buffer from the src render target into the stable depth target.
   *
   * @private
   * @param {WebGLRenderTarget} renderTarget - The render target whose depth buffer should be copied.
   */
  blitDepthBuffer(renderTarget) {
    const renderer = this.renderer;
    const depthRenderTarget = this.depthRenderTarget;
    const props = renderer.properties;
    const gl = renderer.getContext();
    renderer.setRenderTarget(depthRenderTarget);
    const srcFBO = props.get(renderTarget).__webglFramebuffer;
    const dstFBO = props.get(depthRenderTarget).__webglFramebuffer;
    const blitMask = renderTarget.stencilBuffer ? gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT : gl.DEPTH_BUFFER_BIT;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, srcFBO);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstFBO);
    gl.blitFramebuffer(
      0,
      0,
      renderTarget.width,
      renderTarget.height,
      0,
      0,
      depthRenderTarget.width,
      depthRenderTarget.height,
      blitMask,
      gl.NEAREST
    );
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    renderer.setRenderTarget(null);
  }
  /**
   * Deletes the current depth texture.
   *
   * @private
   */
  deleteDepthTexture() {
    const stableDepthTexture = this.stableDepthTexture;
    for (const pass of this.passes) {
      if (pass.getDepthTexture() === stableDepthTexture) {
        pass.setDepthTexture(null);
      }
    }
    if (this.depthRenderTarget !== null) {
      this.depthRenderTarget.dispose();
      this.depthRenderTarget = null;
    }
    if (this.inputBuffer.depthTexture !== null) {
      this.inputBuffer.depthTexture.dispose();
      this.inputBuffer.depthTexture = null;
    }
    if (this.outputBuffer.depthTexture !== null) {
      this.outputBuffer.depthTexture.dispose();
      this.outputBuffer.depthTexture = null;
    }
  }
  /**
   * Creates a new render target.
   *
   * @private
   * @param {Boolean} depthBuffer - Whether the render target should have a depth buffer.
   * @param {Boolean} stencilBuffer - Whether the render target should have a stencil buffer.
   * @param {Number} type - The frame buffer type.
   * @param {Number} multisampling - The number of samples to use for antialiasing.
   * @return {WebGLRenderTarget} A new render target that equals the renderer's canvas.
   */
  createBuffer(depthBuffer, stencilBuffer, type, multisampling) {
    const renderer = this.renderer;
    const size = renderer === null ? new Vector2() : renderer.getDrawingBufferSize(new Vector2());
    const renderTarget = new WebGLRenderTarget(size.width, size.height, {
      minFilter: LinearFilter,
      magFilter: LinearFilter,
      samples: multisampling,
      stencilBuffer,
      depthBuffer,
      type
    });
    if (type === UnsignedByteType && renderer !== null && renderer.outputColorSpace === SRGBColorSpace) {
      renderTarget.texture.colorSpace = SRGBColorSpace;
    }
    renderTarget.texture.name = "EffectComposer.Buffer";
    renderTarget.texture.generateMipmaps = false;
    return renderTarget;
  }
  /**
   * Can be used to change the main scene for all registered passes and effects.
   *
   * @param {Scene} scene - The scene.
   */
  setMainScene(scene) {
    for (const pass of this.passes) {
      pass.mainScene = scene;
    }
  }
  /**
   * Can be used to change the main camera for all registered passes and effects.
   *
   * @param {Camera} camera - The camera.
   */
  setMainCamera(camera) {
    for (const pass of this.passes) {
      pass.mainCamera = camera;
    }
  }
  /**
   * Adds a pass, optionally at a specific index.
   *
   * @param {Pass} pass - A new pass.
   * @param {Number} [index] - An index at which the pass should be inserted.
   */
  addPass(pass, index) {
    const passes = this.passes;
    const renderer = this.renderer;
    const drawingBufferSize = renderer.getDrawingBufferSize(new Vector2());
    const alpha = renderer.getContext().getContextAttributes().alpha;
    const frameBufferType = this.inputBuffer.texture.type;
    pass.renderer = renderer;
    pass.setSize(drawingBufferSize.width, drawingBufferSize.height);
    pass.initialize(renderer, alpha, frameBufferType);
    if (this.autoRenderToScreen) {
      if (passes.length > 0) {
        passes[passes.length - 1].renderToScreen = false;
      }
      if (pass.renderToScreen) {
        this.autoRenderToScreen = false;
      }
    }
    if (index !== void 0) {
      passes.splice(index, 0, pass);
    } else {
      passes.push(pass);
    }
    if (this.autoRenderToScreen) {
      passes[passes.length - 1].renderToScreen = true;
    }
    if (pass.needsDepthTexture || this.depthRenderTarget !== null) {
      if (this.depthRenderTarget === null) {
        this.createDepthTexture();
        for (const existingPass of passes) {
          existingPass.setDepthTexture(this.stableDepthTexture);
        }
      } else {
        pass.setDepthTexture(this.stableDepthTexture);
      }
    }
  }
  /**
   * Removes a pass.
   *
   * @param {Pass} pass - The pass.
   */
  removePass(pass) {
    const passes = this.passes;
    const index = passes.indexOf(pass);
    const exists = index !== -1;
    const removed = exists && passes.splice(index, 1).length > 0;
    if (removed) {
      const stableDepthTexture = this.stableDepthTexture;
      if (stableDepthTexture !== null) {
        const reducer = (a, b) => a || b.needsDepthTexture;
        const depthTextureRequired = passes.reduce(reducer, false);
        if (!depthTextureRequired) {
          if (pass.getDepthTexture() === stableDepthTexture) {
            pass.setDepthTexture(null);
          }
          this.deleteDepthTexture();
        }
      }
      if (this.autoRenderToScreen) {
        if (index === passes.length) {
          pass.renderToScreen = false;
          if (passes.length > 0) {
            passes[passes.length - 1].renderToScreen = true;
          }
        }
      }
    }
  }
  /**
   * Removes all passes.
   */
  removeAllPasses() {
    const passes = this.passes;
    this.deleteDepthTexture();
    if (passes.length > 0) {
      if (this.autoRenderToScreen) {
        passes[passes.length - 1].renderToScreen = false;
      }
      this.passes = [];
    }
  }
  /**
   * Renders all enabled passes in the order in which they were added.
   *
   * @param {Number} [deltaTime] - The time since the last frame in seconds.
   */
  render(deltaTime) {
    const renderer = this.renderer;
    const copyPass = this.copyPass;
    let inputBuffer = this.inputBuffer;
    let outputBuffer = this.outputBuffer;
    let buffer;
    let stencilTest = false;
    if (deltaTime === void 0) {
      this.timer.update();
      deltaTime = this.timer.getDelta();
    }
    for (const pass of this.passes) {
      if (!pass.enabled) {
        continue;
      }
      pass.render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest);
      if (pass.needsDepthBlit) {
        if (this.depthRenderTarget !== null) {
          this.blitDepthBuffer(inputBuffer);
        }
      }
      if (pass.needsSwap) {
        if (stencilTest) {
          copyPass.renderToScreen = pass.renderToScreen;
          const context = renderer.getContext();
          const stencil = renderer.state.buffers.stencil;
          stencil.setFunc(context.NOTEQUAL, 1, 4294967295);
          copyPass.render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest);
          stencil.setFunc(context.EQUAL, 1, 4294967295);
        }
        buffer = inputBuffer;
        inputBuffer = outputBuffer;
        outputBuffer = buffer;
      }
      if (pass instanceof MaskPass) {
        stencilTest = true;
      } else if (pass instanceof ClearMaskPass) {
        stencilTest = false;
      }
    }
  }
  /**
   * Sets the size of the buffers, passes and the renderer.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   * @param {Boolean} [updateStyle] - Determines whether the style of the canvas should be updated.
   */
  setSize(width, height, updateStyle) {
    const renderer = this.renderer;
    const currentSize = renderer.getSize(new Vector2());
    if (width === void 0 || height === void 0) {
      width = currentSize.width;
      height = currentSize.height;
    }
    if (currentSize.width !== width || currentSize.height !== height) {
      renderer.setSize(width, height, updateStyle);
    }
    const drawingBufferSize = renderer.getDrawingBufferSize(new Vector2());
    this.inputBuffer.setSize(drawingBufferSize.width, drawingBufferSize.height);
    this.outputBuffer.setSize(drawingBufferSize.width, drawingBufferSize.height);
    if (this.depthRenderTarget !== null) {
      this.depthRenderTarget.setSize(drawingBufferSize.width, drawingBufferSize.height);
    }
    for (const pass of this.passes) {
      pass.setSize(drawingBufferSize.width, drawingBufferSize.height);
    }
  }
  /**
   * Resets this composer by deleting all passes and creating new buffers.
   */
  reset() {
    this.dispose();
    this.autoRenderToScreen = true;
  }
  /**
   * Disposes this composer and all passes.
   */
  dispose() {
    for (const pass of this.passes) {
      pass.dispose();
    }
    this.deleteDepthTexture();
    this.inputBuffer.dispose();
    this.outputBuffer.dispose();
    this.copyPass.dispose();
    this.timer.dispose();
    this.passes = [];
    Pass.fullscreenGeometry.dispose();
  }
};
var EffectAttribute = {
  NONE: 0,
  DEPTH: 1,
  CONVOLUTION: 2
};
var EffectShaderSection = {
  FRAGMENT_HEAD: "FRAGMENT_HEAD",
  FRAGMENT_MAIN_UV: "FRAGMENT_MAIN_UV",
  FRAGMENT_MAIN_IMAGE: "FRAGMENT_MAIN_IMAGE",
  VERTEX_HEAD: "VERTEX_HEAD",
  VERTEX_MAIN_SUPPORT: "VERTEX_MAIN_SUPPORT"
};
var EffectShaderData = class {
  /**
   * Constructs new shader data.
   */
  constructor() {
    this.shaderParts = /* @__PURE__ */ new Map([
      [EffectShaderSection.FRAGMENT_HEAD, null],
      [EffectShaderSection.FRAGMENT_MAIN_UV, null],
      [EffectShaderSection.FRAGMENT_MAIN_IMAGE, null],
      [EffectShaderSection.VERTEX_HEAD, null],
      [EffectShaderSection.VERTEX_MAIN_SUPPORT, null]
    ]);
    this.defines = /* @__PURE__ */ new Map();
    this.uniforms = /* @__PURE__ */ new Map();
    this.blendModes = /* @__PURE__ */ new Map();
    this.extensions = /* @__PURE__ */ new Set();
    this.attributes = EffectAttribute.NONE;
    this.varyings = /* @__PURE__ */ new Set();
    this.uvTransformation = false;
    this.readDepth = false;
    this.colorSpace = LinearSRGBColorSpace;
  }
};
var workaroundEnabled = false;
var OverrideMaterialManager = class {
  /**
   * Constructs a new override material manager.
   *
   * @param {Material} [material=null] - An override material.
   */
  constructor(material = null) {
    this.originalMaterials = /* @__PURE__ */ new Map();
    this.material = null;
    this.materials = null;
    this.materialsBackSide = null;
    this.materialsDoubleSide = null;
    this.materialsFlatShaded = null;
    this.materialsFlatShadedBackSide = null;
    this.materialsFlatShadedDoubleSide = null;
    this.setMaterial(material);
    this.meshCount = 0;
    this.replaceMaterial = (node) => {
      if (node.isMesh) {
        let materials;
        if (node.material.flatShading) {
          switch (node.material.side) {
            case DoubleSide:
              materials = this.materialsFlatShadedDoubleSide;
              break;
            case BackSide:
              materials = this.materialsFlatShadedBackSide;
              break;
            default:
              materials = this.materialsFlatShaded;
              break;
          }
        } else {
          switch (node.material.side) {
            case DoubleSide:
              materials = this.materialsDoubleSide;
              break;
            case BackSide:
              materials = this.materialsBackSide;
              break;
            default:
              materials = this.materials;
              break;
          }
        }
        this.originalMaterials.set(node, node.material);
        if (node.isSkinnedMesh) {
          node.material = materials[2];
        } else if (node.isInstancedMesh) {
          node.material = materials[1];
        } else {
          node.material = materials[0];
        }
        ++this.meshCount;
      }
    };
  }
  /**
   * Clones the given material.
   *
   * @private
   * @param {Material} material - The material.
   * @return {Material} The cloned material.
   */
  cloneMaterial(material) {
    if (!(material instanceof ShaderMaterial)) {
      return material.clone();
    }
    const uniforms = material.uniforms;
    const textureUniforms = /* @__PURE__ */ new Map();
    for (const key in uniforms) {
      const value = uniforms[key].value;
      if (value.isRenderTargetTexture) {
        uniforms[key].value = null;
        textureUniforms.set(key, value);
      }
    }
    const clone = material.clone();
    for (const entry of textureUniforms) {
      uniforms[entry[0]].value = entry[1];
      clone.uniforms[entry[0]].value = entry[1];
    }
    return clone;
  }
  /**
   * Sets the override material.
   *
   * @param {Material} material - The material.
   */
  setMaterial(material) {
    this.disposeMaterials();
    this.material = material;
    if (material !== null) {
      const materials = this.materials = [
        this.cloneMaterial(material),
        this.cloneMaterial(material),
        this.cloneMaterial(material)
      ];
      for (const m2 of materials) {
        m2.uniforms = Object.assign({}, material.uniforms);
        m2.side = FrontSide;
      }
      materials[2].skinning = true;
      this.materialsBackSide = materials.map((m2) => {
        const c2 = this.cloneMaterial(m2);
        c2.uniforms = Object.assign({}, material.uniforms);
        c2.side = BackSide;
        return c2;
      });
      this.materialsDoubleSide = materials.map((m2) => {
        const c2 = this.cloneMaterial(m2);
        c2.uniforms = Object.assign({}, material.uniforms);
        c2.side = DoubleSide;
        return c2;
      });
      this.materialsFlatShaded = materials.map((m2) => {
        const c2 = this.cloneMaterial(m2);
        c2.uniforms = Object.assign({}, material.uniforms);
        c2.flatShading = true;
        return c2;
      });
      this.materialsFlatShadedBackSide = materials.map((m2) => {
        const c2 = this.cloneMaterial(m2);
        c2.uniforms = Object.assign({}, material.uniforms);
        c2.flatShading = true;
        c2.side = BackSide;
        return c2;
      });
      this.materialsFlatShadedDoubleSide = materials.map((m2) => {
        const c2 = this.cloneMaterial(m2);
        c2.uniforms = Object.assign({}, material.uniforms);
        c2.flatShading = true;
        c2.side = DoubleSide;
        return c2;
      });
    }
  }
  /**
   * Renders the scene with the override material.
   *
   * @private
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Scene} scene - A scene.
   * @param {Camera} camera - A camera.
   */
  render(renderer, scene, camera) {
    const shadowMapEnabled = renderer.shadowMap.enabled;
    renderer.shadowMap.enabled = false;
    if (workaroundEnabled) {
      const originalMaterials = this.originalMaterials;
      this.meshCount = 0;
      scene.traverse(this.replaceMaterial);
      renderer.render(scene, camera);
      for (const entry of originalMaterials) {
        entry[0].material = entry[1];
      }
      if (this.meshCount !== originalMaterials.size) {
        originalMaterials.clear();
      }
    } else {
      const overrideMaterial = scene.overrideMaterial;
      scene.overrideMaterial = this.material;
      renderer.render(scene, camera);
      scene.overrideMaterial = overrideMaterial;
    }
    renderer.shadowMap.enabled = shadowMapEnabled;
  }
  /**
   * Deletes cloned override materials.
   *
   * @private
   */
  disposeMaterials() {
    if (this.material !== null) {
      const materials = this.materials.concat(this.materialsBackSide).concat(this.materialsDoubleSide).concat(this.materialsFlatShaded).concat(this.materialsFlatShadedBackSide).concat(this.materialsFlatShadedDoubleSide);
      for (const m2 of materials) {
        m2.dispose();
      }
    }
  }
  /**
   * Performs cleanup tasks.
   */
  dispose() {
    this.originalMaterials.clear();
    this.disposeMaterials();
  }
  /**
   * Indicates whether the override material workaround is enabled.
   *
   * @type {Boolean}
   */
  static get workaroundEnabled() {
    return workaroundEnabled;
  }
  /**
   * Enables or disables the override material workaround globally.
   *
   * This only affects post processing passes and effects.
   *
   * @type {Boolean}
   */
  static set workaroundEnabled(value) {
    workaroundEnabled = value;
  }
};
var AUTO_SIZE = -1;
var Resolution = class extends EventDispatcher {
  /**
   * Constructs a new resolution.
   *
   * @param {Resizable} [resizable=null] - Deprecated. Use `addEventListener("change", listener)` instead.
   * @param {Number} [width=Resolution.AUTO_SIZE] - The preferred width.
   * @param {Number} [height=Resolution.AUTO_SIZE] - The preferred height.
   * @param {Number} [scale=1.0] - A resolution scale.
   */
  constructor(resizable = null, width = AUTO_SIZE, height = AUTO_SIZE, scale = 1) {
    super();
    if (resizable !== null) {
      this.addEventListener("change", () => resizable.setSize(this.baseSize.width, this.baseSize.height));
    }
    this.baseSize = new Vector2(1, 1);
    this.preferredSize = new Vector2(width, height);
    this.target = this.preferredSize;
    this.s = scale;
    this.effectiveSize = new Vector2();
    this.addEventListener("change", () => this.updateEffectiveSize());
    this.updateEffectiveSize();
  }
  /**
   * Calculates the effective size.
   *
   * @private
   */
  updateEffectiveSize() {
    const base = this.baseSize;
    const preferred = this.preferredSize;
    const effective = this.effectiveSize;
    const scale = this.scale;
    if (preferred.width !== AUTO_SIZE) {
      effective.width = preferred.width;
    } else if (preferred.height !== AUTO_SIZE) {
      effective.width = Math.round(preferred.height * (base.width / Math.max(base.height, 1)));
    } else {
      effective.width = Math.round(base.width * scale);
    }
    if (preferred.height !== AUTO_SIZE) {
      effective.height = preferred.height;
    } else if (preferred.width !== AUTO_SIZE) {
      effective.height = Math.round(preferred.width / Math.max(base.width / Math.max(base.height, 1), 1));
    } else {
      effective.height = Math.round(base.height * scale);
    }
  }
  /**
   * The effective width.
   *
   * If the preferred width and height are set to {@link Resizer.AUTO_SIZE}, the base width will be returned.
   *
   * @type {Number}
   */
  get width() {
    return this.effectiveSize.width;
  }
  set width(value) {
    this.preferredWidth = value;
  }
  /**
   * The effective height.
   *
   * If the preferred width and height are set to {@link Resizer.AUTO_SIZE}, the base height will be returned.
   *
   * @type {Number}
   */
  get height() {
    return this.effectiveSize.height;
  }
  set height(value) {
    this.preferredHeight = value;
  }
  /**
   * Returns the effective width.
   *
   * If the preferred width and height are set to {@link Resizer.AUTO_SIZE}, the base width will be returned.
   *
   * @deprecated Use width instead.
   * @return {Number} The effective width.
   */
  getWidth() {
    return this.width;
  }
  /**
   * Returns the effective height.
   *
   * If the preferred width and height are set to {@link Resizer.AUTO_SIZE}, the base height will be returned.
   *
   * @deprecated Use height instead.
   * @return {Number} The effective height.
   */
  getHeight() {
    return this.height;
  }
  /**
   * The resolution scale.
   *
   * @type {Number}
   */
  get scale() {
    return this.s;
  }
  set scale(value) {
    if (this.s !== value) {
      this.s = value;
      this.preferredSize.setScalar(AUTO_SIZE);
      this.dispatchEvent({ type: "change" });
    }
  }
  /**
   * Returns the current resolution scale.
   *
   * @deprecated Use scale instead.
   * @return {Number} The scale.
   */
  getScale() {
    return this.scale;
  }
  /**
   * Sets the resolution scale.
   *
   * Also sets the preferred resolution to {@link Resizer.AUTO_SIZE}.
   *
   * @deprecated Use scale instead.
   * @param {Number} value - The scale.
   */
  setScale(value) {
    this.scale = value;
  }
  /**
   * The base width.
   *
   * @type {Number}
   */
  get baseWidth() {
    return this.baseSize.width;
  }
  set baseWidth(value) {
    if (this.baseSize.width !== value) {
      this.baseSize.width = value;
      this.dispatchEvent({ type: "change" });
    }
  }
  /**
   * Returns the base width.
   *
   * @deprecated Use baseWidth instead.
   * @return {Number} The base width.
   */
  getBaseWidth() {
    return this.baseWidth;
  }
  /**
   * Sets the base width.
   *
   * @deprecated Use baseWidth instead.
   * @param {Number} value - The width.
   */
  setBaseWidth(value) {
    this.baseWidth = value;
  }
  /**
   * The base height.
   *
   * @type {Number}
   */
  get baseHeight() {
    return this.baseSize.height;
  }
  set baseHeight(value) {
    if (this.baseSize.height !== value) {
      this.baseSize.height = value;
      this.dispatchEvent({ type: "change" });
    }
  }
  /**
   * Returns the base height.
   *
   * @deprecated Use baseHeight instead.
   * @return {Number} The base height.
   */
  getBaseHeight() {
    return this.baseHeight;
  }
  /**
   * Sets the base height.
   *
   * @deprecated Use baseHeight instead.
   * @param {Number} value - The height.
   */
  setBaseHeight(value) {
    this.baseHeight = value;
  }
  /**
   * Sets the base size.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setBaseSize(width, height) {
    if (this.baseSize.width !== width || this.baseSize.height !== height) {
      this.baseSize.set(width, height);
      this.dispatchEvent({ type: "change" });
    }
  }
  /**
   * The preferred width.
   *
   * @type {Number}
   */
  get preferredWidth() {
    return this.preferredSize.width;
  }
  set preferredWidth(value) {
    if (this.preferredSize.width !== value) {
      this.preferredSize.width = value;
      this.dispatchEvent({ type: "change" });
    }
  }
  /**
   * Returns the preferred width.
   *
   * @deprecated Use preferredWidth instead.
   * @return {Number} The preferred width.
   */
  getPreferredWidth() {
    return this.preferredWidth;
  }
  /**
   * Sets the preferred width.
   *
   * Use {@link Resizer.AUTO_SIZE} to automatically calculate the width based on the height and aspect ratio.
   *
   * @deprecated Use preferredWidth instead.
   * @param {Number} value - The width.
   */
  setPreferredWidth(value) {
    this.preferredWidth = value;
  }
  /**
   * The preferred height.
   *
   * @type {Number}
   */
  get preferredHeight() {
    return this.preferredSize.height;
  }
  set preferredHeight(value) {
    if (this.preferredSize.height !== value) {
      this.preferredSize.height = value;
      this.dispatchEvent({ type: "change" });
    }
  }
  /**
   * Returns the preferred height.
   *
   * @deprecated Use preferredHeight instead.
   * @return {Number} The preferred height.
   */
  getPreferredHeight() {
    return this.preferredHeight;
  }
  /**
   * Sets the preferred height.
   *
   * Use {@link Resizer.AUTO_SIZE} to automatically calculate the height based on the width and aspect ratio.
   *
   * @deprecated Use preferredHeight instead.
   * @param {Number} value - The height.
   */
  setPreferredHeight(value) {
    this.preferredHeight = value;
  }
  /**
   * Sets the preferred size.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setPreferredSize(width, height) {
    if (this.preferredSize.width !== width || this.preferredSize.height !== height) {
      this.preferredSize.set(width, height);
      this.dispatchEvent({ type: "change" });
    }
  }
  /**
   * Copies the given resolution.
   *
   * @param {Resolution} resolution - The resolution.
   */
  copy(resolution) {
    this.s = resolution.scale;
    this.baseSize.set(resolution.baseWidth, resolution.baseHeight);
    this.preferredSize.set(resolution.preferredWidth, resolution.preferredHeight);
    this.dispatchEvent({ type: "change" });
  }
  /**
   * An auto sizing constant.
   *
   * Can be used to automatically calculate the width or height based on the original aspect ratio.
   *
   * @type {Number}
   */
  static get AUTO_SIZE() {
    return AUTO_SIZE;
  }
};
var BlendFunction = {
  SKIP: 9,
  SET: 30,
  ADD: 0,
  ALPHA: 1,
  AVERAGE: 2,
  COLOR: 3,
  COLOR_BURN: 4,
  COLOR_DODGE: 5,
  DARKEN: 6,
  DIFFERENCE: 7,
  DIVIDE: 8,
  DST: 9,
  EXCLUSION: 10,
  HARD_LIGHT: 11,
  HARD_MIX: 12,
  HUE: 13,
  INVERT: 14,
  INVERT_RGB: 15,
  LIGHTEN: 16,
  LINEAR_BURN: 17,
  LINEAR_DODGE: 18,
  LINEAR_LIGHT: 19,
  LUMINOSITY: 20,
  MULTIPLY: 21,
  NEGATION: 22,
  NORMAL: 23,
  OVERLAY: 24,
  PIN_LIGHT: 25,
  REFLECT: 26,
  SATURATION: 27,
  SCREEN: 28,
  SOFT_LIGHT: 29,
  SRC: 30,
  SUBTRACT: 31,
  VIVID_LIGHT: 32
};
var add_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb+src.rgb;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var alpha_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){return mix(dst,src,src.a*opacity);}`;
var average_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=(dst.rgb+src.rgb)*0.5;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var color_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(b.xy,a.z));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var color_burn_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=dst.rgb,b=src.rgb;vec3 c=mix(step(0.0,b)*(1.0-min(vec3(1.0),(1.0-a)/max(b,1e-9))),vec3(1.0),step(1.0,a));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var color_dodge_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=dst.rgb,b=src.rgb;vec3 c=step(0.0,a)*mix(min(vec3(1.0),a/max(1.0-b,1e-9)),vec3(1.0),step(1.0,b));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var darken_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=min(dst.rgb,src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var difference_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=abs(dst.rgb-src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var divide_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb/max(src.rgb,1e-9);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var exclusion_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb+src.rgb-2.0*dst.rgb*src.rgb;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var hard_light_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=min(dst.rgb,1.0);vec3 b=min(src.rgb,1.0);vec3 c=mix(2.0*a*b,1.0-2.0*(1.0-a)*(1.0-b),step(0.5,b));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var hard_mix_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=step(1.0,dst.rgb+src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var hue_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(b.x,a.yz));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var invert_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(1.0-src.rgb,0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var invert_rgb_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=src.rgb*max(1.0-dst.rgb,0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var lighten_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(dst.rgb,src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var linear_burn_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=clamp(src.rgb+dst.rgb-1.0,0.0,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var linear_dodge_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=min(dst.rgb+src.rgb,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var linear_light_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=clamp(2.0*src.rgb+dst.rgb-1.0,0.0,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var luminosity_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(a.xy,b.z));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var multiply_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb*src.rgb;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var negation_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(1.0-abs(1.0-dst.rgb-src.rgb),0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var normal_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){return mix(dst,src,opacity);}`;
var overlay_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=2.0*src.rgb*dst.rgb;vec3 b=1.0-2.0*(1.0-src.rgb)*(1.0-dst.rgb);vec3 c=mix(a,b,step(0.5,dst.rgb));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var pin_light_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 src2=2.0*src.rgb;vec3 c=mix(mix(src2,dst.rgb,step(0.5*dst.rgb,src.rgb)),max(src2-1.0,vec3(0.0)),step(dst.rgb,src2-1.0));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var reflect_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=min(dst.rgb*dst.rgb/max(1.0-src.rgb,1e-9),1.0);vec3 c=mix(a,src.rgb,step(1.0,src.rgb));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var saturation_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(a.x,b.y,a.z));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var screen_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb+src.rgb-min(dst.rgb*src.rgb,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var soft_light_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 src2=2.0*src.rgb;vec3 d=dst.rgb+(src2-1.0);vec3 w=step(0.5,src.rgb);vec3 a=dst.rgb-(1.0-src2)*dst.rgb*(1.0-dst.rgb);vec3 b=mix(d*(sqrt(dst.rgb)-dst.rgb),d*dst.rgb*((16.0*dst.rgb-12.0)*dst.rgb+3.0),w*(1.0-step(0.25,dst.rgb)));vec3 c=mix(a,b,w);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var src_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){return src;}`;
var subtract_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(dst.rgb-src.rgb,0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var vivid_light_default = `vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=mix(max(1.0-min((1.0-dst.rgb)/(2.0*src.rgb),1.0),0.0),min(dst.rgb/(2.0*(1.0-src.rgb)),1.0),step(0.5,src.rgb));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}`;
var blendFunctions = /* @__PURE__ */ new Map([
  [BlendFunction.ADD, add_default],
  [BlendFunction.ALPHA, alpha_default],
  [BlendFunction.AVERAGE, average_default],
  [BlendFunction.COLOR, color_default],
  [BlendFunction.COLOR_BURN, color_burn_default],
  [BlendFunction.COLOR_DODGE, color_dodge_default],
  [BlendFunction.DARKEN, darken_default],
  [BlendFunction.DIFFERENCE, difference_default],
  [BlendFunction.DIVIDE, divide_default],
  [BlendFunction.DST, null],
  [BlendFunction.EXCLUSION, exclusion_default],
  [BlendFunction.HARD_LIGHT, hard_light_default],
  [BlendFunction.HARD_MIX, hard_mix_default],
  [BlendFunction.HUE, hue_default],
  [BlendFunction.INVERT, invert_default],
  [BlendFunction.INVERT_RGB, invert_rgb_default],
  [BlendFunction.LIGHTEN, lighten_default],
  [BlendFunction.LINEAR_BURN, linear_burn_default],
  [BlendFunction.LINEAR_DODGE, linear_dodge_default],
  [BlendFunction.LINEAR_LIGHT, linear_light_default],
  [BlendFunction.LUMINOSITY, luminosity_default],
  [BlendFunction.MULTIPLY, multiply_default],
  [BlendFunction.NEGATION, negation_default],
  [BlendFunction.NORMAL, normal_default],
  [BlendFunction.OVERLAY, overlay_default],
  [BlendFunction.PIN_LIGHT, pin_light_default],
  [BlendFunction.REFLECT, reflect_default],
  [BlendFunction.SATURATION, saturation_default],
  [BlendFunction.SCREEN, screen_default],
  [BlendFunction.SOFT_LIGHT, soft_light_default],
  [BlendFunction.SRC, src_default],
  [BlendFunction.SUBTRACT, subtract_default],
  [BlendFunction.VIVID_LIGHT, vivid_light_default]
]);
var BlendMode = class extends EventDispatcher {
  /**
   * Constructs a new blend mode.
   *
   * @param {BlendFunction} blendFunction - The blend function.
   * @param {Number} opacity - The opacity of the color that will be blended with the base color.
   */
  constructor(blendFunction, opacity = 1) {
    super();
    this._blendFunction = blendFunction;
    this.opacity = new Uniform(opacity);
  }
  /**
   * Returns the opacity.
   *
   * @return {Number} The opacity.
   */
  getOpacity() {
    return this.opacity.value;
  }
  /**
   * Sets the opacity.
   *
   * @param {Number} value - The opacity.
   */
  setOpacity(value) {
    this.opacity.value = value;
  }
  /**
   * The blend function.
   *
   * @type {BlendFunction}
   */
  get blendFunction() {
    return this._blendFunction;
  }
  set blendFunction(value) {
    this._blendFunction = value;
    this.dispatchEvent({ type: "change" });
  }
  /**
   * Returns the blend function.
   *
   * @deprecated Use blendFunction instead.
   * @return {BlendFunction} The blend function.
   */
  getBlendFunction() {
    return this.blendFunction;
  }
  /**
   * Sets the blend function.
   *
   * @deprecated Use blendFunction instead.
   * @param {BlendFunction} value - The blend function.
   */
  setBlendFunction(value) {
    this.blendFunction = value;
  }
  /**
   * Returns the blend function shader code.
   *
   * @return {String} The blend function shader code.
   */
  getShaderCode() {
    return blendFunctions.get(this.blendFunction);
  }
};
var Effect = class extends EventDispatcher {
  /**
   * Constructs a new effect.
   *
   * @param {String} name - The name of this effect. Doesn't have to be unique.
   * @param {String} fragmentShader - The fragment shader. This shader is required.
   * @param {Object} [options] - Additional options.
   * @param {EffectAttribute} [options.attributes=EffectAttribute.NONE] - The effect attributes that determine the execution priority and resource requirements.
   * @param {BlendFunction} [options.blendFunction=BlendFunction.NORMAL] - The blend function of this effect.
   * @param {Map<String, String>} [options.defines] - Custom preprocessor macro definitions. Keys are names and values are code.
   * @param {Map<String, Uniform>} [options.uniforms] - Custom shader uniforms. Keys are names and values are uniforms.
   * @param {Set<WebGLExtension>} [options.extensions] - WebGL extensions.
   * @param {String} [options.vertexShader=null] - The vertex shader. Most effects don't need one.
   */
  constructor(name, fragmentShader, {
    attributes = EffectAttribute.NONE,
    blendFunction = BlendFunction.NORMAL,
    defines = /* @__PURE__ */ new Map(),
    uniforms = /* @__PURE__ */ new Map(),
    extensions = null,
    vertexShader = null
  } = {}) {
    super();
    this.name = name;
    this.renderer = null;
    this.attributes = attributes;
    this.fragmentShader = fragmentShader;
    this.vertexShader = vertexShader;
    this.defines = defines;
    this.uniforms = uniforms;
    this.extensions = extensions;
    this.blendMode = new BlendMode(blendFunction);
    this.blendMode.addEventListener("change", (event) => this.setChanged());
    this._inputColorSpace = LinearSRGBColorSpace;
    this._outputColorSpace = NoColorSpace;
  }
  /**
   * The input color space.
   *
   * @type {ColorSpace}
   * @experimental
   */
  get inputColorSpace() {
    return this._inputColorSpace;
  }
  /**
   * @type {ColorSpace}
   * @protected
   * @experimental
   */
  set inputColorSpace(value) {
    this._inputColorSpace = value;
    this.setChanged();
  }
  /**
   * The output color space.
   *
   * Should only be changed if this effect converts the input colors to a different color space.
   *
   * @type {ColorSpace}
   * @experimental
   */
  get outputColorSpace() {
    return this._outputColorSpace;
  }
  /**
   * @type {ColorSpace}
   * @protected
   * @experimental
   */
  set outputColorSpace(value) {
    this._outputColorSpace = value;
    this.setChanged();
  }
  /**
   * Sets the main scene.
   *
   * @type {Scene}
   */
  set mainScene(value) {
  }
  /**
   * Sets the main camera.
   *
   * @type {Camera}
   */
  set mainCamera(value) {
  }
  /**
   * Returns the name of this effect.
   *
   * @deprecated Use name instead.
   * @return {String} The name.
   */
  getName() {
    return this.name;
  }
  /**
   * Sets the renderer.
   *
   * @deprecated
   * @param {WebGLRenderer} renderer - The renderer.
   */
  setRenderer(renderer) {
    this.renderer = renderer;
  }
  /**
   * Returns the preprocessor macro definitions.
   *
   * @deprecated Use defines instead.
   * @return {Map<String, String>} The extensions.
   */
  getDefines() {
    return this.defines;
  }
  /**
   * Returns the uniforms of this effect.
   *
   * @deprecated Use uniforms instead.
   * @return {Map<String, Uniform>} The extensions.
   */
  getUniforms() {
    return this.uniforms;
  }
  /**
   * Returns the WebGL extensions that are required by this effect.
   *
   * @deprecated Use extensions instead.
   * @return {Set<WebGLExtension>} The extensions.
   */
  getExtensions() {
    return this.extensions;
  }
  /**
   * Returns the blend mode.
   *
   * The result of this effect will be blended with the result of the previous effect using this blend mode.
   *
   * @deprecated Use blendMode instead.
   * @return {BlendMode} The blend mode.
   */
  getBlendMode() {
    return this.blendMode;
  }
  /**
   * Returns the effect attributes.
   *
   * @return {EffectAttribute} The attributes.
   */
  getAttributes() {
    return this.attributes;
  }
  /**
   * Sets the effect attributes.
   *
   * Effects that have the same attributes will be executed in the order in which they were registered. Some attributes
   * imply a higher priority.
   *
   * @protected
   * @param {EffectAttribute} attributes - The attributes.
   */
  setAttributes(attributes) {
    this.attributes = attributes;
    this.setChanged();
  }
  /**
   * Returns the fragment shader.
   *
   * @return {String} The fragment shader.
   */
  getFragmentShader() {
    return this.fragmentShader;
  }
  /**
   * Sets the fragment shader.
   *
   * @protected
   * @param {String} fragmentShader - The fragment shader.
   */
  setFragmentShader(fragmentShader) {
    this.fragmentShader = fragmentShader;
    this.setChanged();
  }
  /**
   * Returns the vertex shader.
   *
   * @return {String} The vertex shader.
   */
  getVertexShader() {
    return this.vertexShader;
  }
  /**
   * Sets the vertex shader.
   *
   * @protected
   * @param {String} vertexShader - The vertex shader.
   */
  setVertexShader(vertexShader) {
    this.vertexShader = vertexShader;
    this.setChanged();
  }
  /**
   * Informs the associated {@link EffectPass} that this effect requires a shader recompilation.
   *
   * Should be called after changing macros or extensions and after adding/removing uniforms.
   *
   * @protected
   */
  setChanged() {
    this.dispatchEvent({ type: "change" });
  }
  /**
   * Sets the depth texture.
   *
   * You may override this method if your effect requires direct access to the depth texture that is bound to the
   * associated {@link EffectPass}.
   *
   * @param {Texture} depthTexture - A depth texture.
   * @param {DepthPackingStrategies} [depthPacking=BasicDepthPacking] - The depth packing.
   */
  setDepthTexture(depthTexture, depthPacking = BasicDepthPacking) {
  }
  /**
   * Updates this effect by performing supporting operations.
   *
   * This method is called by the {@link EffectPass} right before the main fullscreen render operation, even if the
   * blend function is set to `SKIP`.
   *
   * You may override this method if you need to update custom uniforms or render additional off-screen textures.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   */
  update(renderer, inputBuffer, deltaTime) {
  }
  /**
   * Updates the size of this effect.
   *
   * You may override this method if you want to be informed about the size of the backbuffer/canvas.
   * This method is called before {@link initialize} and every time the size of the {@link EffectComposer} changes.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
  }
  /**
   * Performs initialization tasks.
   *
   * This method is called when the associated {@link EffectPass} is added to an {@link EffectComposer}.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel or not.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   * @example if(!alpha && frameBufferType === UnsignedByteType) { this.myRenderTarget.texture.format = RGBFormat; }
   */
  initialize(renderer, alpha, frameBufferType) {
  }
  /**
   * Performs a shallow search for properties that define a dispose method and deletes them.
   *
   * The {@link EffectComposer} calls this method when it is being destroyed.
   */
  dispose() {
    for (const key of Object.keys(this)) {
      const property = this[key];
      const isDisposable = property instanceof WebGLRenderTarget || property instanceof Material || property instanceof Texture || property instanceof Pass;
      if (isDisposable) {
        this[key].dispose();
      }
    }
  }
};
var KernelSize = {
  VERY_SMALL: 0,
  SMALL: 1,
  MEDIUM: 2,
  LARGE: 3,
  VERY_LARGE: 4,
  HUGE: 5
};
var convolution_kawase_default = `#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;void main(){vec4 sum=texture2D(inputBuffer,vUv0);sum+=texture2D(inputBuffer,vUv1);sum+=texture2D(inputBuffer,vUv2);sum+=texture2D(inputBuffer,vUv3);gl_FragColor=sum*0.25;
#include <colorspace_fragment>
}`;
var convolution_kawase_default2 = `uniform vec4 texelSize;uniform float kernel;uniform float scale;varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;void main(){vec2 uv=position.xy*0.5+0.5;vec2 dUv=(texelSize.xy*vec2(kernel)+texelSize.zw)*scale;vUv0=vec2(uv.x-dUv.x,uv.y+dUv.y);vUv1=vec2(uv.x+dUv.x,uv.y+dUv.y);vUv2=vec2(uv.x+dUv.x,uv.y-dUv.y);vUv3=vec2(uv.x-dUv.x,uv.y-dUv.y);gl_Position=vec4(position.xy,1.0,1.0);}`;
var kernelPresets = [
  new Float32Array([0, 0]),
  new Float32Array([0, 1, 1]),
  new Float32Array([0, 1, 1, 2]),
  new Float32Array([0, 1, 2, 2, 3]),
  new Float32Array([0, 1, 2, 3, 4, 4, 5]),
  new Float32Array([0, 1, 2, 3, 4, 5, 7, 8, 9, 10])
];
var KawaseBlurMaterial = class extends ShaderMaterial {
  /**
   * Constructs a new convolution material.
   *
   * TODO Remove texelSize param.
   * @param {Vector4} [texelSize] - Deprecated.
   */
  constructor(texelSize = new Vector4()) {
    super({
      name: "KawaseBlurMaterial",
      uniforms: {
        inputBuffer: new Uniform(null),
        texelSize: new Uniform(new Vector4()),
        scale: new Uniform(1),
        kernel: new Uniform(0)
      },
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fragmentShader: convolution_kawase_default,
      vertexShader: convolution_kawase_default2
    });
    this.setTexelSize(texelSize.x, texelSize.y);
    this.kernelSize = KernelSize.MEDIUM;
  }
  /**
   * The input buffer.
   *
   * @type {Texture}
   */
  set inputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * Sets the input buffer.
   *
   * @deprecated Use inputBuffer instead.
   * @param {Texture} value - The input buffer.
   */
  setInputBuffer(value) {
    this.inputBuffer = value;
  }
  /**
   * The kernel sequence for the current kernel size.
   *
   * @type {Float32Array}
   */
  get kernelSequence() {
    return kernelPresets[this.kernelSize];
  }
  /**
   * The blur scale.
   *
   * @type {Number}
   */
  get scale() {
    return this.uniforms.scale.value;
  }
  set scale(value) {
    this.uniforms.scale.value = value;
  }
  /**
   * Returns the blur scale.
   *
   * @deprecated Use scale instead.
   * @return {Number} The scale.
   */
  getScale() {
    return this.uniforms.scale.value;
  }
  /**
   * Sets the blur scale.
   *
   * @deprecated Use scale instead.
   * @return {Number} value - The scale.
   */
  setScale(value) {
    this.uniforms.scale.value = value;
  }
  /**
   * Returns the kernel.
   *
   * @return {Float32Array} The kernel.
   * @deprecated Implementation detail, removed with no replacement.
   */
  getKernel() {
    return null;
  }
  /**
   * The current kernel.
   *
   * @type {Number}
   */
  get kernel() {
    return this.uniforms.kernel.value;
  }
  set kernel(value) {
    this.uniforms.kernel.value = value;
  }
  /**
   * Sets the current kernel.
   *
   * @deprecated Use kernel instead.
   * @param {Number} value - The kernel.
   */
  setKernel(value) {
    this.kernel = value;
  }
  /**
   * Sets the texel size.
   *
   * @deprecated Use setSize() instead.
   * @param {Number} x - The texel width.
   * @param {Number} y - The texel height.
   */
  setTexelSize(x, y) {
    this.uniforms.texelSize.value.set(x, y, x * 0.5, y * 0.5);
  }
  /**
   * Sets the size of this object.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    const x = 1 / width, y = 1 / height;
    this.uniforms.texelSize.value.set(x, y, x * 0.5, y * 0.5);
  }
};
var KawaseBlurPass = class extends Pass {
  /**
   * Constructs a new Kawase blur pass.
   *
   * @param {Object} [options] - The options.
   * @param {KernelSize} [options.kernelSize=KernelSize.MEDIUM] - The blur kernel size.
   * @param {Number} [options.resolutionScale=0.5] - The resolution scale.
   * @param {Number} [options.resolutionX=Resolution.AUTO_SIZE] - The horizontal resolution.
   * @param {Number} [options.resolutionY=Resolution.AUTO_SIZE] - The vertical resolution.
   * @param {Number} [options.width=Resolution.AUTO_SIZE] - Deprecated. Use resolutionX instead.
   * @param {Number} [options.height=Resolution.AUTO_SIZE] - Deprecated. Use resolutionY instead.
   */
  constructor({
    kernelSize = KernelSize.MEDIUM,
    resolutionScale = 0.5,
    width = Resolution.AUTO_SIZE,
    height = Resolution.AUTO_SIZE,
    resolutionX = width,
    resolutionY = height
  } = {}) {
    super("KawaseBlurPass");
    this.renderTargetA = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.renderTargetA.texture.name = "Blur.Target.A";
    this.renderTargetB = this.renderTargetA.clone();
    this.renderTargetB.texture.name = "Blur.Target.B";
    const resolution = this.resolution = new Resolution(this, resolutionX, resolutionY, resolutionScale);
    resolution.addEventListener("change", (e) => this.setSize(resolution.baseWidth, resolution.baseHeight));
    this._blurMaterial = new KawaseBlurMaterial();
    this._blurMaterial.kernelSize = kernelSize;
    this.copyMaterial = new CopyMaterial();
  }
  /**
   * Returns the resolution settings.
   *
   * @deprecated Use resolution instead.
   * @return {Resolution} The resolution.
   */
  getResolution() {
    return this.resolution;
  }
  /**
   * The blur material.
   *
   * @type {KawaseBlurMaterial}
   */
  get blurMaterial() {
    return this._blurMaterial;
  }
  /**
   * The blur material.
   *
   * @type {KawaseBlurMaterial}
   * @protected
   */
  set blurMaterial(value) {
    this._blurMaterial = value;
  }
  /**
   * Indicates whether dithering is enabled.
   *
   * @type {Boolean}
   * @deprecated Use copyMaterial.dithering instead.
   */
  get dithering() {
    return this.copyMaterial.dithering;
  }
  set dithering(value) {
    this.copyMaterial.dithering = value;
  }
  /**
   * The kernel size.
   *
   * @type {KernelSize}
   * @deprecated Use blurMaterial.kernelSize instead.
   */
  get kernelSize() {
    return this.blurMaterial.kernelSize;
  }
  set kernelSize(value) {
    this.blurMaterial.kernelSize = value;
  }
  /**
   * The current width of the internal render targets.
   *
   * @type {Number}
   * @deprecated Use resolution.width instead.
   */
  get width() {
    return this.resolution.width;
  }
  /**
   * Sets the render width.
   *
   * @type {Number}
   * @deprecated Use resolution.preferredWidth instead.
   */
  set width(value) {
    this.resolution.preferredWidth = value;
  }
  /**
   * The current height of the internal render targets.
   *
   * @type {Number}
   * @deprecated Use resolution.height instead.
   */
  get height() {
    return this.resolution.height;
  }
  /**
   * Sets the render height.
   *
   * @type {Number}
   * @deprecated Use resolution.preferredHeight instead.
   */
  set height(value) {
    this.resolution.preferredHeight = value;
  }
  /**
   * The current blur scale.
   *
   * @type {Number}
   * @deprecated Use blurMaterial.scale instead.
   */
  get scale() {
    return this.blurMaterial.scale;
  }
  set scale(value) {
    this.blurMaterial.scale = value;
  }
  /**
   * Returns the current blur scale.
   *
   * @deprecated Use blurMaterial.scale instead.
   * @return {Number} The scale.
   */
  getScale() {
    return this.blurMaterial.scale;
  }
  /**
   * Sets the blur scale.
   *
   * @deprecated Use blurMaterial.scale instead.
   * @param {Number} value - The scale.
   */
  setScale(value) {
    this.blurMaterial.scale = value;
  }
  /**
   * Returns the kernel size.
   *
   * @deprecated Use blurMaterial.kernelSize instead.
   * @return {KernelSize} The kernel size.
   */
  getKernelSize() {
    return this.kernelSize;
  }
  /**
   * Sets the kernel size.
   *
   * Larger kernels require more processing power but scale well with larger render resolutions.
   *
   * @deprecated Use blurMaterial.kernelSize instead.
   * @param {KernelSize} value - The kernel size.
   */
  setKernelSize(value) {
    this.kernelSize = value;
  }
  /**
   * Returns the current resolution scale.
   *
   * @return {Number} The resolution scale.
   * @deprecated Use resolution instead.
   */
  getResolutionScale() {
    return this.resolution.scale;
  }
  /**
   * Sets the resolution scale.
   *
   * @param {Number} scale - The new resolution scale.
   * @deprecated Use resolution instead.
   */
  setResolutionScale(scale) {
    this.resolution.scale = scale;
  }
  /**
   * Renders the blur.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    const scene = this.scene;
    const camera = this.camera;
    const renderTargetA = this.renderTargetA;
    const renderTargetB = this.renderTargetB;
    const material = this.blurMaterial;
    const kernelSequence = material.kernelSequence;
    let previousBuffer = inputBuffer;
    this.fullscreenMaterial = material;
    for (let i = 0, l = kernelSequence.length; i < l; ++i) {
      const buffer = (i & 1) === 0 ? renderTargetA : renderTargetB;
      material.kernel = kernelSequence[i];
      material.inputBuffer = previousBuffer.texture;
      renderer.setRenderTarget(buffer);
      renderer.render(scene, camera);
      previousBuffer = buffer;
    }
    this.fullscreenMaterial = this.copyMaterial;
    this.copyMaterial.inputBuffer = previousBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(scene, camera);
  }
  /**
   * Updates the size of this pass.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    const resolution = this.resolution;
    resolution.setBaseSize(width, height);
    const w2 = resolution.width, h = resolution.height;
    this.renderTargetA.setSize(w2, h);
    this.renderTargetB.setSize(w2, h);
    this.blurMaterial.setSize(width, height);
  }
  /**
   * Performs initialization tasks.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel or not.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
    if (frameBufferType !== void 0) {
      this.renderTargetA.texture.type = frameBufferType;
      this.renderTargetB.texture.type = frameBufferType;
      if (frameBufferType !== UnsignedByteType) {
        this.blurMaterial.defines.FRAMEBUFFER_PRECISION_HIGH = "1";
        this.copyMaterial.defines.FRAMEBUFFER_PRECISION_HIGH = "1";
      } else if (renderer !== null && renderer.outputColorSpace === SRGBColorSpace) {
        this.renderTargetA.texture.colorSpace = SRGBColorSpace;
        this.renderTargetB.texture.colorSpace = SRGBColorSpace;
      }
    }
  }
  /**
   * An auto sizing flag.
   *
   * @type {Number}
   * @deprecated Use {@link Resolution.AUTO_SIZE} instead.
   */
  static get AUTO_SIZE() {
    return Resolution.AUTO_SIZE;
  }
};
var luminance_default = `#include <common>
#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#ifdef RANGE
uniform vec2 range;
#elif defined(THRESHOLD)
uniform float threshold;uniform float smoothing;
#endif
varying vec2 vUv;void main(){vec4 texel=texture2D(inputBuffer,vUv);float l=luminance(texel.rgb);float mask=1.0;
#ifdef RANGE
float low=step(range.x,l);float high=step(l,range.y);mask=low*high;
#elif defined(THRESHOLD)
mask=smoothstep(threshold,threshold+smoothing,l);
#endif
#ifdef COLOR
gl_FragColor=texel*mask;
#else
gl_FragColor=vec4(l*mask);
#endif
}`;
var LuminanceMaterial = class extends ShaderMaterial {
  /**
   * Constructs a new luminance material.
   *
   * @param {Boolean} [colorOutput=false] - Defines whether the shader should output colors scaled with their luminance value.
   * @param {Vector2} [luminanceRange] - If provided, the shader will mask out texels that aren't in the specified luminance range.
   */
  constructor(colorOutput = false, luminanceRange = null) {
    super({
      name: "LuminanceMaterial",
      defines: {
        THREE_REVISION: REVISION.replace(/\D+/g, "")
      },
      uniforms: {
        inputBuffer: new Uniform(null),
        threshold: new Uniform(0),
        smoothing: new Uniform(1),
        range: new Uniform(null)
      },
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fragmentShader: luminance_default,
      vertexShader: common_default
    });
    this.colorOutput = colorOutput;
    this.luminanceRange = luminanceRange;
  }
  /**
   * The input buffer.
   *
   * @type {Texture}
   */
  set inputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * Sets the input buffer.
   *
   * @deprecated Use inputBuffer instead.
   * @param {Texture} value - The input buffer.
   */
  setInputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * The luminance threshold.
   *
   * @type {Number}
   */
  get threshold() {
    return this.uniforms.threshold.value;
  }
  set threshold(value) {
    if (this.smoothing > 0 || value > 0) {
      this.defines.THRESHOLD = "1";
    } else {
      delete this.defines.THRESHOLD;
    }
    this.uniforms.threshold.value = value;
  }
  /**
   * Returns the luminance threshold.
   *
   * @deprecated Use threshold instead.
   * @return {Number} The threshold.
   */
  getThreshold() {
    return this.threshold;
  }
  /**
   * Sets the luminance threshold.
   *
   * @deprecated Use threshold instead.
   * @param {Number} value - The threshold.
   */
  setThreshold(value) {
    this.threshold = value;
  }
  /**
   * The luminance threshold smoothing.
   *
   * @type {Number}
   */
  get smoothing() {
    return this.uniforms.smoothing.value;
  }
  set smoothing(value) {
    if (this.threshold > 0 || value > 0) {
      this.defines.THRESHOLD = "1";
    } else {
      delete this.defines.THRESHOLD;
    }
    this.uniforms.smoothing.value = value;
  }
  /**
   * Returns the luminance threshold smoothing factor.
   *
   * @deprecated Use smoothing instead.
   * @return {Number} The smoothing factor.
   */
  getSmoothingFactor() {
    return this.smoothing;
  }
  /**
   * Sets the luminance threshold smoothing factor.
   *
   * @deprecated Use smoothing instead.
   * @param {Number} value - The smoothing factor.
   */
  setSmoothingFactor(value) {
    this.smoothing = value;
  }
  /**
   * Indicates whether the luminance threshold is enabled.
   *
   * @type {Boolean}
   * @deprecated Adjust the threshold or smoothing factor instead.
   */
  get useThreshold() {
    return this.threshold > 0 || this.smoothing > 0;
  }
  set useThreshold(value) {
  }
  /**
   * Indicates whether color output is enabled.
   *
   * @type {Boolean}
   */
  get colorOutput() {
    return this.defines.COLOR !== void 0;
  }
  set colorOutput(value) {
    if (value) {
      this.defines.COLOR = "1";
    } else {
      delete this.defines.COLOR;
    }
    this.needsUpdate = true;
  }
  /**
   * Indicates whether color output is enabled.
   *
   * @deprecated Use colorOutput instead.
   * @return {Boolean} Whether color output is enabled.
   */
  isColorOutputEnabled(value) {
    return this.colorOutput;
  }
  /**
   * Enables or disables color output.
   *
   * @deprecated Use colorOutput instead.
   * @param {Boolean} value - Whether color output should be enabled.
   */
  setColorOutputEnabled(value) {
    this.colorOutput = value;
  }
  /**
   * Indicates whether luminance masking is enabled.
   *
   * @type {Boolean}
   * @deprecated
   */
  get useRange() {
    return this.luminanceRange !== null;
  }
  set useRange(value) {
    this.luminanceRange = null;
  }
  /**
   * The luminance range. Set to null to disable.
   *
   * @type {Boolean}
   */
  get luminanceRange() {
    return this.uniforms.range.value;
  }
  set luminanceRange(value) {
    if (value !== null) {
      this.defines.RANGE = "1";
    } else {
      delete this.defines.RANGE;
    }
    this.uniforms.range.value = value;
    this.needsUpdate = true;
  }
  /**
   * Returns the current luminance range.
   *
   * @deprecated Use luminanceRange instead.
   * @return {Vector2} The luminance range.
   */
  getLuminanceRange() {
    return this.luminanceRange;
  }
  /**
   * Sets a luminance range. Set to null to disable.
   *
   * @deprecated Use luminanceRange instead.
   * @param {Vector2} value - The luminance range.
   */
  setLuminanceRange(value) {
    this.luminanceRange = value;
  }
};
var LuminancePass = class extends Pass {
  /**
   * Constructs a new luminance pass.
   *
   * @param {Object} [options] - The options. See {@link LuminanceMaterial} for additional options.
   * @param {WebGLRenderTarget} [options.renderTarget] - A custom render target.
   * @param {Number} [options.resolutionScale=1.0] - The resolution scale.
   * @param {Number} [options.resolutionX=Resolution.AUTO_SIZE] - The horizontal resolution.
   * @param {Number} [options.resolutionY=Resolution.AUTO_SIZE] - The vertical resolution.
   * @param {Number} [options.width=Resolution.AUTO_SIZE] - Deprecated. Use resolutionX instead.
   * @param {Number} [options.height=Resolution.AUTO_SIZE] - Deprecated. Use resolutionY instead.
   */
  constructor({
    renderTarget,
    luminanceRange,
    colorOutput,
    resolutionScale = 1,
    width = Resolution.AUTO_SIZE,
    height = Resolution.AUTO_SIZE,
    resolutionX = width,
    resolutionY = height
  } = {}) {
    super("LuminancePass");
    this.fullscreenMaterial = new LuminanceMaterial(colorOutput, luminanceRange);
    this.needsSwap = false;
    this.renderTarget = renderTarget;
    if (this.renderTarget === void 0) {
      this.renderTarget = new WebGLRenderTarget(1, 1, { depthBuffer: false });
      this.renderTarget.texture.name = "LuminancePass.Target";
    }
    const resolution = this.resolution = new Resolution(this, resolutionX, resolutionY, resolutionScale);
    resolution.addEventListener("change", (e) => this.setSize(resolution.baseWidth, resolution.baseHeight));
  }
  /**
   * The luminance texture.
   *
   * @type {Texture}
   */
  get texture() {
    return this.renderTarget.texture;
  }
  /**
   * Returns the luminance texture.
   *
   * @deprecated Use texture instead.
   * @return {Texture} The texture.
   */
  getTexture() {
    return this.renderTarget.texture;
  }
  /**
   * Returns the resolution settings.
   *
   * @deprecated Use resolution instead.
   * @return {Resolution} The resolution.
   */
  getResolution() {
    return this.resolution;
  }
  /**
   * Renders the luminance.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    const material = this.fullscreenMaterial;
    material.inputBuffer = inputBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : this.renderTarget);
    renderer.render(this.scene, this.camera);
  }
  /**
   * Updates the size of this pass.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    const resolution = this.resolution;
    resolution.setBaseSize(width, height);
    this.renderTarget.setSize(resolution.width, resolution.height);
  }
  /**
   * Performs initialization tasks.
   *
   * @param {WebGLRenderer} renderer - A renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
    if (frameBufferType !== void 0 && frameBufferType !== UnsignedByteType) {
      this.renderTarget.texture.type = frameBufferType;
      this.fullscreenMaterial.defines.FRAMEBUFFER_PRECISION_HIGH = "1";
    }
  }
};
var convolution_downsampling_default = `#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#define WEIGHT_INNER 0.125
#define WEIGHT_OUTER 0.05556
varying vec2 vUv;varying vec2 vUv00;varying vec2 vUv01;varying vec2 vUv02;varying vec2 vUv03;varying vec2 vUv04;varying vec2 vUv05;varying vec2 vUv06;varying vec2 vUv07;varying vec2 vUv08;varying vec2 vUv09;varying vec2 vUv10;varying vec2 vUv11;float clampToBorder(const in vec2 uv){return float(uv.s>=0.0&&uv.s<=1.0&&uv.t>=0.0&&uv.t<=1.0);}void main(){vec4 c=vec4(0.0);vec4 w=WEIGHT_INNER*vec4(clampToBorder(vUv00),clampToBorder(vUv01),clampToBorder(vUv02),clampToBorder(vUv03));c+=w.x*texture2D(inputBuffer,vUv00);c+=w.y*texture2D(inputBuffer,vUv01);c+=w.z*texture2D(inputBuffer,vUv02);c+=w.w*texture2D(inputBuffer,vUv03);w=WEIGHT_OUTER*vec4(clampToBorder(vUv04),clampToBorder(vUv05),clampToBorder(vUv06),clampToBorder(vUv07));c+=w.x*texture2D(inputBuffer,vUv04);c+=w.y*texture2D(inputBuffer,vUv05);c+=w.z*texture2D(inputBuffer,vUv06);c+=w.w*texture2D(inputBuffer,vUv07);w=WEIGHT_OUTER*vec4(clampToBorder(vUv08),clampToBorder(vUv09),clampToBorder(vUv10),clampToBorder(vUv11));c+=w.x*texture2D(inputBuffer,vUv08);c+=w.y*texture2D(inputBuffer,vUv09);c+=w.z*texture2D(inputBuffer,vUv10);c+=w.w*texture2D(inputBuffer,vUv11);c+=WEIGHT_OUTER*texture2D(inputBuffer,vUv);gl_FragColor=c;
#include <colorspace_fragment>
}`;
var convolution_downsampling_default2 = `uniform vec2 texelSize;varying vec2 vUv;varying vec2 vUv00;varying vec2 vUv01;varying vec2 vUv02;varying vec2 vUv03;varying vec2 vUv04;varying vec2 vUv05;varying vec2 vUv06;varying vec2 vUv07;varying vec2 vUv08;varying vec2 vUv09;varying vec2 vUv10;varying vec2 vUv11;void main(){vUv=position.xy*0.5+0.5;vUv00=vUv+texelSize*vec2(-1.0,1.0);vUv01=vUv+texelSize*vec2(1.0,1.0);vUv02=vUv+texelSize*vec2(-1.0,-1.0);vUv03=vUv+texelSize*vec2(1.0,-1.0);vUv04=vUv+texelSize*vec2(-2.0,2.0);vUv05=vUv+texelSize*vec2(0.0,2.0);vUv06=vUv+texelSize*vec2(2.0,2.0);vUv07=vUv+texelSize*vec2(-2.0,0.0);vUv08=vUv+texelSize*vec2(2.0,0.0);vUv09=vUv+texelSize*vec2(-2.0,-2.0);vUv10=vUv+texelSize*vec2(0.0,-2.0);vUv11=vUv+texelSize*vec2(2.0,-2.0);gl_Position=vec4(position.xy,1.0,1.0);}`;
var DownsamplingMaterial = class extends ShaderMaterial {
  /**
   * Constructs a new downsampling material.
   */
  constructor() {
    super({
      name: "DownsamplingMaterial",
      uniforms: {
        inputBuffer: new Uniform(null),
        texelSize: new Uniform(new Vector2())
      },
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fragmentShader: convolution_downsampling_default,
      vertexShader: convolution_downsampling_default2
    });
  }
  /**
   * The input buffer.
   *
   * @type {Texture}
   */
  set inputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * Sets the size of this object.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    this.uniforms.texelSize.value.set(1 / width, 1 / height);
  }
};
var convolution_upsampling_default = `#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;uniform mediump sampler2D supportBuffer;
#else
uniform lowp sampler2D inputBuffer;uniform lowp sampler2D supportBuffer;
#endif
uniform float radius;varying vec2 vUv;varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;varying vec2 vUv4;varying vec2 vUv5;varying vec2 vUv6;varying vec2 vUv7;void main(){vec4 c=vec4(0.0);c+=texture2D(inputBuffer,vUv0)*0.0625;c+=texture2D(inputBuffer,vUv1)*0.125;c+=texture2D(inputBuffer,vUv2)*0.0625;c+=texture2D(inputBuffer,vUv3)*0.125;c+=texture2D(inputBuffer,vUv)*0.25;c+=texture2D(inputBuffer,vUv4)*0.125;c+=texture2D(inputBuffer,vUv5)*0.0625;c+=texture2D(inputBuffer,vUv6)*0.125;c+=texture2D(inputBuffer,vUv7)*0.0625;vec4 baseColor=texture2D(supportBuffer,vUv);gl_FragColor=mix(baseColor,c,radius);
#include <colorspace_fragment>
}`;
var convolution_upsampling_default2 = `uniform vec2 texelSize;varying vec2 vUv;varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;varying vec2 vUv4;varying vec2 vUv5;varying vec2 vUv6;varying vec2 vUv7;void main(){vUv=position.xy*0.5+0.5;vUv0=vUv+texelSize*vec2(-1.0,1.0);vUv1=vUv+texelSize*vec2(0.0,1.0);vUv2=vUv+texelSize*vec2(1.0,1.0);vUv3=vUv+texelSize*vec2(-1.0,0.0);vUv4=vUv+texelSize*vec2(1.0,0.0);vUv5=vUv+texelSize*vec2(-1.0,-1.0);vUv6=vUv+texelSize*vec2(0.0,-1.0);vUv7=vUv+texelSize*vec2(1.0,-1.0);gl_Position=vec4(position.xy,1.0,1.0);}`;
var UpsamplingMaterial = class extends ShaderMaterial {
  /**
   * Constructs a new upsampling material.
   */
  constructor() {
    super({
      name: "UpsamplingMaterial",
      uniforms: {
        inputBuffer: new Uniform(null),
        supportBuffer: new Uniform(null),
        texelSize: new Uniform(new Vector2()),
        radius: new Uniform(0.85)
      },
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fragmentShader: convolution_upsampling_default,
      vertexShader: convolution_upsampling_default2
    });
  }
  /**
   * The input buffer.
   *
   * @type {Texture}
   */
  set inputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * A support buffer.
   *
   * @type {Texture}
   */
  set supportBuffer(value) {
    this.uniforms.supportBuffer.value = value;
  }
  /**
   * The blur radius.
   *
   * @type {Number}
   */
  get radius() {
    return this.uniforms.radius.value;
  }
  set radius(value) {
    this.uniforms.radius.value = value;
  }
  /**
   * Sets the size of this object.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    this.uniforms.texelSize.value.set(1 / width, 1 / height);
  }
};
var MipmapBlurPass = class extends Pass {
  /**
   * Constructs a new mipmap blur pass.
   *
   * @param {Object} [options] - The options.
   */
  constructor() {
    super("MipmapBlurPass");
    this.needsSwap = false;
    this.renderTarget = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.renderTarget.texture.name = "Upsampling.Mipmap0";
    this.downsamplingMipmaps = [];
    this.upsamplingMipmaps = [];
    this.downsamplingMaterial = new DownsamplingMaterial();
    this.upsamplingMaterial = new UpsamplingMaterial();
    this.resolution = new Vector2();
  }
  /**
   * A texture that contains the blurred result.
   *
   * @type {Texture}
   */
  get texture() {
    return this.renderTarget.texture;
  }
  /**
   * The MIP levels. Default is 8.
   *
   * @type {Number}
   */
  get levels() {
    return this.downsamplingMipmaps.length;
  }
  set levels(value) {
    if (this.levels !== value) {
      const renderTarget = this.renderTarget;
      this.dispose();
      this.downsamplingMipmaps = [];
      this.upsamplingMipmaps = [];
      for (let i = 0; i < value; ++i) {
        const mipmap = renderTarget.clone();
        mipmap.texture.name = "Downsampling.Mipmap" + i;
        this.downsamplingMipmaps.push(mipmap);
      }
      this.upsamplingMipmaps.push(renderTarget);
      for (let i = 1, l = value - 1; i < l; ++i) {
        const mipmap = renderTarget.clone();
        mipmap.texture.name = "Upsampling.Mipmap" + i;
        this.upsamplingMipmaps.push(mipmap);
      }
      this.setSize(this.resolution.x, this.resolution.y);
    }
  }
  /**
   * The blur radius.
   *
   * @type {Number}
   */
  get radius() {
    return this.upsamplingMaterial.radius;
  }
  set radius(value) {
    this.upsamplingMaterial.radius = value;
  }
  /**
   * Renders the blur.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    const { scene, camera } = this;
    const { downsamplingMaterial, upsamplingMaterial } = this;
    const { downsamplingMipmaps, upsamplingMipmaps } = this;
    let previousBuffer = inputBuffer;
    this.fullscreenMaterial = downsamplingMaterial;
    for (let i = 0, l = downsamplingMipmaps.length; i < l; ++i) {
      const mipmap = downsamplingMipmaps[i];
      downsamplingMaterial.setSize(previousBuffer.width, previousBuffer.height);
      downsamplingMaterial.inputBuffer = previousBuffer.texture;
      renderer.setRenderTarget(mipmap);
      renderer.render(scene, camera);
      previousBuffer = mipmap;
    }
    this.fullscreenMaterial = upsamplingMaterial;
    for (let i = upsamplingMipmaps.length - 1; i >= 0; --i) {
      const mipmap = upsamplingMipmaps[i];
      upsamplingMaterial.setSize(previousBuffer.width, previousBuffer.height);
      upsamplingMaterial.inputBuffer = previousBuffer.texture;
      upsamplingMaterial.supportBuffer = downsamplingMipmaps[i].texture;
      renderer.setRenderTarget(mipmap);
      renderer.render(scene, camera);
      previousBuffer = mipmap;
    }
  }
  /**
   * Updates the size of this pass.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    const resolution = this.resolution;
    resolution.set(width, height);
    let w2 = resolution.width, h = resolution.height;
    for (let i = 0, l = this.downsamplingMipmaps.length; i < l; ++i) {
      w2 = Math.round(w2 * 0.5);
      h = Math.round(h * 0.5);
      this.downsamplingMipmaps[i].setSize(w2, h);
      if (i < this.upsamplingMipmaps.length) {
        this.upsamplingMipmaps[i].setSize(w2, h);
      }
    }
  }
  /**
   * Performs initialization tasks.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel or not.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
    if (frameBufferType !== void 0) {
      const mipmaps = this.downsamplingMipmaps.concat(this.upsamplingMipmaps);
      for (const mipmap of mipmaps) {
        mipmap.texture.type = frameBufferType;
      }
      if (frameBufferType !== UnsignedByteType) {
        this.downsamplingMaterial.defines.FRAMEBUFFER_PRECISION_HIGH = "1";
        this.upsamplingMaterial.defines.FRAMEBUFFER_PRECISION_HIGH = "1";
      } else if (renderer !== null && renderer.outputColorSpace === SRGBColorSpace) {
        for (const mipmap of mipmaps) {
          mipmap.texture.colorSpace = SRGBColorSpace;
        }
      }
    }
  }
  /**
   * Deletes internal render targets and textures.
   */
  dispose() {
    super.dispose();
    for (const mipmap of this.downsamplingMipmaps.concat(this.upsamplingMipmaps)) {
      mipmap.dispose();
    }
  }
};
var bloom_default = `#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D map;
#else
uniform lowp sampler2D map;
#endif
uniform float intensity;void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){outputColor=texture2D(map,uv)*intensity;}`;
var BloomEffect = class extends Effect {
  /**
   * Constructs a new bloom effect.
   *
   * @param {Object} [options] - The options.
   * @param {BlendFunction} [options.blendFunction=BlendFunction.SCREEN] - The blend function of this effect.
   * @param {Number} [options.luminanceThreshold=1.0] - The luminance threshold. Raise this value to mask out darker elements in the scene.
   * @param {Number} [options.luminanceSmoothing=0.03] - Controls the smoothness of the luminance threshold.
   * @param {Boolean} [options.mipmapBlur=true] - Enables or disables mipmap blur.
   * @param {Number} [options.intensity=1.0] - The bloom intensity.
   * @param {Number} [options.radius=0.85] - The blur radius. Only applies to mipmap blur.
   * @param {Number} [options.levels=8] - The amount of MIP levels. Only applies to mipmap blur.
   * @param {KernelSize} [options.kernelSize=KernelSize.LARGE] - Deprecated. Use mipmapBlur instead.
   * @param {Number} [options.resolutionScale=0.5] - Deprecated. Use mipmapBlur instead.
   * @param {Number} [options.resolutionX=Resolution.AUTO_SIZE] - Deprecated. Use mipmapBlur instead.
   * @param {Number} [options.resolutionY=Resolution.AUTO_SIZE] - Deprecated. Use mipmapBlur instead.
   * @param {Number} [options.width=Resolution.AUTO_SIZE] - Deprecated. Use mipmapBlur instead.
   * @param {Number} [options.height=Resolution.AUTO_SIZE] - Deprecated. Use mipmapBlur instead.
   */
  constructor({
    blendFunction = BlendFunction.SCREEN,
    luminanceThreshold = 1,
    luminanceSmoothing = 0.03,
    mipmapBlur = true,
    intensity = 1,
    radius = 0.85,
    levels = 8,
    kernelSize = KernelSize.LARGE,
    resolutionScale = 0.5,
    width = Resolution.AUTO_SIZE,
    height = Resolution.AUTO_SIZE,
    resolutionX = width,
    resolutionY = height
  } = {}) {
    super("BloomEffect", bloom_default, {
      blendFunction,
      uniforms: /* @__PURE__ */ new Map([
        ["map", new Uniform(null)],
        ["intensity", new Uniform(intensity)]
      ])
    });
    this.renderTarget = new WebGLRenderTarget(1, 1, { depthBuffer: false });
    this.renderTarget.texture.name = "Bloom.Target";
    this.blurPass = new KawaseBlurPass({ kernelSize });
    this.luminancePass = new LuminancePass({ colorOutput: true });
    this.luminanceMaterial.threshold = luminanceThreshold;
    this.luminanceMaterial.smoothing = luminanceSmoothing;
    this.mipmapBlurPass = new MipmapBlurPass();
    this.mipmapBlurPass.enabled = mipmapBlur;
    this.mipmapBlurPass.radius = radius;
    this.mipmapBlurPass.levels = levels;
    this.uniforms.get("map").value = mipmapBlur ? this.mipmapBlurPass.texture : this.renderTarget.texture;
    const resolution = this.resolution = new Resolution(this, resolutionX, resolutionY, resolutionScale);
    resolution.addEventListener("change", (e) => this.setSize(resolution.baseWidth, resolution.baseHeight));
  }
  /**
   * A texture that contains the intermediate result of this effect.
   *
   * @type {Texture}
   */
  get texture() {
    return this.mipmapBlurPass.enabled ? this.mipmapBlurPass.texture : this.renderTarget.texture;
  }
  /**
   * Returns the generated bloom texture.
   *
   * @deprecated Use texture instead.
   * @return {Texture} The texture.
   */
  getTexture() {
    return this.texture;
  }
  /**
   * Returns the resolution settings.
   *
   * @deprecated Use resolution instead.
   * @return {Resolution} The resolution.
   */
  getResolution() {
    return this.resolution;
  }
  /**
   * Returns the blur pass.
   *
   * @deprecated
   * @return {KawaseBlurPass} The blur pass.
   */
  getBlurPass() {
    return this.blurPass;
  }
  /**
   * Returns the luminance pass.
   *
   * @deprecated Use luminancePass instead.
   * @return {LuminancePass} The luminance pass.
   */
  getLuminancePass() {
    return this.luminancePass;
  }
  /**
   * The luminance material.
   *
   * @type {LuminanceMaterial}
   */
  get luminanceMaterial() {
    return this.luminancePass.fullscreenMaterial;
  }
  /**
   * Returns the luminance material.
   *
   * @deprecated Use luminanceMaterial instead.
   * @return {LuminanceMaterial} The material.
   */
  getLuminanceMaterial() {
    return this.luminancePass.fullscreenMaterial;
  }
  /**
   * The current width of the internal render targets.
   *
   * @type {Number}
   * @deprecated
   */
  get width() {
    return this.resolution.width;
  }
  set width(value) {
    this.resolution.preferredWidth = value;
  }
  /**
   * The current height of the internal render targets.
   *
   * @type {Number}
   * @deprecated
   */
  get height() {
    return this.resolution.height;
  }
  set height(value) {
    this.resolution.preferredHeight = value;
  }
  /**
   * Indicates whether dithering is enabled.
   *
   * @type {Boolean}
   * @deprecated Use EffectPass.dithering instead.
   */
  get dithering() {
    return this.blurPass.dithering;
  }
  set dithering(value) {
    this.blurPass.dithering = value;
  }
  /**
   * The blur kernel size.
   *
   * @type {KernelSize}
   * @deprecated
   */
  get kernelSize() {
    return this.blurPass.kernelSize;
  }
  set kernelSize(value) {
    this.blurPass.kernelSize = value;
  }
  /**
   * @type {Number}
   * @deprecated
   */
  get distinction() {
    console.warn(this.name, "distinction was removed");
    return 1;
  }
  set distinction(value) {
    console.warn(this.name, "distinction was removed");
  }
  /**
   * The bloom intensity.
   *
   * @type {Number}
   */
  get intensity() {
    return this.uniforms.get("intensity").value;
  }
  set intensity(value) {
    this.uniforms.get("intensity").value = value;
  }
  /**
   * The bloom intensity.
   *
   * @deprecated Use intensity instead.
   * @return {Number} The intensity.
   */
  getIntensity() {
    return this.intensity;
  }
  /**
   * Sets the bloom intensity.
   *
   * @deprecated Use intensity instead.
   * @param {Number} value - The intensity.
   */
  setIntensity(value) {
    this.intensity = value;
  }
  /**
   * Returns the current resolution scale.
   *
   * @return {Number} The resolution scale.
   * @deprecated
   */
  getResolutionScale() {
    return this.resolution.scale;
  }
  /**
   * Sets the resolution scale.
   *
   * @param {Number} scale - The new resolution scale.
   * @deprecated
   */
  setResolutionScale(scale) {
    this.resolution.scale = scale;
  }
  /**
   * Updates this effect.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   */
  update(renderer, inputBuffer, deltaTime) {
    const renderTarget = this.renderTarget;
    const luminancePass = this.luminancePass;
    if (luminancePass.enabled) {
      luminancePass.render(renderer, inputBuffer);
      if (this.mipmapBlurPass.enabled) {
        this.mipmapBlurPass.render(renderer, luminancePass.renderTarget);
      } else {
        this.blurPass.render(renderer, luminancePass.renderTarget, renderTarget);
      }
    } else {
      if (this.mipmapBlurPass.enabled) {
        this.mipmapBlurPass.render(renderer, inputBuffer);
      } else {
        this.blurPass.render(renderer, inputBuffer, renderTarget);
      }
    }
  }
  /**
   * Updates the size of internal render targets.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    const resolution = this.resolution;
    resolution.setBaseSize(width, height);
    this.renderTarget.setSize(resolution.width, resolution.height);
    this.blurPass.resolution.copy(resolution);
    this.luminancePass.setSize(width, height);
    this.mipmapBlurPass.setSize(width, height);
  }
  /**
   * Performs initialization tasks.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel or not.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
    this.blurPass.initialize(renderer, alpha, frameBufferType);
    this.luminancePass.initialize(renderer, alpha, frameBufferType);
    this.mipmapBlurPass.initialize(renderer, alpha, frameBufferType);
    if (frameBufferType !== void 0) {
      this.renderTarget.texture.type = frameBufferType;
      if (renderer !== null && renderer.outputColorSpace === SRGBColorSpace) {
        this.renderTarget.texture.colorSpace = SRGBColorSpace;
      }
    }
  }
};
var RenderPass = class extends Pass {
  /**
   * Constructs a new render pass.
   *
   * @param {Scene} scene - The scene to render.
   * @param {Camera} camera - The camera to use to render the scene.
   * @param {Material} [overrideMaterial=null] - An override material.
   */
  constructor(scene, camera, overrideMaterial = null) {
    super("RenderPass", scene, camera);
    this.needsSwap = false;
    this.needsDepthBlit = true;
    this.clearPass = new ClearPass();
    this.overrideMaterialManager = overrideMaterial === null ? null : new OverrideMaterialManager(overrideMaterial);
    this.ignoreBackground = false;
    this.skipShadowMapUpdate = false;
    this.selection = null;
  }
  set mainScene(value) {
    this.scene = value;
  }
  set mainCamera(value) {
    this.camera = value;
  }
  get renderToScreen() {
    return super.renderToScreen;
  }
  set renderToScreen(value) {
    super.renderToScreen = value;
    this.clearPass.renderToScreen = value;
  }
  /**
   * The current override material.
   *
   * @type {Material}
   */
  get overrideMaterial() {
    const manager = this.overrideMaterialManager;
    return manager !== null ? manager.material : null;
  }
  set overrideMaterial(value) {
    const manager = this.overrideMaterialManager;
    if (value !== null) {
      if (manager !== null) {
        manager.setMaterial(value);
      } else {
        this.overrideMaterialManager = new OverrideMaterialManager(value);
      }
    } else if (manager !== null) {
      manager.dispose();
      this.overrideMaterialManager = null;
    }
  }
  /**
   * Returns the current override material.
   *
   * @deprecated Use overrideMaterial instead.
   * @return {Material} The material.
   */
  getOverrideMaterial() {
    return this.overrideMaterial;
  }
  /**
   * Sets the override material.
   *
   * @deprecated Use overrideMaterial instead.
   * @return {Material} value - The material.
   */
  setOverrideMaterial(value) {
    this.overrideMaterial = value;
  }
  /**
   * Indicates whether the target buffer should be cleared before rendering.
   *
   * @type {Boolean}
   * @deprecated Use clearPass.enabled instead.
   */
  get clear() {
    return this.clearPass.enabled;
  }
  set clear(value) {
    this.clearPass.enabled = value;
  }
  /**
   * Returns the selection. Default is `null` (no restriction).
   *
   * @deprecated Use selection instead.
   * @return {Selection} The selection.
   */
  getSelection() {
    return this.selection;
  }
  /**
   * Sets the selection. Set to `null` to disable.
   *
   * @deprecated Use selection instead.
   * @param {Selection} value - The selection.
   */
  setSelection(value) {
    this.selection = value;
  }
  /**
   * Indicates whether the scene background is disabled.
   *
   * @deprecated Use ignoreBackground instead.
   * @return {Boolean} Whether the scene background is disabled.
   */
  isBackgroundDisabled() {
    return this.ignoreBackground;
  }
  /**
   * Enables or disables the scene background.
   *
   * @deprecated Use ignoreBackground instead.
   * @param {Boolean} value - Whether the scene background should be disabled.
   */
  setBackgroundDisabled(value) {
    this.ignoreBackground = value;
  }
  /**
   * Indicates whether the shadow map auto update is disabled.
   *
   * @deprecated Use skipShadowMapUpdate instead.
   * @return {Boolean} Whether the shadow map update is disabled.
   */
  isShadowMapDisabled() {
    return this.skipShadowMapUpdate;
  }
  /**
   * Enables or disables the shadow map auto update.
   *
   * @deprecated Use skipShadowMapUpdate instead.
   * @param {Boolean} value - Whether the shadow map auto update should be disabled.
   */
  setShadowMapDisabled(value) {
    this.skipShadowMapUpdate = value;
  }
  /**
   * Returns the clear pass.
   *
   * @deprecated Use clearPass.enabled instead.
   * @return {ClearPass} The clear pass.
   */
  getClearPass() {
    return this.clearPass;
  }
  /**
   * Renders the scene.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    const scene = this.scene;
    const camera = this.camera;
    const selection = this.selection;
    const mask = camera.layers.mask;
    const background = scene.background;
    const shadowMapAutoUpdate = renderer.shadowMap.autoUpdate;
    const renderTarget = this.renderToScreen ? null : inputBuffer;
    if (selection !== null) {
      camera.layers.set(selection.getLayer());
    }
    if (this.skipShadowMapUpdate) {
      renderer.shadowMap.autoUpdate = false;
    }
    if (this.ignoreBackground || this.clearPass.overrideClearColor !== null) {
      scene.background = null;
    }
    if (this.clearPass.enabled) {
      this.clearPass.render(renderer, inputBuffer);
    }
    renderer.setRenderTarget(renderTarget);
    if (this.overrideMaterialManager !== null) {
      this.overrideMaterialManager.render(renderer, scene, camera);
    } else {
      renderer.render(scene, camera);
    }
    camera.layers.mask = mask;
    scene.background = background;
    renderer.shadowMap.autoUpdate = shadowMapAutoUpdate;
  }
};
var ToneMappingMode = {
  LINEAR: 0,
  REINHARD: 1,
  REINHARD2: 2,
  REINHARD2_ADAPTIVE: 3,
  UNCHARTED2: 4,
  OPTIMIZED_CINEON: 5,
  CINEON: 5,
  ACES_FILMIC: 6,
  AGX: 7,
  NEUTRAL: 8
};
var HALF_PI = Math.PI * 0.5;
var adaptive_luminance_default = `#include <packing>
#define packFloatToRGBA(v) packDepthToRGBA(v)
#define unpackRGBAToFloat(v) unpackRGBAToDepth(v)
uniform lowp sampler2D luminanceBuffer0;uniform lowp sampler2D luminanceBuffer1;uniform float minLuminance;uniform float deltaTime;uniform float tau;varying vec2 vUv;void main(){float l0=unpackRGBAToFloat(texture2D(luminanceBuffer0,vUv));
#if __VERSION__ < 300
float l1=texture2DLodEXT(luminanceBuffer1,vUv,MIP_LEVEL_1X1).r;
#else
float l1=textureLod(luminanceBuffer1,vUv,MIP_LEVEL_1X1).r;
#endif
l0=max(minLuminance,l0);l1=max(minLuminance,l1);float adaptedLum=l0+(l1-l0)*(1.0-exp(-deltaTime*tau));gl_FragColor=(adaptedLum==1.0)?vec4(1.0):packFloatToRGBA(adaptedLum);}`;
var AdaptiveLuminanceMaterial = class extends ShaderMaterial {
  /**
   * Constructs a new adaptive luminance material.
   */
  constructor() {
    super({
      name: "AdaptiveLuminanceMaterial",
      defines: {
        MIP_LEVEL_1X1: "0.0"
      },
      uniforms: {
        luminanceBuffer0: new Uniform(null),
        luminanceBuffer1: new Uniform(null),
        minLuminance: new Uniform(0.01),
        deltaTime: new Uniform(0),
        tau: new Uniform(1)
      },
      extensions: {
        shaderTextureLOD: true
      },
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fragmentShader: adaptive_luminance_default,
      vertexShader: common_default
    });
  }
  /**
   * The primary luminance buffer that contains the downsampled average luminance.
   *
   * @type {Texture}
   */
  set luminanceBuffer0(value) {
    this.uniforms.luminanceBuffer0.value = value;
  }
  /**
   * Sets the primary luminance buffer that contains the downsampled average luminance.
   *
   * @deprecated Use luminanceBuffer0 instead.
   * @param {Texture} value - The buffer.
   */
  setLuminanceBuffer0(value) {
    this.uniforms.luminanceBuffer0.value = value;
  }
  /**
   * The secondary luminance buffer.
   *
   * @type {Texture}
   */
  set luminanceBuffer1(value) {
    this.uniforms.luminanceBuffer1.value = value;
  }
  /**
   * Sets the secondary luminance buffer.
   *
   * @deprecated Use luminanceBuffer1 instead.
   * @param {Texture} value - The buffer.
   */
  setLuminanceBuffer1(value) {
    this.uniforms.luminanceBuffer1.value = value;
  }
  /**
   * The 1x1 mipmap level.
   *
   * This level is used to identify the smallest mipmap of the primary luminance buffer.
   *
   * @type {Number}
   */
  set mipLevel1x1(value) {
    this.defines.MIP_LEVEL_1X1 = value.toFixed(1);
    this.needsUpdate = true;
  }
  /**
   * Sets the 1x1 mipmap level.
   *
   * @deprecated Use mipLevel1x1 instead.
   * @param {Number} value - The level.
   */
  setMipLevel1x1(value) {
    this.mipLevel1x1 = value;
  }
  /**
   * The delta time.
   *
   * @type {Number}
   */
  set deltaTime(value) {
    this.uniforms.deltaTime.value = value;
  }
  /**
   * Sets the delta time.
   *
   * @deprecated Use deltaTime instead.
   * @param {Number} value - The delta time.
   */
  setDeltaTime(value) {
    this.uniforms.deltaTime.value = value;
  }
  /**
   * The lowest possible luminance value.
   *
   * @type {Number}
   */
  get minLuminance() {
    return this.uniforms.minLuminance.value;
  }
  set minLuminance(value) {
    this.uniforms.minLuminance.value = value;
  }
  /**
   * Returns the lowest possible luminance value.
   *
   * @deprecated Use minLuminance instead.
   * @return {Number} The minimum luminance.
   */
  getMinLuminance() {
    return this.uniforms.minLuminance.value;
  }
  /**
   * Sets the minimum luminance.
   *
   * @deprecated Use minLuminance instead.
   * @param {Number} value - The minimum luminance.
   */
  setMinLuminance(value) {
    this.uniforms.minLuminance.value = value;
  }
  /**
   * The luminance adaptation rate.
   *
   * @type {Number}
   */
  get adaptationRate() {
    return this.uniforms.tau.value;
  }
  set adaptationRate(value) {
    this.uniforms.tau.value = value;
  }
  /**
   * Returns the luminance adaptation rate.
   *
   * @deprecated Use adaptationRate instead.
   * @return {Number} The adaptation rate.
   */
  getAdaptationRate() {
    return this.uniforms.tau.value;
  }
  /**
   * Sets the luminance adaptation rate.
   *
   * @deprecated Use adaptationRate instead.
   * @param {Number} value - The adaptation rate.
   */
  setAdaptationRate(value) {
    this.uniforms.tau.value = value;
  }
};
var AdaptiveLuminancePass = class extends Pass {
  /**
   * Constructs a new adaptive luminance pass.
   *
   * @param {Texture} luminanceBuffer - A buffer that contains the current scene luminance.
   * @param {Object} [options] - The options.
   * @param {Number} [options.minLuminance=0.01] - The minimum luminance.
   * @param {Number} [options.adaptationRate=1.0] - The luminance adaptation rate.
   */
  constructor(luminanceBuffer, { minLuminance = 0.01, adaptationRate = 1 } = {}) {
    super("AdaptiveLuminancePass");
    this.fullscreenMaterial = new AdaptiveLuminanceMaterial();
    this.needsSwap = false;
    this.renderTargetPrevious = new WebGLRenderTarget(1, 1, {
      minFilter: NearestFilter,
      magFilter: NearestFilter,
      depthBuffer: false
    });
    this.renderTargetPrevious.texture.name = "Luminance.Previous";
    const material = this.fullscreenMaterial;
    material.luminanceBuffer0 = this.renderTargetPrevious.texture;
    material.luminanceBuffer1 = luminanceBuffer;
    material.minLuminance = minLuminance;
    material.adaptationRate = adaptationRate;
    this.renderTargetAdapted = this.renderTargetPrevious.clone();
    this.renderTargetAdapted.texture.name = "Luminance.Adapted";
    this.copyPass = new CopyPass(this.renderTargetPrevious, false);
  }
  /**
   * The adaptive luminance texture.
   *
   * @type {Texture}
   */
  get texture() {
    return this.renderTargetAdapted.texture;
  }
  /**
   * Returns the adaptive 1x1 luminance texture.
   *
   * @deprecated Use texture instead.
   * @return {Texture} The texture.
   */
  getTexture() {
    return this.renderTargetAdapted.texture;
  }
  /**
   * Sets the 1x1 mipmap level.
   *
   * This level is used to identify the smallest mipmap of the main luminance texture which contains the downsampled
   * average scene luminance.
   *
   * @type {Number}
   * @deprecated Use fullscreenMaterial.mipLevel1x1 instead.
   */
  set mipLevel1x1(value) {
    this.fullscreenMaterial.mipLevel1x1 = value;
  }
  /**
   * The luminance adaptation rate.
   *
   * @type {Number}
   * @deprecated Use fullscreenMaterial.adaptationRate instead.
   */
  get adaptationRate() {
    return this.fullscreenMaterial.adaptationRate;
  }
  /**
   * @type {Number}
   * @deprecated Use fullscreenMaterial.adaptationRate instead.
   */
  set adaptationRate(value) {
    this.fullscreenMaterial.adaptationRate = value;
  }
  /**
   * Renders the scene normals.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    this.fullscreenMaterial.deltaTime = deltaTime;
    renderer.setRenderTarget(this.renderToScreen ? null : this.renderTargetAdapted);
    renderer.render(this.scene, this.camera);
    this.copyPass.render(renderer, this.renderTargetAdapted);
  }
};
var tone_mapping_default = `#include <tonemapping_pars_fragment>
uniform float whitePoint;
#if TONE_MAPPING_MODE == 2 || TONE_MAPPING_MODE == 3
uniform float middleGrey;
#if TONE_MAPPING_MODE == 3
uniform lowp sampler2D luminanceBuffer;
#else
uniform float averageLuminance;
#endif
vec3 Reinhard2ToneMapping(vec3 color){color*=toneMappingExposure;float l=luminance(color);
#if TONE_MAPPING_MODE == 3
float lumAvg=unpackRGBAToFloat(texture2D(luminanceBuffer,vec2(0.5)));
#else
float lumAvg=averageLuminance;
#endif
float lumScaled=(l*middleGrey)/max(lumAvg,1e-6);float lumCompressed=lumScaled*(1.0+lumScaled/(whitePoint*whitePoint));lumCompressed/=(1.0+lumScaled);return clamp(lumCompressed*color,0.0,1.0);}
#elif TONE_MAPPING_MODE == 4
#define A 0.15
#define B 0.50
#define C 0.10
#define D 0.20
#define E 0.02
#define F 0.30
vec3 Uncharted2Helper(const in vec3 x){return((x*(A*x+C*B)+D*E)/(x*(A*x+B)+D*F))-E/F;}vec3 Uncharted2ToneMapping(vec3 color){color*=toneMappingExposure;return clamp(Uncharted2Helper(color)/Uncharted2Helper(vec3(whitePoint)),0.0,1.0);}
#endif
void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
#if TONE_MAPPING_MODE == 2 || TONE_MAPPING_MODE == 3
outputColor=vec4(Reinhard2ToneMapping(inputColor.rgb),inputColor.a);
#elif TONE_MAPPING_MODE == 4
outputColor=vec4(Uncharted2ToneMapping(inputColor.rgb),inputColor.a);
#else
outputColor=vec4(toneMapping(inputColor.rgb),inputColor.a);
#endif
}`;
var ToneMappingEffect = class extends Effect {
  /**
   * Constructs a new tone mapping effect.
   *
   * The additional parameters only affect the Reinhard2 operator.
   *
   * @param {Object} [options] - The options.
   * @param {BlendFunction} [options.blendFunction=BlendFunction.SRC] - The blend function of this effect.
   * @param {Boolean} [options.adaptive=false] - Deprecated. Use mode instead.
   * @param {ToneMappingMode} [options.mode=ToneMappingMode.AGX] - The tone mapping mode.
   * @param {Number} [options.resolution=256] - The resolution of the luminance texture. Must be a power of two.
   * @param {Number} [options.maxLuminance=4.0] - Deprecated. Same as whitePoint.
   * @param {Number} [options.whitePoint=4.0] - The white point.
   * @param {Number} [options.middleGrey=0.6] - The middle grey factor.
   * @param {Number} [options.minLuminance=0.01] - The minimum luminance. Prevents very high exposure in dark scenes.
   * @param {Number} [options.averageLuminance=1.0] - The average luminance. Used for the non-adaptive Reinhard operator.
   * @param {Number} [options.adaptationRate=1.0] - The luminance adaptation rate.
   */
  constructor({
    blendFunction = BlendFunction.SRC,
    adaptive = false,
    mode = adaptive ? ToneMappingMode.REINHARD2_ADAPTIVE : ToneMappingMode.AGX,
    resolution = 256,
    maxLuminance = 4,
    whitePoint = maxLuminance,
    middleGrey = 0.6,
    minLuminance = 0.01,
    averageLuminance = 1,
    adaptationRate = 1
  } = {}) {
    super("ToneMappingEffect", tone_mapping_default, {
      blendFunction,
      uniforms: /* @__PURE__ */ new Map([
        ["luminanceBuffer", new Uniform(null)],
        ["maxLuminance", new Uniform(maxLuminance)],
        // Unused
        ["whitePoint", new Uniform(whitePoint)],
        ["middleGrey", new Uniform(middleGrey)],
        ["averageLuminance", new Uniform(averageLuminance)]
      ])
    });
    this.renderTargetLuminance = new WebGLRenderTarget(1, 1, {
      minFilter: LinearMipmapLinearFilter,
      depthBuffer: false
    });
    this.renderTargetLuminance.texture.generateMipmaps = true;
    this.renderTargetLuminance.texture.name = "Luminance";
    this.luminancePass = new LuminancePass({
      renderTarget: this.renderTargetLuminance
    });
    this.adaptiveLuminancePass = new AdaptiveLuminancePass(this.luminancePass.texture, {
      minLuminance,
      adaptationRate
    });
    this.uniforms.get("luminanceBuffer").value = this.adaptiveLuminancePass.texture;
    this.resolution = resolution;
    this.mode = mode;
  }
  /**
   * The tone mapping mode.
   *
   * @type {ToneMappingMode}
   */
  get mode() {
    return Number(this.defines.get("TONE_MAPPING_MODE"));
  }
  set mode(value) {
    if (this.mode === value) {
      return;
    }
    const revision = REVISION.replace(/\D+/g, "");
    const cineonToneMapping = revision >= 168 ? "CineonToneMapping(texel)" : "OptimizedCineonToneMapping(texel)";
    this.defines.clear();
    this.defines.set("TONE_MAPPING_MODE", value.toFixed(0));
    switch (value) {
      case ToneMappingMode.LINEAR:
        this.defines.set("toneMapping(texel)", "LinearToneMapping(texel)");
        break;
      case ToneMappingMode.REINHARD:
        this.defines.set("toneMapping(texel)", "ReinhardToneMapping(texel)");
        break;
      case ToneMappingMode.CINEON:
      case ToneMappingMode.OPTIMIZED_CINEON:
        this.defines.set("toneMapping(texel)", cineonToneMapping);
        break;
      case ToneMappingMode.ACES_FILMIC:
        this.defines.set("toneMapping(texel)", "ACESFilmicToneMapping(texel)");
        break;
      case ToneMappingMode.AGX:
        this.defines.set("toneMapping(texel)", "AgXToneMapping(texel)");
        break;
      case ToneMappingMode.NEUTRAL:
        this.defines.set("toneMapping(texel)", "NeutralToneMapping(texel)");
        break;
      default:
        this.defines.set("toneMapping(texel)", "texel");
        break;
    }
    this.adaptiveLuminancePass.enabled = value === ToneMappingMode.REINHARD2_ADAPTIVE;
    this.setChanged();
  }
  /**
   * Returns the current tone mapping mode.
   *
   * @deprecated Use mode instead.
   * @return {ToneMappingMode} The tone mapping mode.
   */
  getMode() {
    return this.mode;
  }
  /**
   * Sets the tone mapping mode.
   *
   * @deprecated Use mode instead.
   * @param {ToneMappingMode} value - The tone mapping mode.
   */
  setMode(value) {
    this.mode = value;
  }
  /**
   * The white point. Default is `4.0`.
   *
   * Only applies to Reinhard2 (Modified & Adaptive).
   *
   * @type {Number}
   */
  get whitePoint() {
    return this.uniforms.get("whitePoint").value;
  }
  set whitePoint(value) {
    this.uniforms.get("whitePoint").value = value;
  }
  /**
   * The middle grey factor. Default is `0.6`.
   *
   * Only applies to Reinhard2 (Modified & Adaptive).
   *
   * @type {Number}
   */
  get middleGrey() {
    return this.uniforms.get("middleGrey").value;
  }
  set middleGrey(value) {
    this.uniforms.get("middleGrey").value = value;
  }
  /**
   * The average luminance.
   *
   * Only applies to Reinhard2 (Modified).
   *
   * @type {Number}
   */
  get averageLuminance() {
    return this.uniforms.get("averageLuminance").value;
  }
  set averageLuminance(value) {
    this.uniforms.get("averageLuminance").value = value;
  }
  /**
   * The adaptive luminance material.
   *
   * @type {AdaptiveLuminanceMaterial}
   */
  get adaptiveLuminanceMaterial() {
    return this.adaptiveLuminancePass.fullscreenMaterial;
  }
  /**
   * Returns the adaptive luminance material.
   *
   * @deprecated Use adaptiveLuminanceMaterial instead.
   * @return {AdaptiveLuminanceMaterial} The material.
   */
  getAdaptiveLuminanceMaterial() {
    return this.adaptiveLuminanceMaterial;
  }
  /**
   * The resolution of the luminance texture. Must be a power of two.
   *
   * @type {Number}
   */
  get resolution() {
    return this.luminancePass.resolution.width;
  }
  set resolution(value) {
    const exponent = Math.max(0, Math.ceil(Math.log2(value)));
    const size = Math.pow(2, exponent);
    this.luminancePass.resolution.setPreferredSize(size, size);
    this.adaptiveLuminanceMaterial.mipLevel1x1 = exponent;
  }
  /**
   * Returns the resolution of the luminance texture.
   *
   * @deprecated Use resolution instead.
   * @return {Number} The resolution.
   */
  getResolution() {
    return this.resolution;
  }
  /**
   * Sets the resolution of the luminance texture. Must be a power of two.
   *
   * @deprecated Use resolution instead.
   * @param {Number} value - The resolution.
   */
  setResolution(value) {
    this.resolution = value;
  }
  /**
   * Indicates whether this pass uses adaptive luminance.
   *
   * @type {Boolean}
   * @deprecated Use mode instead.
   */
  get adaptive() {
    return this.mode === ToneMappingMode.REINHARD2_ADAPTIVE;
  }
  set adaptive(value) {
    this.mode = value ? ToneMappingMode.REINHARD2_ADAPTIVE : ToneMappingMode.REINHARD2;
  }
  /**
   * The luminance adaptation rate.
   *
   * @type {Number}
   * @deprecated Use adaptiveLuminanceMaterial.adaptationRate instead.
   */
  get adaptationRate() {
    return this.adaptiveLuminanceMaterial.adaptationRate;
  }
  set adaptationRate(value) {
    this.adaptiveLuminanceMaterial.adaptationRate = value;
  }
  /**
   * @type {Number}
   * @deprecated
   */
  get distinction() {
    console.warn(this.name, "distinction was removed.");
    return 1;
  }
  set distinction(value) {
    console.warn(this.name, "distinction was removed.");
  }
  /**
   * Updates this effect.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   */
  update(renderer, inputBuffer, deltaTime) {
    if (this.adaptiveLuminancePass.enabled) {
      this.luminancePass.render(renderer, inputBuffer);
      this.adaptiveLuminancePass.render(renderer, null, null, deltaTime);
    }
  }
  /**
   * Performs initialization tasks.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel or not.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
    this.adaptiveLuminancePass.initialize(renderer, alpha, frameBufferType);
  }
};
var effect_default = `#include <common>
#include <packing>
#include <dithering_pars_fragment>
#define packFloatToRGBA(v) packDepthToRGBA(v)
#define unpackRGBAToFloat(v) unpackRGBAToDepth(v)
#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#if DEPTH_PACKING == 3201
uniform lowp sampler2D depthBuffer;
#elif defined(GL_FRAGMENT_PRECISION_HIGH)
uniform highp sampler2D depthBuffer;
#else
uniform mediump sampler2D depthBuffer;
#endif
uniform vec2 resolution;uniform vec2 texelSize;uniform float cameraNear;uniform float cameraFar;uniform float aspect;uniform float time;varying vec2 vUv;vec4 sRGBToLinear(const in vec4 value){return vec4(mix(pow(value.rgb*0.9478672986+vec3(0.0521327014),vec3(2.4)),value.rgb*0.0773993808,vec3(lessThanEqual(value.rgb,vec3(0.04045)))),value.a);}float readDepth(const in vec2 uv){
#if DEPTH_PACKING == 3201
float depth=unpackRGBAToDepth(texture2D(depthBuffer,uv));
#else
float depth=texture2D(depthBuffer,uv).r;
#endif
#if defined(USE_LOGARITHMIC_DEPTH_BUFFER) || defined(LOG_DEPTH)
float d=pow(2.0,depth*log2(cameraFar+1.0))-1.0;float a=cameraFar/(cameraFar-cameraNear);float b=cameraFar*cameraNear/(cameraNear-cameraFar);depth=a+b/d;
#elif defined(USE_REVERSED_DEPTH_BUFFER)
depth=1.0-depth;
#endif
return depth;}float getViewZ(const in float depth){
#ifdef PERSPECTIVE_CAMERA
return perspectiveDepthToViewZ(depth,cameraNear,cameraFar);
#else
return orthographicDepthToViewZ(depth,cameraNear,cameraFar);
#endif
}vec3 RGBToHCV(const in vec3 RGB){vec4 P=mix(vec4(RGB.bg,-1.0,2.0/3.0),vec4(RGB.gb,0.0,-1.0/3.0),step(RGB.b,RGB.g));vec4 Q=mix(vec4(P.xyw,RGB.r),vec4(RGB.r,P.yzx),step(P.x,RGB.r));float C=Q.x-min(Q.w,Q.y);float H=abs((Q.w-Q.y)/(6.0*C+EPSILON)+Q.z);return vec3(H,C,Q.x);}vec3 RGBToHSL(const in vec3 RGB){vec3 HCV=RGBToHCV(RGB);float L=HCV.z-HCV.y*0.5;float S=HCV.y/(1.0-abs(L*2.0-1.0)+EPSILON);return vec3(HCV.x,S,L);}vec3 HueToRGB(const in float H){float R=abs(H*6.0-3.0)-1.0;float G=2.0-abs(H*6.0-2.0);float B=2.0-abs(H*6.0-4.0);return clamp(vec3(R,G,B),0.0,1.0);}vec3 HSLToRGB(const in vec3 HSL){vec3 RGB=HueToRGB(HSL.x);float C=(1.0-abs(2.0*HSL.z-1.0))*HSL.y;return(RGB-0.5)*C+HSL.z;}FRAGMENT_HEAD void main(){FRAGMENT_MAIN_UV vec4 color0=texture2D(inputBuffer,UV);vec4 color1=vec4(0.0);FRAGMENT_MAIN_IMAGE color0.a=clamp(color0.a,0.0,1.0);gl_FragColor=color0;
#ifdef ENCODE_OUTPUT
#include <colorspace_fragment>
#endif
#include <dithering_fragment>
}`;
var effect_default2 = `uniform vec2 resolution;uniform vec2 texelSize;uniform float cameraNear;uniform float cameraFar;uniform float aspect;uniform float time;varying vec2 vUv;VERTEX_HEAD void main(){vUv=position.xy*0.5+0.5;VERTEX_MAIN_SUPPORT gl_Position=vec4(position.xy,1.0,1.0);}`;
var EffectMaterial = class extends ShaderMaterial {
  /**
   * Constructs a new effect material.
   *
   * @param {Map<String, String>} [shaderParts] - Deprecated. Use setShaderData instead.
   * @param {Map<String, String>} [defines] - Deprecated. Use setShaderData instead.
   * @param {Map<String, Uniform>} [uniforms] - Deprecated. Use setShaderData instead.
   * @param {Camera} [camera] - A camera.
   * @param {Boolean} [dithering=false] - Deprecated.
   */
  constructor(shaderParts, defines, uniforms, camera, dithering = false) {
    super({
      name: "EffectMaterial",
      defines: {
        THREE_REVISION: REVISION.replace(/\D+/g, ""),
        DEPTH_PACKING: "0",
        ENCODE_OUTPUT: "1"
      },
      uniforms: {
        inputBuffer: new Uniform(null),
        depthBuffer: new Uniform(null),
        resolution: new Uniform(new Vector2()),
        texelSize: new Uniform(new Vector2()),
        cameraNear: new Uniform(0.3),
        cameraFar: new Uniform(1e3),
        aspect: new Uniform(1),
        time: new Uniform(0)
      },
      blending: NoBlending,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      dithering
    });
    if (shaderParts) {
      this.setShaderParts(shaderParts);
    }
    if (defines) {
      this.setDefines(defines);
    }
    if (uniforms) {
      this.setUniforms(uniforms);
    }
    this.copyCameraSettings(camera);
  }
  /**
   * The input buffer.
   *
   * @type {Texture}
   */
  set inputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * Sets the input buffer.
   *
   * @deprecated Use inputBuffer instead.
   * @param {Texture} value - The input buffer.
   */
  setInputBuffer(value) {
    this.uniforms.inputBuffer.value = value;
  }
  /**
   * The depth buffer.
   *
   * @type {Texture}
   */
  get depthBuffer() {
    return this.uniforms.depthBuffer.value;
  }
  set depthBuffer(value) {
    this.uniforms.depthBuffer.value = value;
  }
  /**
   * The depth packing strategy.
   *
   * @type {DepthPackingStrategies}
   */
  get depthPacking() {
    return Number(this.defines.DEPTH_PACKING);
  }
  set depthPacking(value) {
    this.defines.DEPTH_PACKING = value.toFixed(0);
    this.needsUpdate = true;
  }
  /**
   * Sets the depth buffer.
   *
   * @deprecated Use depthBuffer and depthPacking instead.
   * @param {Texture} buffer - The depth texture.
   * @param {DepthPackingStrategies} [depthPacking=BasicDepthPacking] - The depth packing strategy.
   */
  setDepthBuffer(buffer, depthPacking = BasicDepthPacking) {
    this.depthBuffer = buffer;
    this.depthPacking = depthPacking;
  }
  /**
   * Sets the shader data.
   *
   * @param {EffectShaderData} data - The shader data.
   * @return {EffectMaterial} This material.
   */
  setShaderData(data) {
    this.setShaderParts(data.shaderParts);
    this.setDefines(data.defines);
    this.setUniforms(data.uniforms);
    this.setExtensions(data.extensions);
  }
  /**
   * Sets the shader parts.
   *
   * @deprecated Use setShaderData instead.
   * @param {Map<String, String>} shaderParts - A collection of shader snippets. See {@link EffectShaderSection}.
   * @return {EffectMaterial} This material.
   */
  setShaderParts(shaderParts) {
    this.fragmentShader = effect_default.replace(EffectShaderSection.FRAGMENT_HEAD, shaderParts.get(EffectShaderSection.FRAGMENT_HEAD) || "").replace(EffectShaderSection.FRAGMENT_MAIN_UV, shaderParts.get(EffectShaderSection.FRAGMENT_MAIN_UV) || "").replace(EffectShaderSection.FRAGMENT_MAIN_IMAGE, shaderParts.get(EffectShaderSection.FRAGMENT_MAIN_IMAGE) || "");
    this.vertexShader = effect_default2.replace(EffectShaderSection.VERTEX_HEAD, shaderParts.get(EffectShaderSection.VERTEX_HEAD) || "").replace(EffectShaderSection.VERTEX_MAIN_SUPPORT, shaderParts.get(EffectShaderSection.VERTEX_MAIN_SUPPORT) || "");
    this.needsUpdate = true;
    return this;
  }
  /**
   * Sets the shader macros.
   *
   * @deprecated Use setShaderData instead.
   * @param {Map<String, String>} defines - A collection of preprocessor macro definitions.
   * @return {EffectMaterial} This material.
   */
  setDefines(defines) {
    for (const entry of defines.entries()) {
      this.defines[entry[0]] = entry[1];
    }
    this.needsUpdate = true;
    return this;
  }
  /**
   * Sets the shader uniforms.
   *
   * @deprecated Use setShaderData instead.
   * @param {Map<String, Uniform>} uniforms - A collection of uniforms.
   * @return {EffectMaterial} This material.
   */
  setUniforms(uniforms) {
    for (const entry of uniforms.entries()) {
      this.uniforms[entry[0]] = entry[1];
    }
    return this;
  }
  /**
   * Sets the required shader extensions.
   *
   * @deprecated Use setShaderData instead.
   * @param {Set<WebGLExtension>} extensions - A collection of extensions.
   * @return {EffectMaterial} This material.
   */
  setExtensions(extensions) {
    this.extensions = {};
    for (const extension of extensions) {
      this.extensions[extension] = true;
    }
    return this;
  }
  /**
   * Indicates whether output encoding is enabled.
   *
   * @type {Boolean}
   */
  get encodeOutput() {
    return this.defines.ENCODE_OUTPUT !== void 0;
  }
  set encodeOutput(value) {
    if (this.encodeOutput !== value) {
      if (value) {
        this.defines.ENCODE_OUTPUT = "1";
      } else {
        delete this.defines.ENCODE_OUTPUT;
      }
      this.needsUpdate = true;
    }
  }
  /**
   * Indicates whether output encoding is enabled.
   *
   * @deprecated Use encodeOutput instead.
   * @return {Boolean} Whether output encoding is enabled.
   */
  isOutputEncodingEnabled(value) {
    return this.encodeOutput;
  }
  /**
   * Enables or disables output encoding.
   *
   * @deprecated Use encodeOutput instead.
   * @param {Boolean} value - Whether output encoding should be enabled.
   */
  setOutputEncodingEnabled(value) {
    this.encodeOutput = value;
  }
  /**
   * The time in seconds.
   *
   * @type {Number}
   */
  get time() {
    return this.uniforms.time.value;
  }
  set time(value) {
    this.uniforms.time.value = value;
  }
  /**
   * Sets the delta time.
   *
   * @deprecated Use time instead.
   * @param {Number} value - The delta time in seconds.
   */
  setDeltaTime(value) {
    this.uniforms.time.value += value;
  }
  /**
   * Copies the settings of the given camera.
   *
   * @deprecated Use copyCameraSettings instead.
   * @param {Camera} camera - A camera.
   */
  adoptCameraSettings(camera) {
    this.copyCameraSettings(camera);
  }
  /**
   * Copies the settings of the given camera.
   *
   * @param {Camera} camera - A camera.
   */
  copyCameraSettings(camera) {
    if (camera) {
      this.uniforms.cameraNear.value = camera.near;
      this.uniforms.cameraFar.value = camera.far;
      if (camera instanceof PerspectiveCamera) {
        this.defines.PERSPECTIVE_CAMERA = "1";
      } else {
        delete this.defines.PERSPECTIVE_CAMERA;
      }
      this.needsUpdate = true;
    }
  }
  /**
   * Sets the resolution.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    const uniforms = this.uniforms;
    uniforms.resolution.value.set(width, height);
    uniforms.texelSize.value.set(1 / width, 1 / height);
    uniforms.aspect.value = width / height;
  }
  /**
   * An enumeration of shader code placeholders.
   *
   * @deprecated Use EffectShaderSection instead.
   * @type {Object}
   */
  static get Section() {
    return EffectShaderSection;
  }
};
var threeRevision = Number(REVISION.replace(/\D+/g, ""));
var unpackDownscale = 255 / 256;
var unpackFactorsLegacy = new Float32Array([
  unpackDownscale / 256 ** 3,
  unpackDownscale / 256 ** 2,
  unpackDownscale / 256,
  unpackDownscale
]);
var unpackFactors = new Float32Array([
  unpackDownscale,
  unpackDownscale / 256,
  unpackDownscale / 256 ** 2,
  1 / 256 ** 3
]);
function prefixSubstrings(prefix, substrings, strings) {
  for (const substring of substrings) {
    const prefixed = "$1" + prefix + substring.charAt(0).toUpperCase() + substring.slice(1);
    const regExp = new RegExp("([^\\.])(\\b" + substring + "\\b)", "g");
    for (const entry of strings.entries()) {
      if (entry[1] !== null) {
        strings.set(entry[0], entry[1].replace(regExp, prefixed));
      }
    }
  }
}
function integrateEffect(prefix, effect, data) {
  let fragmentShader = effect.getFragmentShader();
  let vertexShader = effect.getVertexShader();
  const mainImageExists = fragmentShader !== void 0 && /mainImage/.test(fragmentShader);
  const mainUvExists = fragmentShader !== void 0 && /mainUv/.test(fragmentShader);
  data.attributes |= effect.getAttributes();
  if (fragmentShader === void 0) {
    throw new Error(`Missing fragment shader (${effect.name})`);
  } else if (mainUvExists && (data.attributes & EffectAttribute.CONVOLUTION) !== 0) {
    throw new Error(`Effects that transform UVs are incompatible with convolution effects (${effect.name})`);
  } else if (!mainImageExists && !mainUvExists) {
    throw new Error(`Could not find mainImage or mainUv function (${effect.name})`);
  } else {
    const functionRegExp = /\w+\s+(\w+)\([\w\s,]*\)\s*{/g;
    const shaderParts = data.shaderParts;
    let fragmentHead = shaderParts.get(EffectShaderSection.FRAGMENT_HEAD) || "";
    let fragmentMainUv = shaderParts.get(EffectShaderSection.FRAGMENT_MAIN_UV) || "";
    let fragmentMainImage = shaderParts.get(EffectShaderSection.FRAGMENT_MAIN_IMAGE) || "";
    let vertexHead = shaderParts.get(EffectShaderSection.VERTEX_HEAD) || "";
    let vertexMainSupport = shaderParts.get(EffectShaderSection.VERTEX_MAIN_SUPPORT) || "";
    const varyings = /* @__PURE__ */ new Set();
    const names = /* @__PURE__ */ new Set();
    if (mainUvExists) {
      fragmentMainUv += `	${prefix}MainUv(UV);
`;
      data.uvTransformation = true;
    }
    if (vertexShader !== null && /mainSupport/.test(vertexShader)) {
      const needsUv = /mainSupport *\([\w\s]*?uv\s*?\)/.test(vertexShader);
      vertexMainSupport += `	${prefix}MainSupport(`;
      vertexMainSupport += needsUv ? "vUv);\n" : ");\n";
      for (const m2 of vertexShader.matchAll(/(?:varying\s+\w+\s+([\S\s]*?);)/g)) {
        for (const n of m2[1].split(/\s*,\s*/)) {
          data.varyings.add(n);
          varyings.add(n);
          names.add(n);
        }
      }
      for (const m2 of vertexShader.matchAll(functionRegExp)) {
        names.add(m2[1]);
      }
    }
    for (const m2 of fragmentShader.matchAll(functionRegExp)) {
      names.add(m2[1]);
    }
    for (const d of effect.defines.keys()) {
      names.add(d.replace(/\([\w\s,]*\)/g, ""));
    }
    for (const u of effect.uniforms.keys()) {
      names.add(u);
    }
    names.delete("while");
    names.delete("for");
    names.delete("if");
    effect.uniforms.forEach((val, key) => data.uniforms.set(prefix + key.charAt(0).toUpperCase() + key.slice(1), val));
    effect.defines.forEach((val, key) => data.defines.set(prefix + key.charAt(0).toUpperCase() + key.slice(1), val));
    const shaders = /* @__PURE__ */ new Map([["fragment", fragmentShader], ["vertex", vertexShader]]);
    prefixSubstrings(prefix, names, data.defines);
    prefixSubstrings(prefix, names, shaders);
    fragmentShader = shaders.get("fragment");
    vertexShader = shaders.get("vertex");
    const blendMode = effect.blendMode;
    data.blendModes.set(blendMode.blendFunction, blendMode);
    if (mainImageExists) {
      if (effect.inputColorSpace !== null && effect.inputColorSpace !== data.colorSpace) {
        fragmentMainImage += effect.inputColorSpace === SRGBColorSpace ? "color0 = sRGBTransferOETF(color0);\n	" : "color0 = sRGBToLinear(color0);\n	";
      }
      if (effect.outputColorSpace !== NoColorSpace) {
        data.colorSpace = effect.outputColorSpace;
      } else if (effect.inputColorSpace !== null) {
        data.colorSpace = effect.inputColorSpace;
      }
      const depthParamRegExp = /MainImage *\([\w\s,]*?depth[\w\s,]*?\)/;
      fragmentMainImage += `${prefix}MainImage(color0, UV, `;
      if ((data.attributes & EffectAttribute.DEPTH) !== 0 && depthParamRegExp.test(fragmentShader)) {
        fragmentMainImage += "depth, ";
        data.readDepth = true;
      }
      fragmentMainImage += "color1);\n	";
      const blendOpacity = prefix + "BlendOpacity";
      data.uniforms.set(blendOpacity, blendMode.opacity);
      fragmentMainImage += `color0 = blend${blendMode.blendFunction}(color0, color1, ${blendOpacity});

	`;
      fragmentHead += `uniform float ${blendOpacity};

`;
    }
    fragmentHead += fragmentShader + "\n";
    if (vertexShader !== null) {
      vertexHead += vertexShader + "\n";
    }
    shaderParts.set(EffectShaderSection.FRAGMENT_HEAD, fragmentHead);
    shaderParts.set(EffectShaderSection.FRAGMENT_MAIN_UV, fragmentMainUv);
    shaderParts.set(EffectShaderSection.FRAGMENT_MAIN_IMAGE, fragmentMainImage);
    shaderParts.set(EffectShaderSection.VERTEX_HEAD, vertexHead);
    shaderParts.set(EffectShaderSection.VERTEX_MAIN_SUPPORT, vertexMainSupport);
    if (effect.extensions !== null) {
      for (const extension of effect.extensions) {
        data.extensions.add(extension);
      }
    }
  }
}
var EffectPass = class extends Pass {
  /**
   * Constructs a new effect pass.
   *
   * @param {Camera} camera - The main camera.
   * @param {...Effect} effects - The effects that will be rendered by this pass.
   */
  constructor(camera, ...effects) {
    super("EffectPass");
    this.fullscreenMaterial = new EffectMaterial(null, null, null, camera);
    this.listener = (event) => this.handleEvent(event);
    this.effects = [];
    this.setEffects(effects);
    this.skipRendering = false;
    this.minTime = 1;
    this.maxTime = Number.POSITIVE_INFINITY;
    this.timeScale = 1;
  }
  set mainScene(value) {
    for (const effect of this.effects) {
      effect.mainScene = value;
    }
  }
  set mainCamera(value) {
    this.fullscreenMaterial.copyCameraSettings(value);
    for (const effect of this.effects) {
      effect.mainCamera = value;
    }
  }
  /**
   * Indicates whether this pass encodes its output when rendering to screen.
   *
   * @type {Boolean}
   * @deprecated Use fullscreenMaterial.encodeOutput instead.
   */
  get encodeOutput() {
    return this.fullscreenMaterial.encodeOutput;
  }
  set encodeOutput(value) {
    this.fullscreenMaterial.encodeOutput = value;
  }
  /**
   * Indicates whether dithering is enabled.
   *
   * @type {Boolean}
   */
  get dithering() {
    return this.fullscreenMaterial.dithering;
  }
  set dithering(value) {
    const material = this.fullscreenMaterial;
    material.dithering = value;
    material.needsUpdate = true;
  }
  /**
   * Sets the effects.
   *
   * @param {Effect[]} effects - The effects.
   * @protected
   */
  setEffects(effects) {
    for (const effect of this.effects) {
      effect.removeEventListener("change", this.listener);
    }
    this.effects = effects.sort((a, b) => b.attributes - a.attributes);
    for (const effect of this.effects) {
      effect.addEventListener("change", this.listener);
    }
  }
  /**
   * Updates the compound shader material.
   *
   * @protected
   */
  updateMaterial() {
    const data = new EffectShaderData();
    let id = 0;
    for (const effect of this.effects) {
      if (effect.blendMode.blendFunction === BlendFunction.DST) {
        data.attributes |= effect.getAttributes() & EffectAttribute.DEPTH;
      } else if ((data.attributes & effect.getAttributes() & EffectAttribute.CONVOLUTION) !== 0) {
        throw new Error(`Convolution effects cannot be merged (${effect.name})`);
      } else {
        integrateEffect("e" + id++, effect, data);
      }
    }
    let fragmentHead = data.shaderParts.get(EffectShaderSection.FRAGMENT_HEAD);
    let fragmentMainImage = data.shaderParts.get(EffectShaderSection.FRAGMENT_MAIN_IMAGE);
    let fragmentMainUv = data.shaderParts.get(EffectShaderSection.FRAGMENT_MAIN_UV);
    const blendRegExp = /\bblend\b/g;
    for (const blendMode of data.blendModes.values()) {
      fragmentHead += blendMode.getShaderCode().replace(blendRegExp, `blend${blendMode.blendFunction}`) + "\n";
    }
    if ((data.attributes & EffectAttribute.DEPTH) !== 0) {
      if (data.readDepth) {
        fragmentMainImage = "float depth = readDepth(UV);\n\n	" + fragmentMainImage;
      }
      this.needsDepthTexture = this.getDepthTexture() === null;
    } else {
      this.needsDepthTexture = false;
    }
    if (data.colorSpace === SRGBColorSpace) {
      fragmentMainImage += "color0 = sRGBToLinear(color0);\n	";
    }
    if (data.uvTransformation) {
      fragmentMainUv = "vec2 transformedUv = vUv;\n" + fragmentMainUv;
      data.defines.set("UV", "transformedUv");
    } else {
      data.defines.set("UV", "vUv");
    }
    data.shaderParts.set(EffectShaderSection.FRAGMENT_HEAD, fragmentHead);
    data.shaderParts.set(EffectShaderSection.FRAGMENT_MAIN_IMAGE, fragmentMainImage);
    data.shaderParts.set(EffectShaderSection.FRAGMENT_MAIN_UV, fragmentMainUv);
    for (const [key, value] of data.shaderParts) {
      if (value !== null) {
        data.shaderParts.set(key, value.trim().replace(/^#/, "\n#"));
      }
    }
    this.skipRendering = id === 0;
    this.needsSwap = !this.skipRendering;
    this.fullscreenMaterial.setShaderData(data);
  }
  /**
   * Rebuilds the shader material.
   */
  recompile() {
    this.updateMaterial();
  }
  /**
   * Returns the current depth texture.
   *
   * @return {Texture} The current depth texture, or null if there is none.
   */
  getDepthTexture() {
    return this.fullscreenMaterial.depthBuffer;
  }
  /**
   * Sets the depth texture.
   *
   * @param {Texture} depthTexture - A depth texture.
   * @param {DepthPackingStrategies} [depthPacking=BasicDepthPacking] - The depth packing.
   */
  setDepthTexture(depthTexture, depthPacking = BasicDepthPacking) {
    this.fullscreenMaterial.depthBuffer = depthTexture;
    this.fullscreenMaterial.depthPacking = depthPacking;
    for (const effect of this.effects) {
      effect.setDepthTexture(depthTexture, depthPacking);
    }
  }
  /**
   * Renders the effect.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {WebGLRenderTarget} inputBuffer - A frame buffer that contains the result of the previous pass.
   * @param {WebGLRenderTarget} outputBuffer - A frame buffer that serves as the output render target unless this pass renders to screen.
   * @param {Number} [deltaTime] - The time between the last frame and the current one in seconds.
   * @param {Boolean} [stencilTest] - Indicates whether a stencil mask is active.
   */
  render(renderer, inputBuffer, outputBuffer, deltaTime, stencilTest) {
    for (const effect of this.effects) {
      effect.update(renderer, inputBuffer, deltaTime);
    }
    if (!this.skipRendering || this.renderToScreen) {
      const material = this.fullscreenMaterial;
      material.inputBuffer = inputBuffer.texture;
      material.time += deltaTime * this.timeScale;
      renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
      renderer.render(this.scene, this.camera);
    }
  }
  /**
   * Updates the size of this pass.
   *
   * @param {Number} width - The width.
   * @param {Number} height - The height.
   */
  setSize(width, height) {
    this.fullscreenMaterial.setSize(width, height);
    for (const effect of this.effects) {
      effect.setSize(width, height);
    }
  }
  /**
   * Performs initialization tasks.
   *
   * @param {WebGLRenderer} renderer - The renderer.
   * @param {Boolean} alpha - Whether the renderer uses the alpha channel or not.
   * @param {Number} frameBufferType - The type of the main frame buffers.
   */
  initialize(renderer, alpha, frameBufferType) {
    this.renderer = renderer;
    for (const effect of this.effects) {
      effect.initialize(renderer, alpha, frameBufferType);
    }
    this.updateMaterial();
    if (frameBufferType !== void 0 && frameBufferType !== UnsignedByteType) {
      this.fullscreenMaterial.defines.FRAMEBUFFER_PRECISION_HIGH = "1";
    }
  }
  /**
   * Deletes disposable objects.
   */
  dispose() {
    super.dispose();
    for (const effect of this.effects) {
      effect.removeEventListener("change", this.listener);
      effect.dispose();
    }
  }
  /**
   * Handles events.
   *
   * @param {Event} event - An event.
   */
  handleEvent(event) {
    switch (event.type) {
      case "change":
        this.recompile();
        break;
    }
  }
};
var P = [
  new Float32Array(3),
  new Float32Array(3)
];
var C = [
  new Float32Array(3),
  new Float32Array(3),
  new Float32Array(3),
  new Float32Array(3)
];
var T = [
  [
    new Float32Array([0, 0, 0]),
    new Float32Array([1, 0, 0]),
    new Float32Array([1, 1, 0]),
    new Float32Array([1, 1, 1])
  ],
  [
    new Float32Array([0, 0, 0]),
    new Float32Array([1, 0, 0]),
    new Float32Array([1, 0, 1]),
    new Float32Array([1, 1, 1])
  ],
  [
    new Float32Array([0, 0, 0]),
    new Float32Array([0, 0, 1]),
    new Float32Array([1, 0, 1]),
    new Float32Array([1, 1, 1])
  ],
  [
    new Float32Array([0, 0, 0]),
    new Float32Array([0, 1, 0]),
    new Float32Array([1, 1, 0]),
    new Float32Array([1, 1, 1])
  ],
  [
    new Float32Array([0, 0, 0]),
    new Float32Array([0, 1, 0]),
    new Float32Array([0, 1, 1]),
    new Float32Array([1, 1, 1])
  ],
  [
    new Float32Array([0, 0, 0]),
    new Float32Array([0, 0, 1]),
    new Float32Array([0, 1, 1]),
    new Float32Array([1, 1, 1])
  ]
];
var area = [
  new Float32Array(2),
  new Float32Array(2)
];
var orthogonalSubsamplingOffsets = new Float32Array([
  0,
  -0.25,
  0.25,
  -0.125,
  0.125,
  -0.375,
  0.375
]);
var diagonalSubsamplingOffsets = [
  new Float32Array([0, 0]),
  new Float32Array([0.25, -0.25]),
  new Float32Array([-0.25, 0.25]),
  new Float32Array([0.125, -0.125]),
  new Float32Array([-0.125, 0.125])
];
var orthogonalEdges = [
  new Uint8Array([0, 0]),
  new Uint8Array([3, 0]),
  new Uint8Array([0, 3]),
  new Uint8Array([3, 3]),
  new Uint8Array([1, 0]),
  new Uint8Array([4, 0]),
  new Uint8Array([1, 3]),
  new Uint8Array([4, 3]),
  new Uint8Array([0, 1]),
  new Uint8Array([3, 1]),
  new Uint8Array([0, 4]),
  new Uint8Array([3, 4]),
  new Uint8Array([1, 1]),
  new Uint8Array([4, 1]),
  new Uint8Array([1, 4]),
  new Uint8Array([4, 4])
];
var diagonalEdges = [
  new Uint8Array([0, 0]),
  new Uint8Array([1, 0]),
  new Uint8Array([0, 2]),
  new Uint8Array([1, 2]),
  new Uint8Array([2, 0]),
  new Uint8Array([3, 0]),
  new Uint8Array([2, 2]),
  new Uint8Array([3, 2]),
  new Uint8Array([0, 1]),
  new Uint8Array([1, 1]),
  new Uint8Array([0, 3]),
  new Uint8Array([1, 3]),
  new Uint8Array([2, 1]),
  new Uint8Array([3, 1]),
  new Uint8Array([2, 3]),
  new Uint8Array([3, 3])
];
var edges = /* @__PURE__ */ new Map([
  [bilinear(0, 0, 0, 0), new Float32Array([0, 0, 0, 0])],
  [bilinear(0, 0, 0, 1), new Float32Array([0, 0, 0, 1])],
  [bilinear(0, 0, 1, 0), new Float32Array([0, 0, 1, 0])],
  [bilinear(0, 0, 1, 1), new Float32Array([0, 0, 1, 1])],
  [bilinear(0, 1, 0, 0), new Float32Array([0, 1, 0, 0])],
  [bilinear(0, 1, 0, 1), new Float32Array([0, 1, 0, 1])],
  [bilinear(0, 1, 1, 0), new Float32Array([0, 1, 1, 0])],
  [bilinear(0, 1, 1, 1), new Float32Array([0, 1, 1, 1])],
  [bilinear(1, 0, 0, 0), new Float32Array([1, 0, 0, 0])],
  [bilinear(1, 0, 0, 1), new Float32Array([1, 0, 0, 1])],
  [bilinear(1, 0, 1, 0), new Float32Array([1, 0, 1, 0])],
  [bilinear(1, 0, 1, 1), new Float32Array([1, 0, 1, 1])],
  [bilinear(1, 1, 0, 0), new Float32Array([1, 1, 0, 0])],
  [bilinear(1, 1, 0, 1), new Float32Array([1, 1, 0, 1])],
  [bilinear(1, 1, 1, 0), new Float32Array([1, 1, 1, 0])],
  [bilinear(1, 1, 1, 1), new Float32Array([1, 1, 1, 1])]
]);
function lerp2(a, b, p) {
  return a + (b - a) * p;
}
function bilinear(e0, e1, e2, e3) {
  const a = lerp2(e0, e1, 1 - 0.25);
  const b = lerp2(e2, e3, 1 - 0.25);
  return lerp2(a, b, 1 - 0.125);
}

// src/gl/post.js
function finish(renderer, scene, eye) {
  if (!film || !renderer.extensions.has("EXT_color_buffer_float")) return null;
  renderer.toneMapping = NoToneMapping;
  const composer = new EffectComposer(renderer, { multisampling: 0, frameBufferType: HalfFloatType });
  const bloom = new BloomEffect({
    luminanceThreshold: 1.65,
    luminanceSmoothing: 0.22,
    mipmapBlur: true,
    levels: 3,
    radius: 0.56,
    resolutionScale: 0.5,
    intensity: 0.32
  });
  const tone = new ToneMappingEffect({ mode: ToneMappingMode.AGX });
  composer.addPass(new RenderPass(scene, eye));
  composer.addPass(new EffectPass(eye, bloom, tone));
  return composer;
}

// src/gl/fallback.js
function landscape(scene, map, light) {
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
  if (light) mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, light);
    shader.vertexShader = "attribute float lakeDepth; varying vec4 surfacePoint;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
      surfacePoint=vec4((modelMatrix*vec4(transformed,1.)).xyz,lakeDepth);`
    );
    shader.fragmentShader = `varying vec4 surfacePoint;
      uniform vec4 orbLight,orbZone;
      uniform vec2 orbState;
      ` + shader.fragmentShader.replace("#include <opaque_fragment>", `
      vec2 off=surfacePoint.xz-orbZone.xy;
      float signedDay=orbZone.w*(1.-smoothstep(.23,1.,dot(off,off)/max(1.,orbZone.z*orbZone.z)));
      vec3 illumination=signedDay<0.?vec3(.096,.161,.295):vec3(1.64,1.51,1.34);
      outgoingLight=mix(outgoingLight,diffuseColor.rgb*illumination,abs(signedDay)*.94);
      if(orbLight.w>0.){
        vec3 d=orbLight.xyz-surfacePoint.xyz;
        float d2=dot(d,d);
        float u=d2/max(1.,orbLight.w*orbLight.w);
        float f=max(0.,1.-u);
        // Add only a little bounced light to the direct point light.
        // A wider cast should still leave distant trees in shadow.
        outgoingLight+=diffuseColor.rgb*vec3(1.,.94,.84)*(.09*sqrt(orbState.x)*f*f/(1.+3.8*u+.012*d2));
        if(surfacePoint.w>.005 && d.y>0. && f>0.){
          vec3 viewDir=normalize(cameraPosition-surfacePoint.xyz);
          vec2 rip=sin(surfacePoint.xz*vec2(3.7,9.)+orbState.y*vec2(.9,-1.3));
          vec3 ray=reflect(-viewDir,normalize(vec3(.022*rip.x,1.,.039*rip.y)));
          float t=max(0.,dot(ray,d));
          vec3 miss=d-ray*t;
          float radius=.33+.046*t;
          float spot=1./(1.+dot(miss,miss)/(radius*radius));
          outgoingLight+=vec3(1.,.96,.89)*sqrt(orbState.x)*spot*spot*f*f*
            smoothstep(.005,.16,surfacePoint.w)*(.72+3.*pow(1.-clamp(viewDir.y,0.,1.),5.));
        }
      }
      #include <opaque_fragment>`);
  };
  const grass = new Color(map.meta.id === "jungle" ? 5472319 : 10069077);
  const rock = new Color(8878442), sand = new Color(14399350), snow = new Color(15988222);
  const c = new Color(), water = new Color(4685458);
  const turf = new Color(8298307);
  const flowers = [14266194, 16050907, 16773057, 15248690].map((rgb) => new Color(rgb));
  for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
    const g2 = new PlaneGeometry(tile, tile, n, n).rotateX(-Math.PI / 2);
    const p = g2.attributes.position, colors = new Float32Array(p.count * 3);
    const depths = light ? new Float32Array(p.count) : null;
    const cx = (x + 0.5) * tile, cz = (z + 0.5) * tile;
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) + cx, b = p.getZ(i) + cz, h = map.solidAt(a, b);
      const wet = map._bilinear(map.layers, a, b, 4, 3);
      if (depths) depths[i] = wet;
      p.setY(i, h + wet);
      c.copy(grass);
      if (sward && map.tall) c.lerp(turf, 0.78 * map._bilinear(map.tall, a, b) / 255);
      if (sward && map.bloom) {
        const x0 = Math.min(map.n - 1, Math.max(0, Math.floor(a / map.cell)));
        const z0 = Math.min(map.n - 1, Math.max(0, Math.floor(b / map.cell)));
        const kind = map.bloomKind?.[z0 * map.n + x0] || 0;
        c.lerp(flowers[kind] || flowers[0], (kind ? 0.52 : 0.18) * map._bilinear(map.bloom, a, b) / 255);
      }
      c.lerp(sand, Math.min(1, map._bilinear(map.layers, a, b, 4, 0) * 2));
      c.multiplyScalar(0.76 + 0.14 * Math.sin(a * 0.114 + b * 0.073) + 0.12 * Math.cos(b * 0.18 - a * 0.12));
      if (terrainDetail) {
        const slope = Math.hypot(map.solidAt(a + 3, b) - h, map.solidAt(a, b + 3) - h) / 3;
        c.lerp(rock, MathUtils.smoothstep(slope, 0.35, 0.95));
        c.lerp(snow, Math.min(1, map._bilinear(map.layers, a, b, 4, 1) * 6) * (1 - MathUtils.smoothstep(slope, 0.4, 1)));
      }
      c.lerp(water, Math.min(1, wet * 3)).toArray(colors, i * 3);
    }
    g2.setAttribute("color", new BufferAttribute(colors, 3));
    if (depths) g2.setAttribute("lakeDepth", new BufferAttribute(depths, 1));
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
  const fill = dawn ? new HemisphereLight(12770303, 12294004, 1.35) : new HemisphereLight(15398399, 11707268, 1.6);
  scene.add(sun, sun.target, fill);
  const hour = new URLSearchParams(location.search).get("hour");
  const skies = [11258325, 9791334, 1912134].map((x) => new Color(x));
  const background = new Color().copy(scene.background);
  const keys = [16772296, 16751461, 8826111].map((x) => new Color(x));
  let target = twilight ? hour === "night" ? 2 : hour === "dusk" ? 1 : 0 : 0, value = target, lastTap = -Infinity;
  function grade() {
    const a = value > 1 ? 1 : 0, t = value - a, k2 = t * t * (3 - 2 * t);
    background.lerpColors(skies[a], skies[a + 1], k2);
    scene.background.copy(background);
    scene.fog.color.copy(scene.background);
    sun.color.lerpColors(keys[a], keys[a + 1], k2);
    sun.intensity = (1.85 - 0.69 * value) * (0.92 - 0.08 * value);
    fill.intensity = (1.35 - 0.53 * value) * (0.9 - 0.12 * value);
  }
  if (twilight) grade();
  const globe = lightPower ? new SunLight() : null;
  let point, bulb;
  if (globe) {
    point = new PointLight(16774889, 0, 12);
    bulb = new Mesh(new IcosahedronGeometry(0.24, 1), new MeshBasicMaterial({ color: 16775922 }));
    scene.add(point, bulb);
    touch.setSel(LIGHT);
  }
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  Object.assign(sun.shadow.camera, { left: -65, right: 65, bottom: -65, top: 65, far: 320 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.15;
  renderer.shadowMap.enabled = !lowLod;
  renderer.shadowMap.autoUpdate = false;
  const light = lantern ? { orbLight: { value: new Vector4() }, orbZone: { value: globe.zone }, orbState: { value: new Vector2() } } : null;
  landscape(scene, map, light);
  forest(scene, map, renderer);
  const pose = avatar(scene, asset), floor = around.floorAt;
  const air = weather(scene, map);
  const composer = finish(renderer, scene, eye);
  const style = document.createElement("style");
  style.textContent = (lantern ? "" : globe ? ".tc-btn.tc-sun," : ".tc-pad,.tc-size,.tc-aim,") + ".tc-page,.tc-sel,.tc-sword,.tc-more" + (lantern ? "" : ",.tc-meter") + "{display:none!important}";
  document.head.appendChild(style);
  camera.zeroToOne = false;
  camera.far = 700;
  let width = 0, height = 0, frames = 0, elapsed = 0;
  function reset() {
    const [x, z] = map.meta.start;
    player.place(x, floor(x, z), z, map.meta.startYaw || 0);
    camera.snap(player);
    globe?.reset();
    renderer.shadowMap.needsUpdate = true;
  }
  reset();
  return { reset, draw(t, ms) {
    if (canvas.clientWidth !== width || canvas.clientHeight !== height) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      composer?.setSize(width, height, false);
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
    if (globe) {
      const c = touch.cast, a = camera.yaw, sn = Math.sin(a), cs = Math.cos(a);
      const d = camera.aim.hit ? Math.min(24, Math.hypot(camera.aim.x - x, camera.aim.z - z)) : 6;
      const r = radiusOf(touch.area, LIGHT);
      const q2 = lantern ? lightCharge(c.heldMs) : Math.min(1, c.heldMs / 2200);
      if (lantern) touch.setCharge(q2);
      if (lantern && touch.lightMode) {
        lastTap = -Infinity;
        if (c.released && !c.cancelled) globe.setZone(touch.lightMode, x + sn * d, z - cs * d, reach(r, q2));
      } else {
        if (c.pressed) globe.place(map, x + sn * d, z - cs * d, r);
        if (c.down || c.released) globe.aim(dt, x + sn * d, z - cs * d, r, q2);
      }
      if (c.released && !touch.lightMode) {
        if (c.cancelled) globe.extinguish();
        else if (c.hasDir) globe.launch(c.dx * cs + c.dy * sn, c.dx * sn - c.dy * cs, 12 + 24 * c.mag);
        else if (twilight && c.heldMs < 250) {
          if (t - lastTap < 360) {
            target = (target + 1) % 3;
            lastTap = -Infinity;
          } else lastTap = t;
        }
      }
      globe.update(dt, map);
      point.position.set(globe.x, globe.y, globe.z);
      point.intensity = lantern ? 47 * Math.sqrt(globe.power) : globe.power * (wideLight ? 47 + 0.085 * globe.radius * globe.radius : 47);
      point.distance = globe.radius;
      if (light) {
        light.orbLight.value.set(globe.x, globe.y, globe.z, globe.power ? globe.radius : 0);
        light.orbState.value.set(globe.power, globe.time);
        bulb.scale.setScalar(1 + globe.charge * 0.65);
      }
      bulb.visible = globe.power > 0;
      bulb.position.copy(point.position);
    }
    if (value !== target) {
      value += Math.sign(target - value) * Math.min(Math.abs(target - value), dt / 5);
      grade();
    }
    touch.take(t);
    eye.matrixWorld.fromArray(camera.view).invert();
    eye.matrixWorld.decompose(eye.position, eye.quaternion, eye.scale);
    if (lantern) {
      const zone = globe.zone;
      const dx = eye.position.x - zone[0], dz = eye.position.z - zone[1];
      const f2 = 1 - MathUtils.smoothstep((dx * dx + dz * dz) / Math.max(1, zone[2] * zone[2]), 0.23, 1);
      scene.background.lerpColors(background, skies[zone[3] > 0 ? 0 : 2], f2 * Math.abs(zone[3]));
    }
    eye.projectionMatrix.fromArray(camera.proj);
    eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
    if (renderer.shadowMap.needsUpdate || Math.hypot(x - sun.target.position.x, z - sun.target.position.z) > 25) {
      sun.target.position.set(x, around.solid, z);
      sun.position.set(x + 62, around.solid + 115, z + 48);
      renderer.shadowMap.needsUpdate = true;
    }
    pose(dt, player, camera);
    air?.update(dt, player, ms);
    if (composer) composer.render(dt);
    else renderer.render(scene, eye);
    elapsed += ms;
    if (++frames === 15) {
      if (shell.meterOn) shell.meter(`WebGL2 \xB7 ${(15e3 / elapsed).toFixed(1)} fps \xB7 ${renderer.info.render.calls} draws`);
      frames = elapsed = 0;
    }
  }, dispose() {
    style.remove();
    air?.dispose();
    composer?.dispose();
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
/*! Bundled license information:

postprocessing/build/index.js:
  (**
   * postprocessing v6.39.6 build Sun Nov 01 2026
   * https://github.com/pmndrs/postprocessing
   * Copyright 2015-2026 Raoul van Rüschen
   * @license Zlib
   *)
*/
