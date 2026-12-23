// 圣诞树 · 多人共享版  后端（Node 内置 http，零依赖）
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(__dirname, 'app');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'tree.json');
const PORT = Number(process.env.PORT || 8123);
const HOST = process.env.HOST || '0.0.0.0';

const MAX_PHOTO = 5000000; // 5MB dataURL
const MAX_VIDEO = 40000000; // 40MB（短视频）
const MAX_VIDEOS = 500;
const MAX_SIGS = 600;
const MAX_WISHES = 200;
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const MIMES_BY_EXT = {
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime',
  '.m4v': 'video/x-m4v', '.ogv': 'video/ogg', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp',
};

// ---------------- 数据 ----------------
let tree = { signatures: [], wishes: [], videos: [] };

function load() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      tree = JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
      if (!Array.isArray(tree.signatures)) tree.signatures = [];
      if (!Array.isArray(tree.wishes)) tree.wishes = [];
      if (!Array.isArray(tree.videos)) tree.videos = [];
    }
  } catch (e) {
    console.error('[load]', e.message);
  }
}
load();

let saveTimer = null;
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DATA_FILE, JSON.stringify(tree), 'utf-8');
    } catch (e) {
      console.error('[save]', e.message);
    }
  }, 150);
}

// ---------------- 工具 ----------------
function send(res, code, type, body) {
  const buf = typeof body === 'string' ? Buffer.from(body) : body;
  res.writeHead(code, {
    'Content-Type': type,
    'Content-Length': buf.length,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
  });
  res.end(buf);
}
const json = (res, code, obj) => send(res, code, 'application/json; charset=utf-8', JSON.stringify(obj));

function readBody(req, limit = MAX_PHOTO + 400000, binary = false) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    const tooBig = () => { const e = new Error('payload too large'); e.status = 413; reject(e); req.destroy(); };
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { tooBig(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      resolve(binary ? buf : buf.toString('utf-8'));
    });
    req.on('error', reject);
  });
}

// 把 dataURL 存成真实文件，返回可访问路径（部署公网后就是普通文件 URL）
function saveMediaDataUrl(dataUrl, kind) {
  if (typeof dataUrl !== 'string') return null;
  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const mime = m[1].toLowerCase();
  const ok = kind === 'video'
    ? /^video\/(mp4|webm|quicktime|x-m4v|ogg)$/.test(mime)
    : /^image\/(jpeg|png|webp|gif|avif)$/.test(mime);
  if (!ok) return null;
  const ext = {
    'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov',
    'video/x-m4v': '.m4v', 'video/ogg': '.ogv', 'image/jpeg': '.jpg',
    'image/png': '.png', 'image/webp': '.webp', 'image/gif': '.gif', 'image/avif': '.avif',
  }[mime] || (kind === 'video' ? '.mp4' : '.jpg');
  const buf = Buffer.from(m[2], 'base64');
  if (kind === 'video' && buf.length > MAX_VIDEO) throw Object.assign(new Error('视频太大了'), { status: 413 });
  if (kind === 'image' && buf.length > MAX_PHOTO) throw Object.assign(new Error('照片太大了'), { status: 413 });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}${ext}`;
  fs.writeFileSync(path.join(MEDIA_DIR, name), buf);
  return '/media/' + name;
}

function sanitizeMediaItem(body, kind) {
  const id = typeof body.id === 'string' ? body.id : null;
  return {
    id,
    name: String(body.name ?? '').trim().slice(0, 16) || '匿名',
    url: typeof body.url === 'string' && /^\/media\/[a-zA-Z0-9._-]+$/.test(body.url) ? body.url : null,
    mime: typeof body.mime === 'string' ? body.mime.slice(0, 60) : '',
    size: Number.isFinite(body.size) ? body.size : 0,
    ts: Date.now(),
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

function safeJoin(base, rel) {
  const norm = path.normalize(rel).replace(/^([/\\])+/, '');
  const full = path.join(base, norm);
  return full.startsWith(base) ? full : null;
}

// ---------------- 路由 ----------------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  // 预检
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    });
    res.end();
    return;
  }

  try {
    // ---- API ----
    if (pathname === '/api/tree' && req.method === 'GET') {
      return json(res, 200, {
        signatures: tree.signatures,
        wishes: tree.wishes,
        videos: tree.videos || [],
        count: tree.signatures.length,
      });
    }

    if (pathname === '/api/sign' && req.method === 'POST') {
      const raw = await readBody(req);
      let body;
      try { body = JSON.parse(raw); } catch { return json(res, 400, { error: 'bad json' }); }

      const name = String(body.name ?? '').trim().slice(0, 16);
      if (!name) return json(res, 400, { error: '名字不能为空' });

      let photo = null;
      if (typeof body.photo === 'string' && body.photo.startsWith('data:image/')) {
        if (body.photo.length > MAX_PHOTO) return json(res, 413, { error: '照片太大了' });
        photo = saveMediaDataUrl(body.photo, 'image') || body.photo;
      }

      const pos = ['auto', 'top', 'mid', 'bottom'].includes(body.pos) ? body.pos : 'auto';
      const old = tree.signatures.find((s) => s.name === name);
      const item = {
        id: old?.id || (Date.now().toString(36) + Math.random().toString(36).slice(2, 7)),
        name,
        photo,
        pos,
        ts: Date.now(),
      };

      // 同名覆盖（每个人只占一个位置）
      const idx = tree.signatures.findIndex((s) => s.name === name);
      if (idx >= 0) tree.signatures[idx] = item;
      else tree.signatures.push(item);

      if (tree.signatures.length > MAX_SIGS) tree.signatures = tree.signatures.slice(-MAX_SIGS);
      saveSoon();
      return json(res, 200, { ok: true, item, count: tree.signatures.length });
    }

    if (pathname === '/api/sign' && req.method === 'DELETE') {
      const raw = await readBody(req, 10000);
      let body;
      try { body = JSON.parse(raw); } catch { return json(res, 400, { error: 'bad json' }); }
      const id = String(body.id ?? '');
      const before = tree.signatures.length;
      tree.signatures = tree.signatures.filter((s) => s.id !== id);
      if (tree.signatures.length !== before) saveSoon();
      return json(res, 200, { ok: true, count: tree.signatures.length });
    }

    if (pathname === '/api/wish' && req.method === 'POST') {
      const raw = await readBody(req, 100000);
      let body;
      try { body = JSON.parse(raw); } catch { return json(res, 400, { error: 'bad json' }); }

      const text = String(body.text ?? '').trim().slice(0, 60);
      if (!text) return json(res, 400, { error: '祝福不能为空' });

      const item = { id: Date.now().toString(36), text, by: String(body.by ?? '').slice(0, 16), ts: Date.now() };
      tree.wishes.push(item);
      if (tree.wishes.length > MAX_WISHES) tree.wishes = tree.wishes.slice(-MAX_WISHES);
      saveSoon();
      return json(res, 200, { ok: true, item, count: tree.wishes.length });
    }

    if (pathname === '/api/wishes' && req.method === 'GET') {
      return json(res, 200, { wishes: tree.wishes });
    }

    // ---- 朋友上传视频（可针对某个名字，也可直接上传到树上） ----
    if (pathname === '/api/video' && req.method === 'POST') {
      const raw = await readBody(req, MAX_VIDEO * 1.5);
      let body;
      try { body = JSON.parse(raw); } catch { return json(res, 400, { error: 'bad json' }); }
      const targetName = String(body.name ?? '').trim().slice(0, 16);
      if (!targetName) return json(res, 400, { error: '缺少名字' });

      let url = null;
      if (typeof body.video === 'string') {
        url = saveMediaDataUrl(body.video, 'video');
        if (!url) return json(res, 415, { error: '请上传 mp4 / webm / mov 视频' });
      } else if (typeof body.url === 'string' && /^\/media\/[a-zA-Z0-9._-]+$/.test(body.url)) {
        url = body.url;
      }
      if (!url) return json(res, 400, { error: '没有收到视频' });

      const item = sanitizeMediaItem({ ...body, name: targetName }, 'video');
      item.url = url;
      // 视频记在对应签名下；签名还没创建时暂时挂到一个"待绑定"列表（由视频自带 name）
      tree.videos.push({ ...item, target: targetName });
      if (tree.videos.length > MAX_VIDEOS) tree.videos = tree.videos.slice(-MAX_VIDEOS);
      saveSoon();
      return json(res, 200, { ok: true, item });
    }

    if (pathname === '/api/videos' && req.method === 'GET') {
      const name = String(url.searchParams.get('name') ?? '').trim();
      const list = name ? tree.videos.filter((v) => v.target === name) : tree.videos;
      return json(res, 200, { videos: list.slice().reverse() });
    }

    if (pathname === '/api/video' && req.method === 'DELETE') {
      const raw = await readBody(req, 10000);
      let body;
      try { body = JSON.parse(raw); } catch { return json(res, 400, { error: 'bad json' }); }
      const id = String(body.id ?? '');
      const target = tree.videos.find((v) => v.id === id);
      tree.videos = tree.videos.filter((v) => v.id !== id);
      if (target?.url) {
        const f = safeJoin(MEDIA_DIR, target.url.replace(/^\/media\//, ''));
        if (f && fs.existsSync(f)) { try { fs.unlinkSync(f); } catch {} }
      }
      saveSoon();
      return json(res, 200, { ok: true, count: tree.videos.length });
    }

    // ---- 媒体文件 ----
    if (pathname.startsWith('/media/') && req.method === 'GET') {
      const rel = pathname.slice('/media/'.length);
      const file = safeJoin(MEDIA_DIR, rel);
      if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
        return send(res, 404, 'text/plain; charset=utf-8', 'Not found');
      }
      const ext = path.extname(file).toLowerCase();
      const stat = fs.statSync(file);
      const start = Number(req.headers.range?.match(/bytes=(\d+)-/)?.[1] || 0);
      const end = Math.min(stat.size - 1, stat.size);
      if (req.headers.range) {
        res.writeHead(206, {
          'Content-Type': MIMES_BY_EXT[ext] || 'application/octet-stream',
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': end - start + 1,
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*',
        });
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      return send(res, 200, MIMES_BY_EXT[ext] || 'application/octet-stream', fs.readFileSync(file));
    }

    // ---- 静态文件 ----
    let rel = pathname === '/' ? '/index.html' : pathname;
    const file = safeJoin(APP, rel);
    if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      return send(res, 404, 'text/plain; charset=utf-8', 'Not found');
    }
    const ext = path.extname(file).toLowerCase();
    const buf = fs.readFileSync(file);
    send(res, 200, MIME[ext] || 'application/octet-stream', buf);
  } catch (e) {
    console.error('[req]', e);
    json(res, 500, { error: 'server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`圣诞树服务已启动: http://localhost:${PORT}/`);
  console.log(`数据文件: ${DATA_FILE}`);
});