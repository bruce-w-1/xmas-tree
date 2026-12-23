// 圣诞树前端主逻辑：连接 API、处理签名/祝福/分享、拖拽旋转
import { createTree } from './tree.js';
import { drawQr } from '../assets/qr.js';

const $ = (id) => document.getElementById(id);

const API = {
  async tree() {
    const r = await fetch('/api/tree', { cache: 'no-store' });
    return r.json();
  },
  async sign(payload) {
    const r = await fetch('/api/sign', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return r.json();
  },
  async wish(payload) {
    const r = await fetch('/api/wish', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return r.json();
  },
  async uploadVideo(payload) {
    const r = await fetch('/api/video', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return r.json();
  },
};

let stage = null;
let signatures = [];
let wishes = [];
let videos = [];
let pendingPhoto = null;   // dataURL
let pendingPos = 'auto';
let activeSign = null;     // 当前弹窗查看的签名

const state = { name: '', };

// ---------------- toast ----------------
let toastTimer = 0;
function toast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------------- 弹窗控制 ----------------
function openSheet(id) { $(id).classList.add('open'); $(id).setAttribute('aria-hidden', 'false'); }
function closeSheet(id) { $(id).classList.remove('open'); $(id).setAttribute('aria-hidden', 'true'); }

document.querySelectorAll('.sheet').forEach((sheet) => {
  sheet.addEventListener('click', (e) => {
    if (e.target === sheet) closeSheet(sheet.id);
    if (e.target.closest('[data-close]')) closeSheet(sheet.id);
  });
});

// ---------------- 渲染签名列表 ----------------
function renderList() {
  const ul = $('signList');
  ul.innerHTML = '';
  const list = signatures.slice().reverse();
  if (!list.length) {
    ul.innerHTML = '<li style="justify-content:center;color:var(--ink-dim)">还没有人签名，来做第一个吧</li>';
    return;
  }
  for (const item of list) {
    const li = document.createElement('li');
    const badge = document.createElement('span');
    badge.className = 'who-badge';
    if (item.photo) {
      const img = document.createElement('img');
      img.src = item.photo;
      img.alt = '';
      badge.appendChild(img);
    } else {
      badge.textContent = (item.name || '?').slice(0, 1);
    }
    const who = document.createElement('span');
    who.className = 'who';
    who.textContent = item.name;
    const msg = document.createElement('span');
    msg.className = 'msg';
    msg.textContent = item.pos === 'top' ? '挂在树顶' : item.pos === 'bottom' ? '挂在树底' : item.pos === 'mid' ? '挂在树身' : '';
    const time = document.createElement('span');
    time.className = 'time';
    time.textContent = relTime(item.ts);
    li.append(badge, who, msg, time);
    li.style.cursor = 'pointer';
    li.addEventListener('click', () => openSignDetail(item));
    ul.appendChild(li);
  }
}

// ---------------- 签名详情弹窗（照片 + 视频 + 上传视频） ----------------
function openSignDetail(item) {
  activeSign = item;
  renderSignDetail(item);
  openSheet('sheetDetail');
}

function mediaFor(name) {
  return videos.filter((v) => v.target === name);
}

function renderSignDetail(item) {
  if (!item) return;
  $('detailName').textContent = item.name || '匿名';
  $('detailTime').textContent = `${relTime(item.ts)}挂上树`;
  const media = mediaFor(item.name);

  // 照片
  const photoBox = $('detailPhoto');
  photoBox.innerHTML = '';
  if (item.photo) {
    const img = document.createElement('img');
    img.src = item.photo;
    img.alt = item.name;
    photoBox.appendChild(img);
    photoBox.classList.add('has-photo');
  } else {
    photoBox.classList.remove('has-photo');
    photoBox.innerHTML = '<span class="empty-media">没有上传照片</span>';
  }

  // 视视频
  const videoBox = $('detailVideos');
  videoBox.innerHTML = '';
  if (!media.length) {
    videoBox.innerHTML = '<span class="empty-media">还没有视频，来加一段吧</span>';
  } else {
    for (const v of media) {
      const wrap = document.createElement('div');
      wrap.className = 'video-item';
      const video = document.createElement('video');
      video.src = v.url;
      video.controls = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.setAttribute('playsinline', '');
      wrap.appendChild(video);
      const meta = document.createElement('span');
      meta.className = 'video-meta';
      meta.textContent = `${v.name || '朋友'} 上传 · ${relTime(v.ts)}`;
      wrap.appendChild(meta);
      videoBox.appendChild(wrap);
    }
  }
  $('detailVideoBtn').dataset.name = item.name;
}

$('detailVideoBtn').addEventListener('click', () => $('detailVideoInput').click());
$('detailVideoInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  if (file.size > 36 * 1024 * 1024) { toast('视频太大了（限 36MB）'); return; }
  if (!/^video\//.test(file.type)) { toast('请选择视频文件'); return; }

  const btn = $('detailVideoBtn');
  btn.disabled = true;
  btn.textContent = '上传中…';
  try {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const res = await API.uploadVideo({ name: activeSign.name, video: dataUrl, mime: file.type, size: file.size });
    if (!res.ok) { toast(res.error || '上传失败'); return; }
    toast('视频已挂上树 🎬');
    await refreshTree();
  } catch (err) {
    toast('上传失败，检查网络');
  } finally {
    btn.disabled = false;
    btn.textContent = '上传视频';
  }
});

function relTime(ts) {
  const d = Date.now() - ts;
  if (d < 60000) return '刚刚';
  if (d < 3600000) return Math.floor(d / 60000) + '分钟前';
  if (d < 86400000) return Math.floor(d / 3600000) + '小时前';
  return Math.floor(d / 86400000) + '天前';
}

// ---------------- 刷新数据 ----------------
async function refreshTree() {
  try {
    const data = await API.tree();
    signatures = data.signatures || [];
    wishes = data.wishes || [];
    videos = data.videos || [];
    pumpDanmaku();
    $('signCount').textContent = `${signatures.length} 人已签名`;
    stage?.setSignatures(signatures, videos);
    stage?.setShareUrl(wishUrl());
    renderList();
    if (activeSign) {
      activeSign = signatures.find((s) => s.name === activeSign.name) || activeSign;
      renderSignDetail(activeSign);
    }
  } catch (e) {
    console.warn('tree load failed', e);
  }
}

// ---------------- 提交签名 ----------------
async function submitSign() {
  const name = $('nameInput').value.trim();
  if (!name) { toast('先写个名字吧'); $('nameInput').focus(); return; }
  if (name.length > 16) { toast('名字最多 16 个字'); return; }

  const btn = $('submitSignBtn');
  btn.disabled = true;
  btn.textContent = '正在挂上…';

  try {
    const res = await API.sign({ name, photo: pendingPhoto, pos: pendingPos });
    if (!res.ok) { toast(res.error || '提交失败'); return; }
    await refreshTree();
    closeSheet('sheetAdd');
    toast('已挂上树 🎄');
  } catch (e) {
    toast('网络开小差了，再试一次');
  } finally {
    btn.disabled = false;
    btn.textContent = '挂上树';
  }
}

// ---------------- 照片选择 ----------------
$('photoBtn').addEventListener('click', () => $('photoInput').click());
$('photoInput').addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  if (file.size > 900 * 1024) { toast('照片太大了（限 900KB）'); e.target.value = ''; return; }

  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = reader.result;
    pendingPhoto = dataUrl;
    const box = $('avatarPreview');
    box.innerHTML = '';
    const img = document.createElement('img');
    img.src = dataUrl;
    box.appendChild(img);
    toast('照片已选好');
  };
  reader.readAsDataURL(file);
});

// ---------------- 位置选择 ----------------
$('pickRow').addEventListener('click', (e) => {
  const btn = e.target.closest('.pick');
  if (!btn) return;
  $('pickRow').querySelectorAll('.pick').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  pendingPos = btn.dataset.pos;
});

// ---------------- 祝福 ----------------
$('submitWishBtn').addEventListener('click', async () => {
  const text = $('wishInput').value.trim();
  if (!text) { toast('写一句祝福吧'); return; }
  try {
    const res = await API.wish({ text });
    if (!res.ok) { toast(res.error || '提交失败'); return; }
    toast('祝福已经飘起来了 ✨');
    closeSheet('sheetWish');
    $('wishInput').value = '';
    // 立刻让新祝福飘过去（不用等轮询）
    if (res.item) {
      danmakuSeen.add(res.item.id);
      spawnDanmaku(res.item);
    }
    await refreshTree();
  } catch (e) {
    toast('网络开小差了');
  }
});

// ---------------- 祝福弹幕 ----------------
// 祝福不再用列表/弹窗展示，而是像弹幕一样从右向左飘过圣诞背景
const danmakuLayer = $('danmakuLayer');
const danmakuSeen = new Set();      // 已经飘过的祝福 id
const danmakuActive = [];           // 正在飘的弹幕（用于行选择）

function spawnDanmaku(wish, opts = {}) {
  if (!wish || !wish.text) return;
  const text = String(wish.text).slice(0, 40);
  const el = document.createElement('div');
  el.className = 'danmaku';
  el.textContent = (wish.by ? `${wish.by}：` : '') + text;

  // 随机字号 / 颜色 / 速度，避免所有弹幕一个样
  const size = 15 + Math.random() * 9;
  el.style.fontSize = size.toFixed(0) + 'px';
  const tints = ['#fff3d0', '#ffe1a8', '#d9ecff', '#fff', '#ffd76a'];
  el.style.color = tints[Math.floor(Math.random() * tints.length)];
  const dur = 16 + Math.random() * 10;
  el.style.animationDuration = dur.toFixed(1) + 's';

  // 选一条"不重叠"的轨道：按垂直位置挑一个空闲的
  const h = danmakuLayer.clientHeight || window.innerHeight;
  const topPct = 10 + Math.random() * 62;      // 10%~72% 高度区间
  el.style.top = topPct.toFixed(1) + '%';
  el.style.left = '100%';
  if (opts.delay) el.style.animationDelay = opts.delay + 's';

  danmakuLayer.appendChild(el);
  danmakuActive.push(el);
  el.addEventListener('animationend', () => {
    el.remove();
    const i = danmakuActive.indexOf(el);
    if (i >= 0) danmakuActive.splice(i, 1);
  });
}

function pumpDanmaku() {
  // 把还没飘过的祝福陆续放出来
  for (const w of wishes) {
    if (danmakuSeen.has(w.id)) continue;
    danmakuSeen.add(w.id);
    spawnDanmaku(w);
  }
}

// 每隔几秒再随机重播一条旧祝福，让背景一直有弹幕
let danmakuReplayIdx = 0;
function replayDanmaku() {
  if (!wishes.length) return;
  const w = wishes[danmakuReplayIdx % wishes.length];
  danmakuReplayIdx++;
  spawnDanmaku(w);
}

// ---------------- 分享 ----------------
function shareLink() {
  const base = location.origin + location.pathname;
  const parts = [`s=${encodeURIComponent(state.name || '一棵圣诞树')}`];
  if (wishes.length) parts.push(`w=${encodeURIComponent(wishes[wishes.length - 1].text)}`);
  return `${base}wish.html#${parts.join('&')}`;
}

function openShare() {
  const url = shareLink();
  $('shareLink').textContent = url;
  drawQr($('shareQr'), url, { dark: '#0e4a34', light: '#ffffff', margin: 4 });
  // 异步生成一个更好的 QR（更清晰）
  requestAnimationFrame(() => {
    const c = $('shareQr');
    c.width = c.height = 360;
    drawQr(c, url, { dark: '#0e4a34', light: '#ffffff', margin: 4 });
  });
  openSheet('sheetShare');
}

$('copyLinkBtn').addEventListener('click', async () => {
  const url = $('shareLink').textContent;
  try {
    await navigator.clipboard.writeText(url);
    toast('链接已复制，发给朋友吧');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = url; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); document.body.removeChild(ta);
    toast('链接已复制');
  }
});

// ---------------- 绑定按钮 ----------------
$('addBtn').addEventListener('click', () => openSheet('sheetAdd'));
$('signBtn').addEventListener('click', () => openSheet('sheetList'));
$('listAddBtn').addEventListener('click', () => { closeSheet('sheetList'); openSheet('sheetAdd'); });
$('shareBtn').addEventListener('click', openShare);
$('wishBtn').addEventListener('click', () => {
  const input = $('wishInput');
  input.value = input.value || '';
  openSheet('sheetWish');
});
$('submitSignBtn').addEventListener('click', submitSign);

$('nameInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) submitSign();
});
$('wishInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) $('submitWishBtn').click();
});

// ---------------- 拖拽旋转 ----------------
const canvas = $('tree');
let drag = null;

canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  if (stage?.skipIntro) stage.skipIntro();
  canvas.setPointerCapture(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
});

canvas.addEventListener('pointermove', (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const dx = e.clientX - drag.x;
  const dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
  drag.x = e.clientX;
  drag.y = e.clientY;
  const k = 0.006;
  stage?.orbitBy(dx * k, dy * k);
});

canvas.addEventListener('pointerup', (e) => {
  if (drag?.id !== e.pointerId) return;
  const wasClick = !drag.moved;
  drag = null;
  // 没有拖动 = 点击：命中名字球就放大它
  if (wasClick && stage?.clickAt) {
    const item = stage.clickAt(e.clientX, e.clientY);
    if (item && item.name) openSignDetail(item);
  }
});

canvas.addEventListener('pointercancel', () => { drag = null; });

// 双击：自动转到俯视/回正（二维码态 ↔ 树）
canvas.addEventListener('dblclick', () => {
  if (stage?.isOverhead()) stage.setPitch(0.22);
  else stage.setPitch(1.45);
});

// 键盘：方向键
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
    e.preventDefault();
    if (e.key === 'ArrowLeft') stage?.orbitBy(-0.12, 0);
    if (e.key === 'ArrowRight') stage?.orbitBy(0.12, 0);
    if (e.key === 'ArrowUp') stage?.orbitBy(0, 0.08);
    if (e.key === 'ArrowDown') stage?.orbitBy(0, -0.08);
  }
});

// 二维码里放的地址 = 祝福页（wish.html），带最近的祝福与签名
function wishUrl() {
  const base = location.origin + location.pathname.replace(/index\.html$/, '');
  const parts = [];
  if (wishes.length) parts.push('w=' + encodeURIComponent(wishes[wishes.length - 1].text));
  if (signatures.length) parts.push('s=' + encodeURIComponent(signatures[signatures.length - 1].name));
  return base + 'wish.html' + (parts.length ? '#' + parts.join('&') : '');
}
// ---------------- 启动 ----------------
async function boot() {
  stage = createTree(canvas, { shareUrl: wishUrl() });

  await refreshTree();
  stage.setSignatures(signatures);

  // 加载完成后隐藏 loading
  const loading = $('loading');
  loading.classList.add('hide');
  setTimeout(() => { loading.style.display = 'none'; }, 600);

  // 每 10 秒轮询一次，保持多人实时同步
  setInterval(refreshTree, 10000);

  // 背景弹幕：新祝福陆续飘过；之后每几秒再播一条旧的，让背景一直有字
  pumpDanmaku();
  setTimeout(function loop() {
    replayDanmaku();
    setTimeout(loop, 3600);
  }, 2500);

  // 支持 URL 里带 w= 参数时直接把祝福显示在提示条上
  const m = /[#&?]w=([^&]*)/.exec(location.hash + '&' + location.search);
  if (m) {
    try {
      const t = decodeURIComponent(m[1]);
      if (t) $('hint').textContent = `✨ ${t}`;
    } catch {}
  }
}

boot();