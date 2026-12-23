// 圣诞树二维码 · 原版 diorama 精细树 + 二维码变形 + 签名球
// 视觉核心 = 原版 createDiorama：evergreen 松针簇、9 层树、礼物、彩球、雪地底板
import * as THREE from '../assets/vendor/three.module.min.js';
import { buildQrMatrix, QUIET_ZONE } from '../assets/qr.js';
import { createDiorama, BASE_HALF, STAR_TOP, TREE_YAW } from './orig/diorama.js';

const TAU = Math.PI * 2;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

const HALF_PI = Math.PI / 2;
const START = { yaw: 0.72, pitch: 0.46 };

export function createTree(canvas, { shareUrl }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);   // 背景透明，露出圣诞夜景层

  const scene = new THREE.Scene();
  scene.fog = null;
  // 用正交相机（跟原版 tree-qr 一致，取景不依赖透视深度）
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 1000);

  // 原版取景：按二维码模块数 size 自动 framе，俯视时收成正方形
  const HALF_PI = Math.PI / 2;
  function borderOf(size) {
    return Math.max(QUIET_ZONE + 1, Math.ceil((BASE_HALF - 0.5) * size) + 1);
  }
  function frameCamera(size, aspect, t, orbit) {
    const elevation = THREE.MathUtils.lerp(orbit.elevation, HALF_PI, t);
    const yaw = orbit.yaw * (1 - t);
    camera.rotation.set(-elevation, yaw, 0, 'YXZ');
    const fit = Math.min(Math.PI / 4, Math.max(Math.abs(yaw), (1 - t) * Math.PI / 4));
    const half = BASE_HALF * (Math.cos(fit) + Math.sin(fit));
    const floor = half * Math.sin(elevation);
    const bottom = -floor - 0.06 * Math.cos(elevation);
    const top = Math.max(STAR_TOP * Math.cos(elevation), floor);
    // 原版 margin：俯视时把视野扩到含静区的二维码大小
    // 俯视时（t→1）视野要正好框住整张二维码（38 格 + 静区）
    // camera.left = -height*aspect/2 → 水平视野宽 = height*aspect
    // 俯视时让水平视野 = 二维码世界宽度，二维码就铺满屏幕
    const qrWorld = size + 2 * QUIET_ZONE;
    const qrHeight = Math.max(qrWorld, qrWorld / aspect) * 1.15;   // 竖直视野 ≥ qrWorld
    const sideHeight = size * (top - bottom) * 1.085;
    const height = THREE.MathUtils.lerp(sideHeight, qrHeight, Math.pow(t, 2));
    const center = size * (bottom + top) / 2;
    camera.position.set(0, center, 4 * size).applyQuaternion(camera.quaternion);
    camera.left = -height * aspect / 2;
    camera.right = -camera.left;
    camera.top = height / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
  }
  // ---------- 相机（正交，原版取景） ----------
  const orbit = { yaw: 0.72, elevation: 0.20 };   // elevation 0=平视, PI/2=俯视
  const target = { yaw: 0.72, elevation: 0.20 };
  let qrSizeWorld = 37;
  let viewAspect = 1;

  function applyCamera() {
    // 俯视程度：elevation 接近 HALF_PI 时 t→1
    const t = clamp01((orbit.elevation - 0.55) / (HALF_PI - 0.55));
    // 俯视时 yaw 归零（二维码正对屏幕）
    const yaw = orbit.yaw * (1 - Math.pow(t, 3));
    frameCamera(qrSizeWorld, viewAspect, t, { yaw, elevation: orbit.elevation });
  }
  window.__camDebug = () => ({ left: camera.left, right: camera.right, qrSizeWorld, viewAspect, orbitEl: orbit.elevation });


  // ---------- 建 diorama（原版精细树） ----------
  let model = null;
  let style = 'classic';
  function buildModel() {
    if (model) { model.dispose(); scene.remove(model.scene); }
    const m = buildQrMatrix(shareUrl || 'https://xmas.tree', { minVersion: 4 });
    qrSizeWorld = m.size;
    model = createDiorama(m, style);
    scene.add(model.scene);
    return m;
  }
  // 原版 diorama 的装饰接口
  function decorate(kind) {
    try { if (model && model.decorate) model.decorate(kind); } catch (e) { console.warn('decorate', e); }
  }
  // ---------- 俯视时二维码显现 ----------
  // 原版 diorama 本身在俯视时就会显示成二维码（树冠格子地面）。
  // 我们需要的是“从树 → 二维码”的连续变形：俯视时隐藏树、显示二维码平面
  const qrCanvas = document.createElement('canvas');
  qrCanvas.width = qrCanvas.height = 984;  // 41 格 × 24px，整数格
  const qrCtx = qrCanvas.getContext('2d');
  const qrTexture = new THREE.CanvasTexture(qrCanvas);
  qrTexture.colorSpace = THREE.SRGBColorSpace;
  qrTexture.flipY = false;   // canvas y 向下；不改会上下颠倒 → 扫码读错
  const qrPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: qrTexture, transparent: false, opacity: 1, depthWrite: true })
  );
  qrPlane.rotation.x = -Math.PI / 2;
  qrPlane.position.y = 0.02;
  scene.add(qrPlane);

  function paintQr(text) {
    const m = buildQrMatrix(text || 'https://xmas.tree', { minVersion: 4 });
    const margin = QUIET_ZONE;
    const total = m.size + margin * 2;
    const cell = Math.floor(qrCanvas.width / total);
    qrCtx.fillStyle = '#ffffff';
    qrCtx.fillRect(0, 0, qrCanvas.width, qrCanvas.height);
    qrCtx.fillStyle = '#0e3a2a';
    for (let r = 0; r < m.size; r++)
      for (let c = 0; c < m.size; c++)
        if (m.bits[r * m.size + c])
          qrCtx.fillRect((c + margin) * cell, (r + margin) * cell, cell, cell);
    qrTexture.needsUpdate = true;
    // 二维码平面按画布的 total 模块数铺满
    const world = total;
    qrPlane.scale.set(world, world, 1);
    // 调试
    window.__qrDebug = {
      text, size: m.size, version: m.version,
      ones: Array.from(m.bits).filter(Boolean).length,
      total, cell,
      canvasW: qrCanvas.width,
    };
    window.__qrCanvas = qrCanvas;
  }

  // ---------- 签名球（挂饰上，点击放大） ----------
  const signGroup = new THREE.Group();
  scene.add(signGroup);
  const signBalls = [];
  const BALL_R = 1.1;   // 与 diorama 的 size 尺度匹配

  function makeSignBall(item) {
    // 挂名装饰球：金色发光大球（跟普通红/金小彩球不一样）
    item = item || {};
    const color = new THREE.Color(0xffc64d);
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R * 1.35, 18, 14),
      new THREE.MeshStandardMaterial({
        color, emissive: color.clone().multiplyScalar(0.75), emissiveIntensity: 1.5,
        roughness: 0.2, metalness: 0.5,
      })
    );
    // 外层光晕
    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(BALL_R * 1.75, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.18, depthWrite: false })
    );
    const c = document.createElement('canvas');
    c.width = 256; c.height = 80;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'rgba(255,255,255,0.94)';
    roundRect(ctx, 2, 6, 252, 68, 18); ctx.fill();
    ctx.strokeStyle = '#d9a23a'; ctx.lineWidth = 3;
    roundRect(ctx, 2, 6, 252, 68, 18); ctx.stroke();
    ctx.fillStyle = '#2a2a2a';
    ctx.font = 'bold 30px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText((item.name || '匿名').slice(0, 10), 128, 42);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, transparent: true, depthTest: false,
    }));
    sprite.scale.set(6.0, 1.85, 1);
    sprite.visible = true;   // 名字默认显示在球上
    const g = new THREE.Group();
    g.add(ball);
    g.add(halo);
    g.add(sprite);
    sprite.position.set(0, -0.065, 0);
    return { g, ball, halo, sprite };
  }

  function setSignatures(list, videoList = []) {
    signBalls.forEach((s) => {
      signGroup.remove(s.g);
      s.ball.geometry.dispose(); s.ball.material.dispose();
      s.halo?.geometry.dispose(); s.halo?.material.dispose();
      s.sprite.material.map?.dispose(); s.sprite.material.dispose();
    });
    signBalls.length = 0;
    (list || []).forEach((item, i) => {
      const { g, ball, halo, sprite } = makeSignBall(item);
      ball.userData.signIndex = i;
      halo.userData.signIndex = i;
      ball.userData.signName = item.name;
      halo.userData.signName = item.name;
      // 挂在 diorama 的树冠表面（9 层，每层半径与高度都随 size 缩放）
      const sz = qrSizeWorld;
      const layerIdx = (i * 3) % 9;                       // 分布在 9 层
      const tierR = (0.49 - 0.053 * layerIdx) * sz;        // 该层半径
      const tierY = (0.247 + 0.104 * layerIdx) * sz;       // 该层高度
      const a = i * 2.399963;
      const r = tierR * 1.02;                              // 挂在树冠表面外侧
      const y = tierY + 0.2 * sz * (0.4 + 0.2 * (i % 3));
      g.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      g.userData = { name: item.name, index: i };
      ball.userData.signIndex = i;
      signGroup.add(g);
      signBalls.push({ g, ball, halo, sprite, item, basePos: g.position.clone() });
    });
    signGroup.visible = true;
  }

  // ---------- 点击放大 ----------
  const raycaster = new THREE.Raycaster();
  const mouse = new THREE.Vector2();
  let enlarged = null;

  function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(mouse, camera);
    const hits = raycaster.intersectObjects(signBalls.flatMap((s) => [s.ball, s.halo]), false);
    if (hits.length) {
      const hit = hits[0].object;
      const i = hit.userData.signIndex;
      return signBalls.find((s) => s.g.userData.index === i && (hit.userData.signName ? s.g.userData.name === hit.userData.signName : true)) || signBalls.find((s) => s.g.userData.index === i) || null;
    }
    return null;
  }
  function enlargeSign(s) {
    if (enlarged === s) return;
    if (enlarged) { enlarged.sprite.scale.set(6.0, 1.85, 1); }
    enlarged = s;
    s.sprite.visible = true;
    s.sprite.scale.set(14, 4.4, 1);
    s._grow = 0;
  }
  function shrinkEnlarged() {
    if (!enlarged) return;
    enlarged.sprite.scale.set(6.0, 1.85, 1);
    enlarged = null;
  }

  // ---------- 俯视 morph ----------
  let morph = 0, morphTarget = 0;

  function applyMorph() {
    const m = clamp01(morph);
    // 树模型：先淡出（m 0→0.55），完全消失后才露出二维码平面
    if (model) {
      model.scene.visible = m < 0.55;
      model.scene.traverse((o) => {
        if (o.material && o.material.opacity !== undefined) {
          o.material.transparent = true;
          o.material.opacity = Math.max(0, 1 - m * 1.8);
        }
      });
    }
    // 二维码平面：树没了才出现（0.5→1），白色底板完全不透明
    const qrO = clamp01((m - 0.5) / 0.5);
    qrPlane.material.opacity = 1;
    qrPlane.material.transparent = false;
    qrPlane.material.depthWrite = true;
    qrPlane.visible = qrO > 0.001;
    signGroup.visible = m < 0.45;
  }

  // ---------- 开场动画 ----------
  const introCount = 1200;
  const iPos = new Float32Array(introCount * 3);
  const iStart = new Float32Array(introCount * 3);
  const iEnd = new Float32Array(introCount * 3);
  const iCol = new Float32Array(introCount * 3);
  for (let i = 0; i < introCount; i++) {
    const a = Math.random() * TAU;
    const rad = 2.0 + Math.random() * 2.4;
    iStart[i * 3] = Math.cos(a) * rad;
    iStart[i * 3 + 1] = 0.5 + (Math.random() - 0.5) * 2.6;
    iStart[i * 3 + 2] = Math.sin(a) * rad * 0.55;
    // 终点：树冠表面
    const tt = Math.random();
    const y = 0.2 + tt * 1.0;
    const rr = 0.52 * (1 - tt * 0.85) * (0.7 + Math.random() * 0.3);
    const aa = Math.random() * TAU;
    iEnd[i * 3] = Math.cos(aa) * rr;
    iEnd[i * 3 + 1] = y;
    iEnd[i * 3 + 2] = Math.sin(aa) * rr;
    iPos[i * 3] = iStart[i * 3]; iPos[i * 3 + 1] = iStart[i * 3 + 1]; iPos[i * 3 + 2] = iStart[i * 3 + 2];
    const f = Math.random();
    iCol[i * 3] = 0.15 + f * 0.1; iCol[i * 3 + 1] = 0.55 + f * 0.2; iCol[i * 3 + 2] = 0.35;
  }
  const iGeo = new THREE.BufferGeometry();
  iGeo.setAttribute('position', new THREE.BufferAttribute(iPos, 3));
  iGeo.setAttribute('color', new THREE.BufferAttribute(iCol, 3));
  const iMat = new THREE.PointsMaterial({
    size: 0.02, vertexColors: true, transparent: true, opacity: 0.95,
    sizeAttenuation: true, depthWrite: false,
  });
  const iPoints = new THREE.Points(iGeo, iMat);
  scene.add(iPoints);

  let introTime = 0, introDone = false;
  const INTRO_DURATION = 3.0;

  function updateIntro(dt) {
    introTime += dt;
    const k = clamp01(introTime / INTRO_DURATION);
    for (let i = 0; i < introCount; i++) {
      const i3 = i * 3;
      const e = ease(k);
      iPos[i3] = iStart[i3] + (iEnd[i3] - iStart[i3]) * e;
      iPos[i3 + 1] = iStart[i3 + 1] + (iEnd[i3 + 1] - iStart[i3 + 1]) * e;
      iPos[i3 + 2] = iStart[i3 + 2] + (iEnd[i3 + 2] - iStart[i3 + 2]) * e;
    }
    iGeo.attributes.position.needsUpdate = true;
    iPoints.rotation.y += dt * 0.2;
    iMat.opacity = k > 0.72 ? 1 - (k - 0.72) / 0.28 : 0.95;
    if (k >= 1) {
      iPoints.visible = false;
      introDone = true;
    }
  }

  // ---------- 尺寸 ----------
  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    viewAspect = w / Math.max(1, h);
  }
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---------- 初始化 ----------
  buildModel();
  decorate('balls');
  paintQr(shareUrl || 'https://xmas.tree');
  if (model) model.scene.visible = false;

  // ---------- 渲染循环 ----------
  const clock = new THREE.Clock();
  let raf = 0;

  function frame() {
    const dt = Math.min(0.05, clock.getDelta());
    const time = clock.elapsedTime;

    if (!introDone) updateIntro(dt);
    if (introDone && model && !model.scene.visible && morph < 0.6) {
      model.scene.visible = true;
    }

    orbit.yaw += (target.yaw - orbit.yaw) * 0.12;
    orbit.elevation += (target.elevation - orbit.elevation) * 0.12;
    applyCamera();

    const overhead = THREE.MathUtils.smoothstep(orbit.elevation, 0.9, 1.35);
    morphTarget = overhead;
    morph += (morphTarget - morph) * 0.1;
    applyMorph();

    for (const s of signBalls) {
      s.g.position.y = s.basePos.y + Math.sin(time * 1.1 + s.g.userData.index) * 0.004;
      if (s.halo) s.halo.material.opacity = 0.14 + Math.sin(time * 2 + s.g.userData.index) * 0.06;
      const pop = s === enlarged ? 1.12 : 1;
      s.ball.scale.setScalar(pop);
      s.g.children.forEach((c) => { if (c !== s.sprite) { c.userData.signIndex = s.g.userData.index; c.userData.signName = s.g.userData.name; } });
      if (s === enlarged) {
        s._grow = Math.min(1, (s._grow || 0) + dt * 4);
        const k = ease(s._grow);
        s.sprite.scale.set(6.0 + (14 - 6.0) * k, 1.85 + (4.4 - 1.85) * k, 1);
      }
    }

    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  // ---------- 对外接口 ----------
  const api = {
    setSignatures,
    setShareUrl(url) {
      if (!url) return;
      const m = buildQrMatrix(url, { minVersion: 4 });
      qrSizeWorld = m.size;
      if (model) { model.dispose(); scene.remove(model.scene); }
      model = createDiorama(m, style);
      scene.add(model.scene);
      decorate('balls');
      paintQr(url);
    },
    orbitBy(dYaw, dPitch) {
      target.yaw += dYaw;
      target.elevation = THREE.MathUtils.clamp(target.elevation + dPitch, 0.06, 1.5);
      if (enlarged && Math.abs(dPitch) > 0.01) shrinkEnlarged();
    },
    setPitch(p) { target.elevation = THREE.MathUtils.clamp(p, 0.06, 1.5); },
    getPitch() { return orbit.elevation; },
    isOverhead() { return orbit.elevation > 1.12; },
    clickAt(clientX, clientY) {
      const s = pickAt(clientX, clientY);
      if (s) { enlargeSign(s); return s.item; }
      shrinkEnlarged();
      return null;
    },
    signScreenPositions() {
      const rect = canvas.getBoundingClientRect();
      return signBalls.map((s) => {
        const v = s.g.position.clone();
        s.g.getWorldPosition(v);
        v.project(camera);
        return {
          name: s.g.userData.name,
          x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
          y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
        };
      });
    },
    setMorph(v) { morphTarget = v; morph = v; applyMorph(); },
    skipIntro() { introDone = true; iPoints.visible = false; },
  };
  if (typeof window !== 'undefined') {
    window.__xmasTree = api;
    window.__xmasDebug = () => ({
      left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom,
      pos: camera.position.toArray(), rot: [camera.rotation.x, camera.rotation.y, camera.rotation.z],
      qrSizeWorld, viewAspect, orbit: { ...orbit },
    });
  }
  return api;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}