// Shared helpers: seeded random, canvas textures, soft (rounded, displaceable) boxes.
import * as W from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export let seed = 7;
export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const setSeed = (s) => { seed = s; };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;

export function canvasTex(w, h, draw, { srgb = true, repeat = null } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d'); draw(ctx, w, h);
  const t = new W.CanvasTexture(c);
  t.colorSpace = srgb ? W.SRGBColorSpace : W.NoColorSpace;
  t.wrapS = t.wrapT = W.RepeatWrapping; t.anisotropy = 8;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

export function noise(ctx, w, h, amount, size = 1) {
  const img = ctx.getImageData(0, 0, w, h), d = img.data;
  for (let y = 0; y < h; y += size) for (let x = 0; x < w; x += size) {
    const n = (rnd() - 0.5) * amount;
    for (let yy = 0; yy < size && y + yy < h; yy++) for (let xx = 0; xx < size && x + xx < w; xx++) {
      const i = ((y + yy) * w + x + xx) * 4;
      d[i] = clamp(d[i] + n, 0, 255); d[i + 1] = clamp(d[i + 1] + n, 0, 255); d[i + 2] = clamp(d[i + 2] + n, 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// wood grain running along x (horizontal) in texture space
export function woodTexture(base, dark, light, { w = 1024, h = 1024, streaks = 900, contrast = 1 } = {}) {
  return canvasTex(w, h, (ctx) => {
    ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < streaks; i++) {
      const y = rnd() * h, len = 120 + rnd() * w, x = rnd() * w, a = (0.03 + rnd() * 0.1) * contrast;
      ctx.strokeStyle = rnd() > 0.45 ? dark : light; ctx.globalAlpha = a; ctx.lineWidth = 0.6 + rnd() * 2.2;
      ctx.beginPath(); ctx.moveTo(x, y);
      const wob = 1 + rnd() * 3;
      for (let s = 0; s <= len; s += 24) ctx.lineTo(x + s, y + Math.sin((x + s) * 0.01 + i) * wob);
      ctx.stroke();
    }
    ctx.globalAlpha = 1; noise(ctx, w, h, 9);
  });
}

export function fabricBump(size = 256, step = 3) {
  return canvasTex(size, size, (ctx, w, h) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) {
      const v = ((x / step + y / step) % 2 ? 150 : 110) + (rnd() - 0.5) * 40;
      ctx.fillStyle = `rgb(${v},${v},${v})`; ctx.fillRect(x, y, step, step);
    }
  }, { srgb: false });
}

export function terryBump(size = 256) {
  return canvasTex(size, size, (ctx, w, h) => {
    ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 90 + rnd() * 120; ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 1 + rnd() * 2, 0, 7); ctx.fill();
    }
  }, { srgb: false });
}

// rounded box with many vertices; disp(v,w,h,d) may move vertices; planar UVs by dominant normal
export function softBox(w, h, d, r, seg, disp) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  let g = new W.BoxGeometry(w, h, d, seg[0], seg[1], seg[2]);
  const p = g.attributes.position, v = new W.Vector3(), inner = new W.Vector3(), n = new W.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    inner.set(clamp(v.x, -hx, hx), clamp(v.y, -hy, hy), clamp(v.z, -hz, hz));
    n.copy(v).sub(inner);
    if (n.lengthSq() > 1e-14) n.normalize().multiplyScalar(r); else n.set(0, 0, 0);
    v.copy(inner).add(n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g, 1e-5);
  if (disp) {
    const q = g.attributes.position;
    for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); disp(v, w, h, d); q.setXYZ(i, v.x, v.y, v.z); }
  }
  g.computeVertexNormals();
  const q = g.attributes.position, nn = g.attributes.normal, uv = new Float32Array(q.count * 2);
  for (let i = 0; i < q.count; i++) {
    const ax = Math.abs(nn.getX(i)), ay = Math.abs(nn.getY(i)), az = Math.abs(nn.getZ(i));
    if (ay >= ax && ay >= az) { uv[i * 2] = q.getX(i) / w + 0.5; uv[i * 2 + 1] = q.getZ(i) / d + 0.5; }
    else if (az >= ax) { uv[i * 2] = q.getX(i) / w + 0.5; uv[i * 2 + 1] = q.getY(i) / h + 0.5; }
    else { uv[i * 2] = q.getZ(i) / d + 0.5; uv[i * 2 + 1] = q.getY(i) / h + 0.5; }
  }
  g.setAttribute('uv', new W.BufferAttribute(uv, 2));
  return g;
}

export const MS = (o) => new W.MeshStandardMaterial(o);
export const MP = (o) => new W.MeshPhysicalMaterial(o);

export function mesh(geo, mat, x = 0, y = 0, z = 0, { cast = true, receive = true } = {}) {
  const m = new W.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = receive; return m;
}
export const box = (w, h, d, mat, x, y, z, r = 0.004) => mesh(new W.BoxGeometry(w, h, d), mat, x, y, z);
export function rbox(w, h, d, r, mat, x, y, z) {
  return mesh(softBox(w, h, d, r, [Math.max(2, Math.round(w * 30)), Math.max(2, Math.round(h * 30)), Math.max(2, Math.round(d * 30))]), mat, x, y, z);
}
export const cyl = (rt, rb, h, mat, x, y, z, seg = 48) => mesh(new W.CylinderGeometry(rt, rb, h, seg), mat, x, y, z);
export function lathe(pts, mat, x = 0, y = 0, z = 0, seg = 72) {
  return mesh(new W.LatheGeometry(pts.map((p) => new W.Vector2(p[0], p[1])), seg), mat, x, y, z);
}
