// 二维码编码：从 vendor 里的 qrcode 核心拿到矩阵（移植自原开源项目）
import QrCore from './vendor-qr/core/qrcode.js';
import AlignmentPattern from './vendor-qr/core/alignment-pattern.js';

export const QUIET_ZONE = 4;

function buildReservedMask(size, version) {
  const reserved = new Uint8Array(size * size);
  const mark = (row, col) => {
    if (row >= 0 && row < size && col >= 0 && col < size) reserved[row * size + col] = 1;
  };
  const markBlock = (row0, col0, h, w) => {
    for (let r = row0; r < row0 + h; r += 1)
      for (let c = col0; c < col0 + w; c += 1) mark(r, c);
  };
  markBlock(0, 0, 9, 9);
  markBlock(0, size - 8, 9, 8);
  markBlock(size - 8, 0, 8, 9);
  for (let i = 0; i < size; i += 1) { mark(6, i); mark(i, 6); }
  const coords = AlignmentPattern.getRowColCoords(version);
  const last = coords.length - 1;
  for (let i = 0; i < coords.length; i += 1) {
    for (let j = 0; j < coords.length; j += 1) {
      const onFinder = (i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0);
      if (onFinder) continue;
      markBlock(coords[i] - 2, coords[j] - 2, 5, 5);
    }
  }
  if (version >= 7) {
    markBlock(0, size - 11, 6, 3);
    markBlock(size - 11, 0, 3, 6);
  }
  return reserved;
}

export function buildQrMatrix(text, { errorCorrectionLevel = 'H', minVersion = 1 } = {}) {
  let qr = QrCore.create(text || ' ', { errorCorrectionLevel });
  if (qr.version < minVersion) {
    qr = QrCore.create(text || ' ', { errorCorrectionLevel, version: minVersion });
  }
  const size = qr.modules.size;
  const bits = qr.modules.data;
  const reserved = buildReservedMask(size, qr.version);

  const finder = new Uint8Array(size * size);
  const markFinder = (row0, col0) => {
    for (let r = row0; r < row0 + 7; r += 1)
      for (let c = col0; c < col0 + 7; c += 1) finder[r * size + c] = 1;
  };
  markFinder(0, 0);
  markFinder(0, size - 7);
  markFinder(size - 7, 0);

  const data = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const i = row * size + col;
      if (bits[i] && !reserved[i]) data.push({ row, col });
    }
  }
  return { size, version: qr.version, boardCells: size + QUIET_ZONE * 2, bits, reserved, finder, data };
}

/** 把二维码矩阵画到一个 canvas 上（用于分享弹窗 / 导出 PNG）。 */
export function drawQr(canvas, text, { dark = '#0e4a34', light = '#ffffff', margin = 4 } = {}) {
  const m = buildQrMatrix(text);
  const total = m.size + margin * 2;
  const scale = Math.max(1, Math.floor(canvas.width / total));
  const size = total * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const off = Math.round((canvas.width - size) / 2);
  ctx.fillStyle = dark;
  for (let r = 0; r < m.size; r += 1) {
    for (let c = 0; c < m.size; c += 1) {
      if (m.bits[r * m.size + c]) {
        ctx.fillRect(off + (c + margin) * scale, off + (r + margin) * scale, scale, scale);
      }
    }
  }
  return m;
}