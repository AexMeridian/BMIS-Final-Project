import * as W from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { canvasTex, noise, rnd, setSeed, woodTexture, MS, MP, mesh, box, rbox, cyl, softBox, clamp } from './lib.js';
import { buildItems } from './items.js';

const SIZE = { w: 1600, h: 1200 };
const renderer = new W.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(SIZE.w, SIZE.h);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = W.VSMShadowMap;
renderer.toneMapping = W.ACESFilmicToneMapping; renderer.outputColorSpace = W.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new W.Scene();
const pmrem = new W.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// ---------- room geometry (meters). Back wall z=-2.6, x in [-2.2,2.2], floor y=0 ----------
const RW = 2.2, BACK = -2.6, H = 2.7, WIN = { x0: 0.05, x1: 1.15, y0: 1.1, y1: 2.2 };
const bg = new W.Group(); scene.add(bg);

setSeed(11);
const wallTex = canvasTex(2048, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#ecebe6'; ctx.fillRect(0, 0, w, h);
  const bw = w / 11, bh = h / 13.5;
  for (let r = 0; r < 14; r++) for (let c = -1; c < 12; c++) {
    const off = (r % 2) * bw / 2, x = c * bw + off, y = r * bh;
    const t = 232 + (rnd() - 0.5) * 7; ctx.fillStyle = `rgb(${t},${t - 1},${t - 5})`; ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4);
  }
  ctx.strokeStyle = '#c9c7c0'; ctx.lineWidth = 4;
  for (let r = 0; r <= 14; r++) { ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(w, r * bh); ctx.stroke(); }
  for (let r = 0; r < 14; r++) for (let c = -1; c < 12; c++) { const x = c * bw + (r % 2) * bw / 2; ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke(); }
  noise(ctx, w, h, 14, 2);
});
const wallBump = canvasTex(2048, 1024, (ctx, w, h) => {
  ctx.fillStyle = '#ccc'; ctx.fillRect(0, 0, w, h);
  const bw = w / 11, bh = h / 13.5; ctx.strokeStyle = '#444'; ctx.lineWidth = 6;
  for (let r = 0; r <= 14; r++) { ctx.beginPath(); ctx.moveTo(0, r * bh); ctx.lineTo(w, r * bh); ctx.stroke(); }
  for (let r = 0; r < 14; r++) for (let c = -1; c < 12; c++) { const x = c * bw + (r % 2) * bw / 2; ctx.beginPath(); ctx.moveTo(x, r * bh); ctx.lineTo(x, (r + 1) * bh); ctx.stroke(); }
  noise(ctx, w, h, 60, 2);
}, { srgb: false });
const wallMat = MS({ map: wallTex, bumpMap: wallBump, bumpScale: 1.2, roughness: 0.95 });

const floorTex = canvasTex(2048, 2048, (ctx, w, h) => {
  const planks = 24, pw = w / planks;
  for (let i = 0; i < planks; i++) {
    let y = -rnd() * 700;
    while (y < h) {
      const len = 520 + rnd() * 480, hue = rnd();
      const base = `rgb(${172 + hue * 22 | 0},${122 + hue * 20 | 0},${76 + hue * 14 | 0})`;
      ctx.fillStyle = base; ctx.fillRect(i * pw, y, pw, len);
      for (let s = 0; s < 70; s++) {
        ctx.strokeStyle = rnd() > 0.5 ? '#8a5a2c' : '#e7c28d'; ctx.globalAlpha = 0.05 + rnd() * 0.12; ctx.lineWidth = 0.6 + rnd() * 1.6;
        const x = i * pw + rnd() * pw; ctx.beginPath(); ctx.moveTo(x, y); for (let t = 0; t <= len; t += 40) ctx.lineTo(x + Math.sin(t * 0.02 + s) * 1.5, y + t); ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.fillStyle = '#6a4423'; ctx.globalAlpha = 0.5; ctx.fillRect(i * pw, y, pw, 2); ctx.globalAlpha = 1;
      y += len;
    }
    ctx.fillStyle = '#6a4423'; ctx.globalAlpha = 0.55; ctx.fillRect(i * pw, 0, 2.5, h); ctx.globalAlpha = 1;
  }
  noise(ctx, w, h, 10);
});
floorTex.repeat.set(1, 1);
const floorMat = MS({ map: floorTex, roughness: 0.33, metalness: 0 });

const white = MS({ color: 0xf7f7f4, roughness: 0.5 });
function wallBox(x0, x1, y0, y1) { // piece of back wall with world-aligned UVs
  const g = new W.BoxGeometry(x1 - x0, y1 - y0, 0.2); const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getX(i) + (x0 + x1) / 2 + RW) / (2 * RW), (p.getY(i) + (y0 + y1) / 2) / H);
  const m = mesh(g, wallMat, (x0 + x1) / 2, (y0 + y1) / 2, BACK - 0.1); bg.add(m); return m;
}
wallBox(-RW, WIN.x0, 0, H); wallBox(WIN.x1, RW, 0, H); wallBox(WIN.x0 - 0.02, WIN.x1 + 0.02, 0, WIN.y0).position.z -= 0.012; wallBox(WIN.x0 - 0.02, WIN.x1 + 0.02, WIN.y1, H).position.z -= 0.012;
function sideWall(x, rot) {
  const g = new W.PlaneGeometry(8, H); const m = mesh(g, wallMat, x, H / 2, BACK + 4); m.rotation.y = rot; bg.add(m);
}
sideWall(-RW, Math.PI / 2); sideWall(RW, -Math.PI / 2);
const floor = mesh(new W.PlaneGeometry(2 * RW, 8), floorMat, 0, 0, BACK + 4); floor.rotation.x = -Math.PI / 2; bg.add(floor);
const ceil = mesh(new W.PlaneGeometry(2 * RW, 8), MS({ color: 0xf3f2ee, roughness: 0.9 }), 0, H, BACK + 4); ceil.rotation.x = Math.PI / 2; ceil.receiveShadow = false; bg.add(ceil);
// baseboards
const bb = MS({ color: 0xf2f2ee, roughness: 0.5 });
bg.add(box(2 * RW, 0.1, 0.02, bb, 0, 0.05, BACK + 0.01)); bg.add(box(0.02, 0.1, 8, bb, -RW + 0.01, 0.05, BACK + 4)); bg.add(box(0.02, 0.1, 8, bb, RW - 0.01, 0.05, BACK + 4));

// window: frame, sill, sky
const wx = (WIN.x0 + WIN.x1) / 2, wy = (WIN.y0 + WIN.y1) / 2, ww = WIN.x1 - WIN.x0, wh = WIN.y1 - WIN.y0;
const fr = (w, h, d, x, y, z) => { const m = box(w, h, d, white, x, y, z); bg.add(m); };
fr(ww + 0.12, 0.06, 0.09, wx, WIN.y1 + 0.03, BACK + 0.03); fr(ww + 0.12, 0.06, 0.09, wx, WIN.y0 - 0.03 + 0.03, BACK + 0.03);
fr(0.06, wh, 0.09, WIN.x0 - 0.03, wy, BACK + 0.03); fr(0.06, wh, 0.09, WIN.x1 + 0.03, wy, BACK + 0.03);
fr(0.035, wh, 0.05, wx, wy, BACK - 0.02); fr(ww, 0.035, 0.05, wx, wy + 0.05, BACK - 0.02);
fr(ww + 0.3, 0.04, 0.16, wx, WIN.y0 - 0.02, BACK + 0.08);
const skyDay = canvasTex(512, 512, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#7fb6ee'); g.addColorStop(0.7, '#cfe6fb'); g.addColorStop(1, '#eaf4fb');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.filter = 'blur(8px)'; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.ellipse(60 + rnd() * 380, 70 + rnd() * 130, 60 + rnd() * 50, 16 + rnd() * 10, 0, 0, 7); ctx.fill(); }
  ctx.filter = 'blur(5px)';
  for (let i = 0; i < 44; i++) { const x = rnd() * w, y = h * 0.62 + rnd() * h * 0.4, r = 26 + rnd() * 46; ctx.fillStyle = `hsl(${105 + rnd() * 30},${38 + rnd() * 14}%,${22 + rnd() * 14}%)`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  ctx.filter = 'none';
}, {});
const skyNight = canvasTex(512, 512, (ctx, w, h) => {
  const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#050b2a'); g.addColorStop(1, '#233a8c'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff'; for (let i = 0; i < 90; i++) { ctx.globalAlpha = 0.4 + rnd() * 0.6; ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h * 0.7, 0.6 + rnd() * 1.4, 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.fillStyle = '#fff6c9'; ctx.shadowColor = '#fff6c9'; ctx.shadowBlur = 30; ctx.beginPath(); ctx.arc(380, 120, 30, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
  ctx.filter = 'blur(5px)'; for (let i = 0; i < 44; i++) { const x = rnd() * w, y = h * 0.64 + rnd() * h * 0.4, r = 26 + rnd() * 46; ctx.fillStyle = `hsl(225,35%,${6 + rnd() * 5}%)`; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); } ctx.filter = 'none';
}, {});
const skyMat = new W.MeshBasicMaterial({ map: skyDay, toneMapped: false });
const sky = mesh(new W.PlaneGeometry(2.6, 2.2), skyMat, wx, wy, BACK - 0.7, { cast: false, receive: false }); bg.add(sky);

// ----- bare university furniture -----
const woodMap = woodTexture('#d9b98a', '#8f6a3c', '#f0d9b0');
const wood = MS({ map: woodMap, roughness: 0.55 });
const woodDark = MS({ map: woodTexture('#9a6a3e', '#5d3c1d', '#c18c58'), roughness: 0.55 });
const vinyl = MS({ color: 0x6f8fb8, roughness: 0.38 });
// bed
const BED = { x0: -2.2, x1: -0.17, z0: BACK, z1: BACK + 0.97, top: 0.56 };
bg.add(rbox(2.07, 0.14, 1.0, 0.01, woodDark, -1.19, 0.28, BACK + 0.5));
for (const [x, z] of [[-2.17, BACK + 0.03], [-0.2, BACK + 0.03], [-2.17, BACK + 0.94], [-0.2, BACK + 0.94]]) bg.add(rbox(0.06, 0.24, 0.06, 0.008, woodDark, x, 0.12, z));
bg.add(rbox(0.05, 0.95, 1.0, 0.012, woodDark, -2.19, 0.55, BACK + 0.5));
bg.add(rbox(0.04, 0.5, 1.0, 0.01, woodDark, -0.16, 0.45, BACK + 0.5));
const mattress = mesh(softBox(2.03, 0.2, 0.95, 0.05, [60, 6, 28]), vinyl, -1.185, 0.46, BACK + 0.5); bg.add(mattress);
// dresser
bg.add(rbox(1.2, 0.04, 0.5, 0.008, wood, 0.5, 0.86, BACK + 0.25));
bg.add(rbox(1.16, 0.82, 0.46, 0.008, wood, 0.5, 0.41, BACK + 0.24));
for (const dy of [0.64, 0.28]) {
  bg.add(rbox(1.08, 0.3, 0.02, 0.006, woodDark, 0.5, dy, BACK + 0.475));
  bg.add(mesh(new W.SphereGeometry(0.022, 20, 14), MS({ color: 0xd9d9d9, metalness: 0.9, roughness: 0.25 }), 0.5, dy, BACK + 0.5));
}
// desk
bg.add(rbox(1.05, 0.04, 0.66, 0.008, wood, 1.675, 0.74, BACK + 0.33));
bg.add(rbox(0.04, 0.72, 0.62, 0.006, wood, 1.17, 0.36, BACK + 0.33));
bg.add(rbox(0.5, 0.7, 0.62, 0.006, wood, 1.94, 0.35, BACK + 0.31));
for (const dy of [0.6, 0.4, 0.2]) { bg.add(rbox(0.44, 0.17, 0.02, 0.005, woodDark, 1.94, dy, BACK + 0.62)); bg.add(mesh(new W.SphereGeometry(0.015, 16, 12), MS({ color: 0xd0d0d0, metalness: 0.9, roughness: 0.25 }), 1.94, dy, BACK + 0.64)); }
// wall outlet + switch
bg.add(box(0.075, 0.115, 0.012, white, 1.5, 0.3, BACK + 0.006)); for (const dy of [0.022, -0.022]) bg.add(box(0.012, 0.02, 0.006, MS({ color: 0x555 }), 1.5, 0.3 + dy, BACK + 0.014));
bg.add(box(0.075, 0.115, 0.012, white, -0.3, 1.2, BACK + 0.006)); bg.add(box(0.02, 0.05, 0.01, white, -0.3, 1.2, BACK + 0.016));

// ----- items (kit contents) -----
const items = buildItems({ BACK, BED, WIN, RW });
const itemRoot = new W.Group(); scene.add(itemRoot);
for (const it of Object.values(items)) itemRoot.add(it.group);

// ----- lights -----
const sun = new W.DirectionalLight(0xfff0d8, 3.2); sun.position.set(-1.5, 6, -8); sun.target.position.set(1.0, 0, -0.5);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); const sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 1; sc.far = 24;
sun.shadow.radius = 7; sun.shadow.blurSamples = 20; sun.shadow.bias = -0.0004; scene.add(sun, sun.target);
const key = new W.DirectionalLight(0xffffff, 0.8); key.position.set(0.6, 3.2, 6); scene.add(key, key.target); key.target.position.set(0, 0.8, -2);
const top = new W.DirectionalLight(0xffffff, 0.9); top.position.set(0.2, 7, 0.2); top.target.position.set(0, 0, -1.2);
top.castShadow = true; top.shadow.mapSize.set(2048, 2048); const tc = top.shadow.camera; tc.left = -4; tc.right = 4; tc.top = 4; tc.bottom = -4; tc.near = 1; tc.far = 14; top.shadow.radius = 14; top.shadow.blurSamples = 25; top.shadow.bias = -0.0003; scene.add(top, top.target);
const hemi = new W.HemisphereLight(0xe6efff, 0xb89a76, 0.55); scene.add(hemi);
const fill = new W.PointLight(0xfff4e6, 1.6, 12, 1.2); fill.position.set(0, 2.45, 0.6); scene.add(fill);
const lampLight = new W.PointLight(0xffd9a0, 0, 4, 2); lampLight.castShadow = true; lampLight.shadow.mapSize.set(1024, 1024); lampLight.shadow.radius = 6; lampLight.shadow.blurSamples = 12; scene.add(lampLight);

function setMode(mode) {
  const night = mode === 'night';
  skyMat.map = night ? skyNight : skyDay; skyMat.needsUpdate = true;
  scene.environmentIntensity = night ? 0.07 : 0.42;
  sun.color.set(night ? 0x7d98ff : 0xfff0d8); sun.intensity = night ? 0.5 : 3.8;
  key.color.set(night ? 0x8fa6ff : 0xffffff); key.intensity = night ? 0.12 : 0.55;
  top.intensity = night ? 0.1 : 1.1;
  hemi.color.set(night ? 0x3a4f9a : 0xe6efff); hemi.groundColor.set(night ? 0x20263f : 0xb89a76); hemi.intensity = night ? 0.22 : 0.3;
  fill.intensity = night ? 0.0 : 1.6;
  renderer.toneMappingExposure = night ? 1.25 : 0.95;
}

// ----- shadow-catcher swap so item layers keep only their own shadows -----
const catchMat = new W.ShadowMaterial({ opacity: 0.42, color: 0x0b1020 });
const bgMeshes = []; bg.traverse((o) => { if (o.isMesh) bgMeshes.push([o, o.material, o.castShadow]); });
function bgMode(m) { // 'normal' | 'catch'
  for (const [o, mat, cast] of bgMeshes) { if (o === sky) { o.visible = m === 'normal'; continue; } o.material = m === 'normal' ? mat : catchMat; o.castShadow = m === 'normal' ? cast : false; }
}

// ----- cameras -----
const roomCam = new W.PerspectiveCamera(43.5, 1600 / 1568, 0.1, 60);
roomCam.position.set(0, 1.55, 3.7); roomCam.lookAt(0, 1.55, BACK); roomCam.setViewOffset(1600, 1568, 0, 367, 1600, 1200);
function customCam(c) {
  const cam = new W.PerspectiveCamera(c.fov, SIZE.w / SIZE.h, 0.05, 60); cam.position.set(...c.pos); cam.lookAt(...c.look); return cam;
}

window.renderJob = async (job) => {
  // job: {mode:'day'|'night', visible:[itemIds] | 'all', only:itemId|null, catch:bool, cam:null|{pos,look,fov}, transparent:bool}
  setMode(job.mode);
  for (const [id, it] of Object.entries(items)) it.group.visible = job.only ? id === job.only : (job.visible === 'all' || (job.visible || []).includes(id));
  bgMode(job.only ? 'catch' : 'normal'); sun.castShadow = !job.only;
  const lampOn = job.mode === 'night' && (job.lampOn || (job.only || '').startsWith('study_'));
  lampLight.intensity = lampOn ? 2.4 : 0; lampLight.castShadow = !!lampOn; if (items.study_lamp) { lampLight.position.copy(items.study_lamp.lampPos); items.study_lamp.setLamp(lampOn); }
  renderer.setClearColor(0x000000, job.only ? 0 : 1);
  if (!job.only) renderer.setClearColor(job.mode === 'night' ? 0x0b1230 : 0xdde6f5, 1);
  renderer.render(scene, job.cam ? customCam(job.cam) : roomCam);
  return renderer.domElement.toDataURL(job.format === 'jpg' ? 'image/jpeg' : 'image/png', 0.93);
};
window.itemList = Object.entries(items).map(([id, it]) => ({ id, kit: it.kit }));
window.ready = true;
