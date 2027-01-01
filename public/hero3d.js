/* wahhid perfume — hero 3D flakon (barcha qurilmalarda). Sichqoncha/barmoq bilan sudrab aylantiriladi. */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const canvas = document.getElementById('stage');
const hero = document.getElementById('hero');
const hint = document.getElementById('hint');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = matchMedia('(max-width: 960px)');

function webglOK() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } }
if (!webglOK()) document.body.classList.add('no3d'); else init().catch(e => { console.error(e); document.body.classList.add('no3d'); });

async function init() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, mobile.matches ? 1.5 : 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x100f0d);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0.25, 9);

  /* ---------- fon (shisha orqasidan sinib ko'rinadi) ---------- */
  const backTex = new THREE.CanvasTexture(document.createElement('canvas'));
  backTex.colorSpace = THREE.SRGBColorSpace;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: backTex, toneMapped: false }));
  back.position.z = -6; scene.add(back);

  /* ---------- materiallar ---------- */
  const glass = new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.04, transmission: 1, thickness: 1.1, ior: 1.5,
    clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.5, specularIntensity: 1, attenuationColor: new THREE.Color('#fff4e2'), attenuationDistance: 5 });
  const liquidMat = new THREE.MeshPhysicalMaterial({ color: '#a35a12', roughness: 0.1, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.05,
    emissive: '#7a3600', emissiveIntensity: 0.45, envMapIntensity: 0.45 });
  const gold = new THREE.MeshStandardMaterial({ color: '#cfa96c', metalness: 1, roughness: 0.2, envMapIntensity: 1.4 });
  const capMat = new THREE.MeshPhysicalMaterial({ color: '#0a0a0a', metalness: 0.35, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.2 });

  /* ---------- flakon ---------- */
  const W = 1.7, H = 2.0, D = 1.0;
  const bottle = new THREE.Group();
  bottle.add(new THREE.Mesh(new RoundedBoxGeometry(W, H, D, 8, 0.17), glass));
  const liqH = 1.42;
  const liquid = new THREE.Mesh(new RoundedBoxGeometry(W - 0.26, liqH, D - 0.24, 6, 0.1), liquidMat);
  liquid.position.y = -H / 2 + 0.17 + liqH / 2; bottle.add(liquid);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.08, 64), gold); collar.position.y = H / 2 + 0.04; bottle.add(collar);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.16, 48), gold); neck.position.y = H / 2 + 0.16; bottle.add(neck);
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.12, 24), gold); nozzle.position.y = H / 2 + 0.3; bottle.add(nozzle);
  const capG = new THREE.Group(); capG.position.y = H / 2 + 0.24; bottle.add(capG);
  const ring = new THREE.Mesh(new RoundedBoxGeometry(1.0, 0.07, 0.68, 3, 0.03), gold); ring.position.y = 0.035; capG.add(ring);
  const cap = new THREE.Mesh(new RoundedBoxGeometry(0.96, 0.82, 0.64, 6, 0.09), capMat); cap.position.y = 0.07 + 0.41; capG.add(cap);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.44), new THREE.MeshStandardMaterial({ transparent: true, metalness: 0.75, roughness: 0.25, envMapIntensity: 1.6, depthWrite: false }));
  label.position.set(0, -0.1, D / 2 + 0.004); bottle.add(label);
  const labelBack = label.clone(); labelBack.material = label.material.clone(); labelBack.material.opacity = 0.35;
  labelBack.rotation.y = Math.PI; labelBack.position.z = -D / 2 - 0.004; bottle.add(labelBack);
  const rig = new THREE.Group(); rig.add(bottle); scene.add(rig);

  /* ---------- poydevor ---------- */
  const stand = new THREE.Group();
  stand.add(new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.62, 0.24, 128), new THREE.MeshPhysicalMaterial({ color: '#0e0d0c', roughness: 0.22, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 })));
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.012, 12, 160), gold); rim.rotation.x = Math.PI / 2; rim.position.y = 0.12; stand.add(rim);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshBasicMaterial({ map: radialTex(256, [[0, 'rgba(0,0,0,.85)'], [0.5, 'rgba(0,0,0,.35)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.125; stand.add(shadow);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.4), new THREE.MeshBasicMaterial({ map: radialTex(256, [[0, 'rgba(230,170,90,.55)'], [1, 'rgba(230,170,90,0)']]), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.rotation.x = -Math.PI / 2; glow.position.y = 0.127; stand.add(glow);
  scene.add(stand);

  /* ---------- oltin zarrachalar ---------- */
  const N = mobile.matches ? 140 : 260, pos = new Float32Array(N * 3), spd = new Float32Array(N);
  for (let i = 0; i < N; i++) { pos[i * 3] = (Math.random() - 0.5) * 6; pos[i * 3 + 1] = (Math.random() - 0.5) * 5; pos[i * 3 + 2] = (Math.random() - 0.5) * 4 - 1; spd[i] = 0.08 + Math.random() * 0.2; }
  const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const dotTex = radialTex(64, [[0, 'rgba(255,225,170,1)'], [1, 'rgba(255,225,170,0)']]);
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ size: 0.03, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  scene.add(dust);

  /* ---------- atir sepish (tuman) ---------- */
  const M = 220, mPos = new Float32Array(M * 3), mCol = new Float32Array(M * 3), mVel = new Float32Array(M * 3), mLife = new Float32Array(M).fill(9);
  const mistGeo = new THREE.BufferGeometry();
  mistGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3)); mistGeo.setAttribute('color', new THREE.BufferAttribute(mCol, 3));
  const mist = new THREE.Points(mistGeo, new THREE.PointsMaterial({ size: 0.12, map: radialTex(64, [[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.35)'], [1, 'rgba(255,255,255,0)']]),
    vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  mist.frustumCulled = false; scene.add(mist);
  let sprayT = -9, spun = 1;
  const tmp = new THREE.Vector3(), dir = new THREE.Vector3();
  function emit() {
    nozzle.getWorldPosition(tmp);
    dir.set(0, 0, 1).applyQuaternion(bottle.getWorldQuaternion(new THREE.Quaternion()));
    if (dir.z < 0.2) dir.set(0.25, 0, 1).normalize();            // doim tomoshabinga qarab sepiladi
    for (let i = 0; i < M; i++) {
      mPos[i * 3] = tmp.x; mPos[i * 3 + 1] = tmp.y + 0.05; mPos[i * 3 + 2] = tmp.z + 0.1;
      const s = 1.4 + Math.random() * 2.2, a = (Math.random() - 0.5) * 0.9, b = (Math.random() - 0.3) * 0.7;
      mVel[i * 3] = (dir.x + a) * s; mVel[i * 3 + 1] = (0.25 + b) * s; mVel[i * 3 + 2] = (dir.z + (Math.random() - 0.5) * 0.4) * s;
      mLife[i] = -Math.random() * 0.25;                              // biroz kechikish bilan chiqadi
    }
  }

  /* ---------- logo teksturasi ---------- */
  const logoCanvas = await window.goldLogo;
  await document.fonts.ready;
  label.material.map = labelBack.material.map = labelTexture(logoCanvas);
  label.material.needsUpdate = labelBack.material.needsUpdate = true;

  /* ---------- joylashuv (desktop: o'ngda, mobil: tepada markazda) ---------- */
  let baseY = -0.3;
  function layout() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const visH = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), visW = visH * camera.aspect;
    let x, s, fy;
    if (camera.aspect >= 1) { x = visW * 0.22; s = Math.min(0.86, Math.max(0.68, h / 1080)); baseY = -0.3; fy = 0.46; }
    else { x = 0; s = Math.min(0.5, visW / 5.4); const vis = document.querySelector('.hero .visual'); const cy = vis ? (vis.offsetTop + vis.offsetHeight * 0.44) / h : 0.25; baseY = camera.position.y + visH * (0.5 - cy) - 0.45 * s; fy = cy; }
    rig.position.x = x; rig.scale.setScalar(s);
    stand.position.set(x, baseY + (-H / 2 - 0.42) * s, 0); stand.scale.setScalar(s);
    const dist = camera.position.z - back.position.z;
    const bh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.02, bw = bh * camera.aspect;
    back.scale.set(bw, bh, 1);
    const c = backTex.image; c.width = 1024; c.height = Math.round(1024 / camera.aspect);
    const g = c.getContext('2d');
    g.fillStyle = '#100f0d'; g.fillRect(0, 0, c.width, c.height);
    const cx = (0.5 + x / visW) * c.width, cyy = c.height * fy;
    let gr = g.createRadialGradient(cx, cyy, 0, cx, cyy, Math.max(c.width, c.height) * 0.36);
    gr.addColorStop(0, '#4a3822'); gr.addColorStop(0.45, '#271e14'); gr.addColorStop(1, 'rgba(16,15,13,0)');
    g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height);
    gr = g.createLinearGradient(cx - 120, 0, cx + 120, 0);
    gr.addColorStop(0, 'rgba(255,220,160,0)'); gr.addColorStop(0.5, 'rgba(255,220,160,.07)'); gr.addColorStop(1, 'rgba(255,220,160,0)');
    g.fillStyle = gr; g.fillRect(cx - 120, 0, 240, c.height);
    backTex.needsUpdate = true;
  }
  layout();
  new ResizeObserver(layout).observe(canvas);

  /* ---------- boshqaruv ---------- */
  let mx = 0, my = 0, smx = 0, smy = 0, rotY = 0, vel = 0, dragging = false, lastX = 0, downX = 0, downY = 0, downT = 0, touched = false;
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const hit = e => { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera); return ray.intersectObject(rig, true).length > 0; };
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; } }, { passive: true });
  canvas.addEventListener('pointerdown', e => { dragging = true; lastX = downX = e.clientX; downY = e.clientY; downT = performance.now(); canvas.classList.add('drag'); });
  canvas.addEventListener('pointermove', e => {
    if (!dragging) { return; }
    const dx = e.clientX - lastX; lastX = e.clientX;
    vel = dx * 0.006; rotY += vel;
    if (Math.abs(rotY) > 0.4) done();
  });
  const end = e => {
    if (!dragging) return; dragging = false; canvas.classList.remove('drag');
    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    
  };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end); canvas.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') end(e); });
  function done() { if (!touched) { touched = true; if (hint) hint.style.opacity = 0; } }
  function spray() { if (performance.now() / 1000 - sprayT < 1.2) return; sprayT = performance.now() / 1000; spun = 0; done(); }

  /* ---------- sikl ---------- */
  let visible = true, running = false;
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; loop(); }).observe(hero);
  document.addEventListener('visibilitychange', loop);
  const clock = new THREE.Clock(), t0 = performance.now();
  const ease = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
  function frame() {
    if (!visible || document.hidden) { running = false; return; }
    requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    const intro = Math.min(1, (performance.now() - t0) / 2200), ei = 1 - Math.pow(1 - intro, 4);
    smx += (mx - smx) * 0.05; smy += (my - smy) * 0.05;
    if (!dragging) { vel *= 0.94; rotY += vel; rotY += (Math.round(rotY / (Math.PI * 2)) * Math.PI * 2 - rotY) * 0.012; }

    // sepish animatsiyasi: qopqoq ko'tariladi -> bosiladi (tuman) -> qopqoq qaytadi
    const st = performance.now() / 1000 - sprayT;
    const lift = st < 0 ? 0 : st < 0.35 ? ease(st / 0.35) : st < 1.6 ? 1 : 1 - ease((st - 1.6) / 0.5);
    capG.position.y = H / 2 + 0.24 + lift * 0.6;
    capG.position.x = lift * 0.45; capG.rotation.z = -lift * 0.35;
    if (st > 0.45 && !spun) { spun = 1; emit(); }
    const press = st > 0.4 && st < 0.7 ? Math.sin((st - 0.4) / 0.3 * Math.PI) : 0;
    nozzle.position.y = H / 2 + 0.3 - press * 0.05;
    const wob = st > 0 && st < 3 ? Math.sin(st * 9) * Math.exp(-st * 2) * 0.05 : 0;

    const sway = reduce ? 0 : Math.sin(t * 0.45) * 0.42;
    bottle.rotation.y = rotY + sway * (1 - lift * 0.7) + smx * 0.3 + (1 - ei) * -1.6;
    bottle.rotation.x = smy * 0.06 + (reduce ? 0 : Math.sin(t * 0.7) * 0.02) - press * 0.04;
    bottle.rotation.z = (reduce ? 0 : Math.sin(t * 0.5) * 0.015) - vel * 0.6 + wob;
    const bob = reduce ? 0 : Math.sin(t * 1.1) * 0.07;
    rig.position.y = baseY + (bob + (1 - ei) * -0.8) * rig.scale.x;
    shadow.material.opacity = 0.75 - bob * 1.5;
    glow.material.opacity = 0.55 + Math.sin(t * 1.1) * 0.12 + press * 0.4;

    const p = dustGeo.attributes.position.array;
    for (let i = 0; i < N; i++) { p[i * 3 + 1] += spd[i] * dt * 0.35; p[i * 3] += Math.sin(t * 0.3 + i) * 0.0008; if (p[i * 3 + 1] > 2.6) p[i * 3 + 1] = -2.6; }
    dustGeo.attributes.position.needsUpdate = true;
    dust.position.x = rig.position.x;

    let alive = false;
    for (let i = 0; i < M; i++) {
      const L = (mLife[i] += dt);
      if (L > 2.2) { mCol[i * 3] = mCol[i * 3 + 1] = mCol[i * 3 + 2] = 0; continue; }
      alive = true;
      if (L < 0) { mCol[i * 3] = mCol[i * 3 + 1] = mCol[i * 3 + 2] = 0; continue; }
      const k = Math.exp(-L * 2.6);
      mPos[i * 3] += mVel[i * 3] * k * dt; mPos[i * 3 + 1] += (mVel[i * 3 + 1] * k + 0.12) * dt; mPos[i * 3 + 2] += mVel[i * 3 + 2] * k * dt;
      const a = Math.min(1, L * 8) * (1 - L / 2.2) * 0.55;
      mCol[i * 3] = a; mCol[i * 3 + 1] = a * 0.9; mCol[i * 3 + 2] = a * 0.75;
    }
    if (alive) { mistGeo.attributes.position.needsUpdate = true; mistGeo.attributes.color.needsUpdate = true; }
    mist.visible = alive;

    renderer.render(scene, camera);
    if (!canvas.classList.contains('on')) canvas.classList.add('on');
  }
  function loop() { if (!running && visible && !document.hidden) { running = true; clock.getDelta(); frame(); } }
  loop();
}

function radialTex(size, stops) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'), gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function labelTexture(logo) {
  const c = document.createElement('canvas'); c.width = 640; c.height = 800;
  const g = c.getContext('2d');
  const goldGrad = () => { const gr = g.createLinearGradient(0, 0, c.width, 0); gr.addColorStop(0, '#a88450'); gr.addColorStop(0.45, '#f6e0b0'); gr.addColorStop(1, '#a88450'); return gr; };
  g.shadowColor = 'rgba(40,18,0,.55)'; g.shadowBlur = 10;
  if (logo) {
    const sz = 400, sx = logo.width * 0.12, sy = logo.height * 0.12, sw = logo.width * 0.76, sh = logo.height * 0.76;
    g.drawImage(logo, sx, sy, sw, sh, (c.width - sz) / 2, 70, sz, sz * sh / sw);
  } else { g.fillStyle = goldGrad(); g.font = 'italic 400 360px "Bodoni Moda", Didot, Georgia, serif'; g.textAlign = 'center'; g.fillText('W', c.width / 2, 400); }
  g.shadowBlur = 6; g.fillStyle = goldGrad(); g.textAlign = 'center';
  g.font = '400 64px "Bodoni Moda", Didot, Georgia, serif'; g.fillText('wahhid', c.width / 2, 590);
  g.font = '500 22px Inter, Arial, sans-serif'; if ('letterSpacing' in g) g.letterSpacing = '14px';
  g.fillText('PERFUME', c.width / 2 + 7, 640); g.fillRect(c.width / 2 - 40, 690, 80, 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
