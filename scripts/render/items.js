// The kit contents, modeled in the same coordinates as the room so layers line up exactly.
import * as W from 'three';
import { rnd, setSeed, softBox, MS, MP, mesh, box, rbox, cyl, lathe, canvasTex, fabricBump, terryBump, clamp, woodTexture } from './lib.js';

const S = 1.25; // small items are drawn slightly oversize so they read at web size

export function buildItems({ BACK, BED, WIN }) {
  const items = {};
  const add = (id, kit, fn) => { const group = new W.Group(); const it = { kit, group }; fn(group, it); items[id] = it; return it; };
  setSeed(99);
  const wv = fabricBump(256, 2), tb = terryBump();
  const gloss = (c, extra = {}) => MP({ color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, ...extra });
  const metal = MS({ color: 0xc9ccd2, metalness: 1, roughness: 0.22 });
  const plastic = (c, r = 0.4) => MS({ color: c, roughness: r });
  const fab = (c, rep = [10, 6], bs = 0.7) => { const b = wv.clone(); b.repeat.set(rep[0], rep[1]); b.needsUpdate = true; return MS({ color: c, roughness: 0.93, bumpMap: b, bumpScale: bs }); };

  // ================= SLEEP =================
  const bedTop = BED.top, bedZ = BACK + 0.5;
  add('sleep_sheet', 'sleep', (g) => {
    const geo = softBox(2.06, 0.215, 0.985, 0.05, [70, 6, 30], (v) => { if (v.y > 0.05) v.y += 0.0035 * Math.sin(v.x * 18 + v.z * 7) + 0.003 * Math.sin(v.z * 25 - v.x * 5); });
    g.add(mesh(geo, fab(0xf3f5fa, [14, 8], 0.5), -1.185, 0.463, bedZ));
  });
  add('sleep_comforter', 'sleep', (g) => {
    const quilt = (x, z) => { const s = 0.17, a = 0.5 * (1 + Math.cos(2 * Math.PI * (x + z) / s)), b = 0.5 * (1 + Math.cos(2 * Math.PI * (x - z) / s)); return Math.pow(a * b, 0.6); };
    const geo = softBox(1.38, 0.36, 1.07, 0.085, [110, 10, 80], (v) => {
      if (v.y > 0.1) { const e = clamp((Math.min(0.69 - Math.abs(v.x), 0.535 - Math.abs(v.z)) - 0.04) / 0.1, 0, 1); v.y += (0.013 * quilt(v.x, v.z) + 0.004) * e; }
      if (v.y < -0.08 && v.z > 0.2) v.z += 0.02 * Math.sin(v.x * 9);
    });
    const tex = canvasTex(512, 512, (ctx, w, h) => { ctx.fillStyle = '#243f8f'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 2; for (let i = -h; i < w + h; i += 64) { ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + h, h); ctx.moveTo(i + h, 0); ctx.lineTo(i, h); ctx.stroke(); } });
    const b = wv.clone(); b.repeat.set(12, 8); b.needsUpdate = true;
    g.add(mesh(geo, MS({ map: tex, roughness: 0.9, bumpMap: b, bumpScale: 0.9 }), -0.81, 0.478, -2.08));
    const cuff = softBox(0.24, 0.07, 1.04, 0.032, [20, 6, 50], (v) => { if (v.y > 0) v.y += 0.01 * Math.cos(v.z * 11); });
    g.add(mesh(cuff, fab(0xc4d3f5, [3, 8], 0.6), -1.5, 0.665, -2.085));
  });
  add('sleep_pillow', 'sleep', (g) => {
    const geo = softBox(0.4, 0.2, 0.64, 0.09, [34, 16, 44], (v, w, h, d) => {
      const nx = v.x / (w / 2), nz = v.z / (d / 2), puff = Math.max(0, 1 - nx * nx * 0.9) * Math.max(0, 1 - nz * nz * 0.9);
      v.y += (v.y > 0 ? 1 : -0.2) * 0.07 * puff; const pinch = Math.pow(Math.abs(nx * nz), 3) * 0.05; v.y -= Math.sign(v.y) * pinch * 0.5;
    });
    const tex = canvasTex(256, 256, (ctx, w, h) => { ctx.fillStyle = '#fbfbfd'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#d7deef'; for (let y = 8; y < h; y += 32) ctx.fillRect(0, y, w, 4); });
    const m = mesh(geo, MS({ map: tex, roughness: 0.9, bumpMap: wv, bumpScale: 0.5 }), -1.82, bedTop + 0.11, bedZ - 0.01); m.rotation.y = 0.05; g.add(m);
  });

  // ================= BATH =================
  const barY = 1.5, barZ = BACK + 0.075;
  add('bath_towels', 'bath', (g) => {
    const rod = cyl(0.012, 0.012, 0.95, metal, -1.2, barY, barZ, 24); rod.rotation.z = Math.PI / 2; g.add(rod);
    for (const x of [-1.675, -0.725]) { g.add(box(0.025, 0.04, 0.075, metal, x, barY, BACK + 0.04)); g.add(mesh(new W.SphereGeometry(0.02, 16, 12), metal, x, barY, barZ)); }
    const towel = (x, c, band) => {
      const m = MS({ color: c, roughness: 1, bumpMap: tb, bumpScale: 2.2 }); const t = tb.clone(); t.repeat.set(4, 6); t.needsUpdate = true; m.bumpMap = t;
      const front = softBox(0.34, 0.66, 0.034, 0.014, [16, 36, 3], (v) => { v.z += 0.012 * Math.sin(v.y * 9 + x * 20) * (v.y < 0.2 ? 1 : 0.3); });
      g.add(mesh(front, m, x, barY - 0.33, barZ + 0.03));
      g.add(mesh(softBox(0.34, 0.5, 0.03, 0.012, [16, 26, 3]), m, x, barY - 0.25, barZ - 0.03));
      const top = cyl(0.026, 0.026, 0.34, m, x, barY, barZ, 24); top.rotation.z = Math.PI / 2; g.add(top);
      g.add(mesh(softBox(0.341, 0.05, 0.036, 0.01, [16, 4, 3]), MS({ color: band, roughness: 0.9, bumpMap: t, bumpScale: 1.5 }), x, barY - 0.55, barZ + 0.03));
    };
    towel(-1.52, 0xf5f4f0, 0x2a55f5); towel(-1.14, 0x1a2f6e, 0xffc933);
  });
  add('bath_caddy', 'bath', (g) => {
    const cx = -0.62, cy = 1.33, gray = MS({ color: 0x8c93a0, roughness: 0.5 });
    const hook = mesh(new W.TorusGeometry(0.02, 0.005, 10, 28, Math.PI * 1.1), metal, -0.82 + 0.2, barY - 0.0, barZ); hook.rotation.z = Math.PI * 0.45; hook.position.set(-0.8, barY, barZ);
    g.add(hook);
    g.add(mesh(new W.CylinderGeometry(0.006, 0.006, 0.17, 8), metal, -0.8, barY - 0.095, barZ + 0.005));
    g.add(rbox(0.33, 0.24, 0.015, 0.006, MS({ color: 0xdfe5ee, roughness: 0.35 }), -0.8, cy - 0.05, barZ + 0.012));
    g.add(rbox(0.33, 0.02, 0.15, 0.008, gray, -0.8, cy - 0.15, barZ + 0.08)); g.add(rbox(0.33, 0.05, 0.012, 0.005, gray, -0.8, cy - 0.13, barZ + 0.15));
    for (const x of [-0.95, -0.65]) g.add(rbox(0.012, 0.05, 0.15, 0.004, gray, x, cy - 0.13, barZ + 0.08));
    const bottle = (x, h, r, c, cap) => { g.add(lathe([[0, 0], [r, 0], [r * 1.02, h * 0.7], [r * 0.5, h * 0.92], [r * 0.35, h], [0, h]], gloss(c), x, cy - 0.14, barZ + 0.08)); g.add(cyl(r * 0.38, r * 0.38, 0.025, plastic(cap, 0.3), x, cy - 0.14 + h + 0.01, barZ + 0.08, 20)); };
    bottle(-0.9, 0.17, 0.028, 0x2a55f5, 0xffffff); bottle(-0.82, 0.14, 0.025, 0xf5f5f0, 0xff6b57); bottle(-0.74, 0.12, 0.023, 0xffc933, 0x1b1d24);
    g.add(rbox(0.07, 0.025, 0.045, 0.01, plastic(0xff8f6b, 0.4), -0.68, cy - 0.12, barZ + 0.12));
  });
  add('bath_sandals', 'bath', (g) => {
    const sole = MS({ color: 0xffc933, roughness: 0.55 }), strap = MS({ color: 0x1d2f7a, roughness: 0.6 });
    const one = (x, z, rot) => {
      const gp = new W.Group();
      const sh = new W.Shape(); sh.moveTo(0, -0.14); sh.bezierCurveTo(0.06, -0.14, 0.065, -0.04, 0.055, 0.03); sh.bezierCurveTo(0.05, 0.12, 0.04, 0.15, 0, 0.15); sh.bezierCurveTo(-0.04, 0.15, -0.055, 0.12, -0.055, 0.04); sh.bezierCurveTo(-0.055, -0.04, -0.06, -0.14, 0, -0.14);
      const geo = new W.ExtrudeGeometry(sh, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 4, curveSegments: 24 }); geo.rotateX(-Math.PI / 2);
      gp.add(mesh(geo, sole, 0, 0, 0));
      const mk = (pts) => mesh(new W.TubeGeometry(new W.CatmullRomCurve3(pts.map((p) => new W.Vector3(...p))), 24, 0.0075, 8), strap, 0, 0, 0);
      gp.add(mk([[0, 0.034, 0.1], [0, 0.04, 0.05]])); gp.add(mk([[0, 0.036, 0.05], [0.036, 0.05, 0.0], [0.052, 0.034, -0.03]])); gp.add(mk([[0, 0.036, 0.05], [-0.036, 0.05, 0.0], [-0.052, 0.034, -0.03]]));
      gp.scale.setScalar(1.25); gp.position.set(x, 0.0, z); gp.rotation.y = rot; return gp;
    };
    g.add(one(-0.3, -1.05, 0.18)); g.add(one(-0.1, -1.0, 0.1));
    
  });

  // ================= STUDY =================
  const deskY = 0.76;
  let lampMat, lampPos = new W.Vector3(1.92, 1.07, BACK + 0.28);
  add('study_lamp', 'study', (g, it) => {
    const dark = plastic(0xf4f5f7, 0.3), blk = plastic(0x15181f, 0.4);
    g.add(cyl(0.07 * 1.15, 0.075 * 1.15, 0.022, blk, 2.07, deskY + 0.011, BACK + 0.28, 40));
    const curve = new W.CatmullRomCurve3([new W.Vector3(2.07, deskY + 0.02, BACK + 0.28), new W.Vector3(2.07, deskY + 0.2, BACK + 0.28), new W.Vector3(2.04, deskY + 0.3, BACK + 0.27), new W.Vector3(1.97, deskY + 0.34, BACK + 0.26)]);
    g.add(mesh(new W.TubeGeometry(curve, 40, 0.0085, 12), dark, 0, 0, 0));
    lampMat = new W.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0c4, emissiveIntensity: 0, roughness: 0.4 });
    const head = new W.Group(); head.position.set(1.93, deskY + 0.345, BACK + 0.26); head.rotation.z = -0.25;
    head.add(rbox(0.3, 0.032, 0.065, 0.014, dark, 0, 0, 0)); head.add(rbox(0.28, 0.006, 0.05, 0.003, lampMat, 0, -0.018, 0)); g.add(head);
    it.lampPos = new W.Vector3(1.93, deskY + 0.3, BACK + 0.26); it.setLamp = (on) => { lampMat.emissiveIntensity = on ? 3.2 : 0.0; };
    it.setLamp(false);
  });
  items.study_lamp.lampPos = items.study_lamp.lampPos || lampPos;
  add('study_notebooks', 'study', (g) => {
    const cols = [0x2a55f5, 0xff6b57, 0xffc933];
    cols.forEach((c, i) => {
      const nb = new W.Group(); nb.position.set(1.4 + (rnd() - 0.5) * 0.015, deskY + 0.009 + i * 0.0205, BACK + 0.3); nb.rotation.y = (rnd() - 0.5) * 0.25;
      nb.add(rbox(0.24, 0.0185, 0.32, 0.005, MS({ color: c, roughness: 0.65 }), 0, 0, 0));
      nb.add(rbox(0.232, 0.014, 0.312, 0.003, MS({ color: 0xf6f3ea, roughness: 0.9 }), 0.004, -0.002, 0.0));
      for (let k = 0; k < 13; k++) { const r = mesh(new W.TorusGeometry(0.0075, 0.0017, 8, 16), metal, -0.118, 0, -0.14 + k * 0.0235); r.rotation.x = Math.PI / 2; r.rotation.y = Math.PI / 2; nb.add(r); }
      g.add(nb);
    });
  });
  add('study_pens', 'study', (g) => {
    g.add(lathe([[0, 0], [0.05, 0], [0.052, 0.11], [0.047, 0.11], [0.045, 0.01], [0, 0.01]], MS({ color: 0x22262e, roughness: 0.4, metalness: 0.5 }), 1.68, deskY, BACK + 0.3, 48));
    const cols = [0x2a55f5, 0xff6b57, 0x2ec4a6, 0xffc933, 0x111111, 0xe83f8a, 0x2a55f5];
    cols.forEach((c, i) => {
      const a = i / cols.length * Math.PI * 2, tilt = 0.12 + (i % 3) * 0.07; const p = new W.Group();
      p.add(cyl(0.0055, 0.0055, 0.15, plastic(c, 0.35), 0, 0.075, 0, 12)); p.add(cyl(0.0058, 0.0058, 0.035, MS({ color: 0xf5f5f5, roughness: 0.4 }), 0, 0.17, 0, 12));
      const tip = mesh(new W.ConeGeometry(0.0055, 0.016, 12), plastic(0x333333), 0, -0.008, 0); tip.rotation.x = Math.PI; p.add(tip);
      p.position.set(1.68 + Math.sin(a) * 0.014, deskY + 0.03, BACK + 0.3 + Math.cos(a) * 0.014); p.rotation.set(Math.cos(a) * tilt, 0, -Math.sin(a) * tilt); g.add(p);
    });
  });
  add('study_organizer', 'study', (g) => {
    const wm = MS({ color: 0xeceff5, roughness: 0.35 }), ox = 1.9, oz = BACK + 0.3;
    g.add(rbox(0.3, 0.012, 0.15, 0.005, wm, ox, deskY + 0.006, oz));
    g.add(rbox(0.3, 0.07, 0.012, 0.004, wm, ox, deskY + 0.035, oz - 0.069)); g.add(rbox(0.3, 0.045, 0.012, 0.004, wm, ox, deskY + 0.0225, oz + 0.069));
    for (const dx of [-0.149, -0.05, 0.05, 0.149]) g.add(rbox(0.012, 0.06, 0.15, 0.004, wm, ox + dx, deskY + 0.03, oz));
    g.add(rbox(0.085, 0.045, 0.085, 0.004, MS({ color: 0xffd84a, roughness: 0.7 }), ox - 0.1, deskY + 0.034, oz));
    for (let i = 0; i < 7; i++) { const c = mesh(new W.TorusGeometry(0.009, 0.0012, 8, 20), metal, ox - 0.0 + (rnd() - 0.5) * 0.05, deskY + 0.016 + i * 0.0006, oz + (rnd() - 0.5) * 0.06); c.rotation.x = Math.PI / 2; c.rotation.z = rnd() * 3; g.add(c); }
    g.add(rbox(0.04, 0.012, 0.022, 0.004, MS({ color: 0xff6b57, roughness: 0.8 }), ox + 0.1, deskY + 0.018, oz));
    g.add(cyl(0.012, 0.012, 0.045, plastic(0x2a55f5), ox + 0.11, deskY + 0.03, oz + 0.02, 14));
  });

  // ================= KITCHEN =================
  const dy = 0.88, dz = BACK + 0.25;
  add('kitchen_plates', 'kitchen', (g) => {
    const pm = gloss(0xfbfbf8, { roughness: 0.12 });
    const prof = [[0, 0], [0.058 * S, 0], [0.075 * S, 0.006 * S], [0.108 * S, 0.016 * S], [0.108 * S, 0.0185 * S], [0.1 * S, 0.0185 * S], [0.075 * S, 0.009 * S], [0, 0.009 * S]];
    for (let i = 0; i < 4; i++) { const p = lathe(prof, pm, 0.14, dy + 0.0145 * S * i + 0.001, dz, 80); p.rotation.y = i; g.add(p); }
    const band = lathe([[0.093 * S, 0.0178 * S], [0.1 * S, 0.0187 * S], [0.1 * S, 0.0191 * S], [0.093 * S, 0.0191 * S]], MS({ color: 0x2a55f5, roughness: 0.3 }), 0.14, dy + 0.0145 * S * 3 + 0.001, dz, 80); g.add(band);
  });
  add('kitchen_bowl', 'kitchen', (g) => {
    const m = gloss(0x2a55f5, { side: W.DoubleSide, roughness: 0.1 });
    g.add(lathe([[0, 0], [0.036 * S, 0], [0.05 * S, 0.01 * S], [0.085 * S, 0.045 * S], [0.1 * S, 0.075 * S], [0.098 * S, 0.0775 * S], [0.083 * S, 0.048 * S], [0.048 * S, 0.014 * S], [0, 0.008 * S]], m, 0.4, dy, dz + 0.01, 80));
  });
  add('kitchen_mug', 'kitchen', (g) => {
    const m = gloss(0xff6b57, { side: W.DoubleSide, roughness: 0.15 });
    g.add(lathe([[0, 0], [0.04 * S, 0], [0.043 * S, 0.004 * S], [0.043 * S, 0.092 * S], [0.04 * S, 0.092 * S], [0.04 * S, 0.008 * S], [0, 0.008 * S]], m, 0.6, dy, dz, 60));
    const h = mesh(new W.TorusGeometry(0.03 * S, 0.0055 * S, 12, 28, Math.PI * 1.15), m, 0.6 + 0.043 * S, dy + 0.05 * S, dz); h.rotation.z = -Math.PI * 0.58; g.add(h);
    g.add(cyl(0.039 * S, 0.039 * S, 0.001, MS({ color: 0x2a1408, roughness: 0.15 }), 0.6, dy + 0.075 * S, dz, 40));
  });
  add('kitchen_utensils', 'kitchen', (g) => {
    const ux = 0.8; g.add(lathe([[0, 0], [0.046 * S, 0], [0.047 * S, 0.115 * S], [0.043 * S, 0.115 * S], [0.043 * S, 0.006 * S], [0, 0.006 * S]], MS({ color: 0xd9dce2, metalness: 1, roughness: 0.18, side: W.DoubleSide }), ux, dy, dz, 48));
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.28, t = 0.11 + (i % 2) * 0.06, p = new W.Group(); const len = (0.19 + (i % 3) * 0.02) * S;
      p.add(cyl(0.0042 * S, 0.0042 * S, len, metal, 0, len / 2, 0, 10));
      if (i % 2) { const sp = mesh(new W.SphereGeometry(0.02 * S, 20, 12), metal, 0, len + 0.012, 0); sp.scale.set(1, 1.4, 0.35); p.add(sp); }
      else { p.add(box(0.026 * S, 0.03 * S, 0.003, metal, 0, len + 0.01 * S, 0)); for (const dx of [-0.01, -0.0033, 0.0033, 0.01]) p.add(box(0.0028, 0.025 * S, 0.0028, metal, dx * S, len + 0.035 * S, 0)); }
      p.position.set(ux + Math.sin(a) * 0.016 * S, dy + 0.02, dz + Math.cos(a) * 0.016 * S); p.rotation.set(Math.cos(a) * t, 0, -Math.sin(a) * t); g.add(p);
    }
  });
  add('kitchen_containers', 'kitchen', (g) => {
    const clear = MP({ color: 0xdff0ff, transparent: true, opacity: 0.3, roughness: 0.04, metalness: 0, clearcoat: 1, side: W.DoubleSide, envMapIntensity: 1.6 });
    for (let i = 0; i < 2; i++) {
      const y = dy + i * 0.098 * S; g.add(rbox(0.17 * S, 0.075 * S, 0.12 * S, 0.012, clear, 0.99, y + 0.0375 * S, dz));
      g.add(rbox(0.175 * S, 0.022 * S, 0.125 * S, 0.01, plastic(i ? 0xffc933 : 0x2a55f5, 0.3), 0.99, y + 0.083 * S, dz));
      if (i === 0) g.add(rbox(0.15 * S, 0.035 * S, 0.1 * S, 0.01, MS({ color: 0xf5a05a, roughness: 0.8 }), 0.99, y + 0.02 * S, dz));
    }
  });

  // ================= LAUNDRY =================
  add('laundry_hamper', 'laundry', (g) => {
    const hx = -1.45, hz = -0.95, hh = 0.56;
    const tex = canvasTex(512, 256, (ctx, w, h) => { ctx.fillStyle = '#f3f4f6'; ctx.fillRect(0, 0, w, h); ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 3; for (let x = 0; x < w; x += 14) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 14, h); ctx.stroke(); } for (let x = 0; x < w; x += 14) { ctx.beginPath(); ctx.moveTo(x + 14, 0); ctx.lineTo(x, h); ctx.stroke(); } });
    const m = MS({ map: tex, roughness: 0.85, side: W.DoubleSide, bumpMap: tex, bumpScale: 0.6 });
    g.add(mesh(new W.CylinderGeometry(0.235, 0.205, hh, 64, 1, true), m, hx, hh / 2, hz));
    g.add(mesh(new W.CircleGeometry(0.205, 40), MS({ color: 0xe9ebef, roughness: 0.9 }), hx, 0.004, hz)); g.children[g.children.length - 1].rotation.x = -Math.PI / 2;
    const rim = mesh(new W.TorusGeometry(0.236, 0.012, 12, 64), MS({ color: 0x7a8394, roughness: 0.4 }), hx, hh, hz); rim.rotation.x = Math.PI / 2; g.add(rim);
    const rim2 = mesh(new W.TorusGeometry(0.206, 0.012, 12, 64), MS({ color: 0x7a8394, roughness: 0.4 }), hx, 0.01, hz); rim2.rotation.x = Math.PI / 2; g.add(rim2);
    for (const s of [-1, 1]) { const h = mesh(new W.TorusGeometry(0.05, 0.007, 8, 20, Math.PI), MS({ color: 0x7a8394, roughness: 0.4 }), hx + s * 0.235, hh - 0.08, hz); h.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; g.add(h); }
    const cl = [[0x2a55f5, -0.07, 0.1], [0xff6b57, 0.07, 0.06], [0xf2d38a, 0.0, 0.12], [0x8aa0c9, -0.02, -0.07]];
    cl.forEach(([c, dx, dz], i) => g.add(mesh(softBox(0.2, 0.09, 0.17, 0.035, [20, 8, 16], (v) => { v.y += 0.02 * Math.sin(v.x * 30 + i) * (v.y > 0 ? 1 : 0); }), fab(c, [6, 6], 0.6), hx + dx, hh + 0.03 + i * 0.012, hz + dz)));
  });
  add('laundry_bag', 'laundry', (g) => {
    const tex = canvasTex(256, 256, (ctx, w, h) => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.fillStyle = '#d7dce6'; for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 4; x < w; x += 8) { ctx.beginPath(); ctx.arc(x + 2, y + 2, 2.2, 0, 7); ctx.fill(); } });
    const bag = new W.Group();
    bag.add(mesh(softBox(0.3, 0.4, 0.06, 0.028, [20, 28, 6], (v, w, h, d) => { v.z += 0.025 * (1 - (v.x / (w / 2)) ** 2) * (1 - (v.y / (h / 2)) ** 2) * Math.sign(v.z || 1); }), MS({ map: tex, roughness: 0.9, bumpMap: tex, bumpScale: 0.4 }), 0, 0.2, 0));
    bag.add(box(0.3, 0.018, 0.075, plastic(0x2a55f5, 0.5), 0, 0.395, 0)); const zip = box(0.012, 0.03, 0.01, metal, 0.12, 0.372, 0.036); bag.add(zip);
    bag.position.set(-1.12, 0, -1.0); bag.rotation.set(-0.2, 0.25, 0.3); bag.position.y = 0.02; g.add(bag);
  });
  add('laundry_pods', 'laundry', (g) => {
    const jx = -0.72, jz = -1.2, r = 0.1, h = 0.2;
    const jar = MP({ color: 0xeaf4ff, transparent: true, opacity: 0.2, roughness: 0.03, clearcoat: 1, side: W.DoubleSide, envMapIntensity: 1.5, depthWrite: false });
    g.add(mesh(new W.CylinderGeometry(r, r, h, 56, 1, true), jar, jx, h / 2, jz)); g.add(mesh(new W.CircleGeometry(r, 40), jar, jx, 0.003, jz)); g.children[g.children.length - 1].rotation.x = -Math.PI / 2;
    const cols = [0x2a55f5, 0xff6b57, 0x2ec4a6, 0xffffff, 0xffc933];
    for (let i = 0; i < 46; i++) {
      const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * (r - 0.03), y = 0.018 + rnd() * (h * 0.68);
      const p = mesh(new W.SphereGeometry(0.03, 18, 12), gloss(cols[i % 5], { roughness: 0.2 }), jx + Math.cos(a) * rr, y, jz + Math.sin(a) * rr); p.scale.set(1, 0.7, 1.2); p.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3); g.add(p);
    }
    g.add(cyl(r + 0.006, r + 0.006, 0.04, plastic(0x2a55f5, 0.35), jx, h + 0.018, jz, 56)); g.add(cyl(r + 0.008, r + 0.008, 0.008, plastic(0x1639c4, 0.35), jx, h + 0.04, jz, 56));
  });

  // ================= CLEAN =================
  add('clean_spray', 'clean', (g) => {
    const sx = 0.4, sz = -1.3;
    const body = MP({ color: 0xbff0d4, transparent: true, opacity: 0.85, roughness: 0.15, clearcoat: 1 });
    g.add(lathe([[0, 0], [0.04 * S, 0], [0.043 * S, 0.01], [0.043 * S, 0.12 * S], [0.03 * S, 0.15 * S], [0.016 * S, 0.17 * S], [0, 0.17 * S]], body, sx, 0, sz, 40));
    g.add(cyl(0.0165 * S, 0.0165 * S, 0.03, plastic(0xffffff, 0.35), sx, 0.18 * S, sz, 24));
    const head = rbox(0.05 * S, 0.034 * S, 0.026 * S, 0.008, plastic(0xffffff, 0.3), sx + 0.01, 0.2 * S, sz); g.add(head);
    g.add(cyl(0.006, 0.006, 0.03, plastic(0xffffff, 0.3), sx + 0.04 * S, 0.2 * S, sz, 12)); g.children[g.children.length - 1].rotation.z = Math.PI / 2;
    const trig = rbox(0.012, 0.05, 0.016, 0.004, plastic(0xff6b57, 0.4), sx + 0.014, 0.168 * S, sz); trig.rotation.z = 0.35; g.add(trig);
    g.add(cyl(0.0435 * S, 0.0435 * S, 0.06 * S, MS({ color: 0x2a55f5, roughness: 0.4 }), sx, 0.07 * S, sz, 40));
  });
  add('clean_wipes', 'clean', (g) => {
    const x = 0.78, z = -1.25;
    g.add(cyl(0.05 * S, 0.05 * S, 0.19 * S, MS({ color: 0xf6f7fa, roughness: 0.35 }), x, 0.095 * S, z, 48));
    g.add(cyl(0.05 * S, 0.05 * S, 0.06 * S, plastic(0x2a55f5, 0.35), x, 0.19 * S + 0.03 * S, z, 48)); g.add(cyl(0.012, 0.012, 0.008, plastic(0xffc933, 0.3), x, 0.19 * S + 0.065 * S, z + 0.0, 20));
    g.add(cyl(0.0505 * S, 0.0505 * S, 0.035 * S, plastic(0xffc933, 0.4), x, 0.09 * S, z, 48));
    for (let i = 0; i < 3; i++) g.add(mesh(softBox(0.04, 0.003, 0.05, 0.0012, [4, 1, 4]), MS({ color: 0xffffff, roughness: 1 }), x + (i - 1) * 0.006, 0.25 * S + i * 0.012, z + 0.0));
  });
  add('clean_broom', 'clean', (g) => {
    const b = new W.Group(); const pivot = new W.Group();
    const wd = MS({ map: woodTexture('#c8985a', '#8a5f2c', '#e5c28a', { w: 256, h: 256, streaks: 160 }), roughness: 0.5 });
    pivot.add(cyl(0.0125, 0.0125, 1.32, wd, 0, 0.7, 0, 20));
    const bristle = canvasTex(256, 128, (ctx, w, h) => { ctx.fillStyle = '#e0b33a'; ctx.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 3) { ctx.fillStyle = `rgba(${90 + rnd() * 80},${60 + rnd() * 50},10,.5)`; ctx.fillRect(x, 0, 1.5, h); } });
    pivot.add(rbox(0.3, 0.05, 0.05, 0.012, plastic(0x2a55f5, 0.5), 0, 0.075, 0));
    pivot.add(mesh(softBox(0.3, 0.13, 0.05, 0.01, [14, 6, 3], (v, w, h) => { v.x *= 1 + 0.12 * (1 - (v.y + h / 2) / h) ; }), MS({ map: bristle, roughness: 0.95, bumpMap: bristle, bumpScale: 1.5 }), 0, 0.005, 0));
    pivot.add(mesh(new W.TorusGeometry(0.02, 0.004, 8, 16), plastic(0x2a55f5), 0, 1.33, 0));
    pivot.position.set(1.5, 1.12, BACK + 0.045); g.add(pivot);
    g.add(cyl(0.006, 0.006, 0.05, metal, 1.5, 2.44, BACK + 0.025, 10)).rotation; g.children[g.children.length - 1].rotation.x = Math.PI / 2;
    const dp = new W.Group();
    const shp = new W.Shape(); shp.moveTo(-0.13, 0); shp.lineTo(0.13, 0); shp.lineTo(0.1, 0.26); shp.lineTo(-0.1, 0.26); shp.closePath();
    const pg = new W.ExtrudeGeometry(shp, { depth: 0.012, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 3 }); pg.rotateX(-Math.PI / 2 + 0.06);
    dp.add(mesh(pg, plastic(0xff6b57, 0.35), 0, 0.006, 0)); dp.add(box(0.26, 0.05, 0.008, plastic(0xff6b57, 0.35), 0, 0.03, 0.0));
    dp.add(mesh(new W.TorusGeometry(0.03, 0.006, 8, 20, Math.PI), plastic(0xff6b57, 0.4), 0, 0.12, 0.25)); dp.children[dp.children.length - 1].visible = false;
    dp.rotation.x = Math.PI / 2; dp.position.set(1.86, 1.72, BACK + 0.03); g.add(dp);
    g.add(cyl(0.006, 0.006, 0.05, metal, 1.86, 1.76, BACK + 0.02, 10)); g.children[g.children.length - 1].rotation.x = Math.PI / 2;
  });
  add('clean_bags', 'clean', (g) => {
    const bx = 1.3, bz = -1.15;
    g.add(lathe([[0, 0], [0.145, 0], [0.16, 0.38], [0.155, 0.38], [0.14, 0.02], [0, 0.02]], MS({ color: 0xf4f5f8, roughness: 0.45, side: W.DoubleSide }), bx, 0, bz, 56));
    const liner = lathe([[0.15, 0.37], [0.172, 0.34], [0.17, 0.27], [0.162, 0.27], [0.162, 0.37]], MS({ color: 0x16181d, roughness: 0.35, side: W.DoubleSide }), bx, 0, bz, 56); g.add(liner);
    g.add(mesh(new W.TorusGeometry(0.162, 0.008, 10, 56), MS({ color: 0xdfe3ea, roughness: 0.4 }), bx, 0.38, bz)); g.children[g.children.length - 1].rotation.x = Math.PI / 2;
    g.add(mesh(new W.CircleGeometry(0.15, 40), MS({ color: 0x0f1116, roughness: 0.6 }), bx, 0.335, bz)); g.children[g.children.length - 1].rotation.x = -Math.PI / 2;
    const roll = new W.Group(); roll.add(cyl(0.045, 0.045, 0.14, MS({ color: 0x15171c, roughness: 0.3 }), 0, 0, 0, 36)); roll.add(cyl(0.025, 0.025, 0.142, MS({ color: 0xc9a46c, roughness: 0.9 }), 0, 0, 0, 20)); roll.add(cyl(0.0455, 0.0455, 0.03, plastic(0x2a55f5, 0.5), 0.0, 0.0, 0, 36));
    roll.rotation.z = Math.PI / 2; roll.position.set(1.0, 0.045, -0.95); roll.rotation.y = 0.6; roll.scale.setScalar(1.25); roll.position.y = 0.057; g.add(roll);
  });

  return items;
}
