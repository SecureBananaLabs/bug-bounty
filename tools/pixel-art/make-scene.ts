/**
 * Generates assets/pixel-art/crt-desk.png — an original 128x128 pixel-art
 * scene, reproducible byte-for-byte from this file.
 *
 * Subject: a retro CRT on a desk at night, phosphor glow on the wall, a small
 * cactus beside it. No external libraries; PNG is written by hand so the asset
 * has no build dependency.
 *
 *   bun tools/pixel-art/make-scene.ts
 */
import { deflateSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const W = 128;
const H = 128;
const px = new Uint8Array(W * H * 4);

const put = (x: number, y: number, [r, g, b, a = 255]: number[]) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 4;
  px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
};

const rect = (x0: number, y0: number, x1: number, y1: number, c: number[]) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, c);
};

/** Rounded rectangle: corner pixels are cut by radius. */
const roundRect = (x0: number, y0: number, x1: number, y1: number, r: number, c: number[]) => {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = Math.min(x - x0, x1 - x);
      const dy = Math.min(y - y0, y1 - y);
      if (dx < r && dy < r && (r - dx) ** 2 + (r - dy) ** 2 > r * r) continue;
      put(x, y, c);
    }
  }
};

// --- wall: deep indigo, dithered so it does not read as a flat fill
const wallTop = [26, 27, 46];
const wallBottom = [20, 21, 38];
for (let y = 0; y < 96; y++) {
  const t = y / 96;
  const base = wallTop.map((v, i) => Math.round(v + (wallBottom[i] - v) * t));
  for (let x = 0; x < W; x++) {
    const dither = (x + y) % 2 === 0 ? 1 : 0;
    put(x, y, [base[0] + dither, base[1] + dither, base[2] + dither]);
  }
}

// --- phosphor glow: the screen lights the wall behind it
const glow = [34, 66, 52];
for (let y = 30; y <= 100; y++) {
  for (let x = 18; x <= 106; x++) {
    const cx = 62, cy = 64;
    const d = Math.hypot(x - cx, (y - cy) * 0.8);
    if (d > 34 && d < 52 && (x + y) % 3 === 0) {
      const cur = px.slice((y * W + x) * 4, (y * W + x) * 4 + 3);
      put(x, y, [
        Math.round(cur[0] + (glow[0] - cur[0]) * 0.25),
        Math.round(cur[1] + (glow[1] - cur[1]) * 0.25),
        Math.round(cur[2] + (glow[2] - cur[2]) * 0.25),
      ]);
    }
  }
}

// --- desk
rect(0, 96, W - 1, H - 1, [104, 72, 45]);
rect(0, 96, W - 1, 98, [122, 86, 54]);
rect(0, 111, W - 1, 111, [88, 60, 38]);
for (let x = 6; x < W; x += 22) rect(x, 99, x, 110, [96, 66, 42]);

// --- monitor: bezel, screen, stand
roundRect(22, 34, 102, 90, 4, [46, 49, 64]);       // bezel
roundRect(22, 34, 102, 37, 3, [62, 66, 84]);       // top highlight
rect(26, 41, 98, 84, [10, 26, 18]);                // screen
rect(26, 41, 98, 42, [16, 40, 26]);                // tube edge
for (let y = 44; y <= 83; y += 2) rect(27, y, 97, y, [8, 20, 14]); // scanlines
rect(58, 90, 66, 95, [38, 41, 54]);                // neck
rect(46, 95, 78, 97, [52, 55, 70]);                // foot

// --- prompt ">_" in phosphor green, drawn on the pixel grid
const green = [110, 231, 160];
const dim = [70, 150, 104];
// ">"
rect(34, 53, 34, 63, green);
rect(35, 54, 35, 62, green);
rect(36, 55, 36, 61, green);
rect(37, 56, 37, 60, green);
rect(38, 57, 38, 59, green);
rect(39, 58, 39, 58, green);
rect(37, 61, 37, 65, green);
rect(36, 62, 36, 66, green);
rect(35, 63, 35, 67, green);
rect(34, 64, 34, 68, green);
// a half-written command line above the prompt
for (let x = 46; x <= 70; x += 2) rect(x, 50, x + 1, 50, dim);

// --- cursor block
rect(46, 60, 52, 68, green);

// --- cactus in a terracotta pot, right of the monitor
rect(106, 84, 118, 90, [180, 101, 63]);   // pot body
rect(105, 82, 119, 84, [200, 116, 74]);   // rim
rect(112, 62, 113, 82, [76, 154, 90]);    // trunk
rect(109, 66, 110, 72, [76, 154, 90]);    // left arm
rect(108, 72, 110, 73, [76, 154, 90]);
rect(115, 58, 116, 68, [76, 154, 90]);    // right arm
rect(115, 68, 117, 69, [76, 154, 90]);
rect(112, 58, 113, 59, [96, 176, 108]);   // highlight

// --- a few dust motes in the glow
for (const [x, y] of [[44, 28], [78, 24], [92, 34], [30, 40], [86, 20]]) put(x, y, [90, 120, 108]);

// ---------------------------------------------------------------------------
// PNG writer
// ---------------------------------------------------------------------------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

const crc32 = (buf: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

const chunk = (type: string, data: Uint8Array) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), Buffer.from(data)]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;   // bit depth
ihdr[9] = 6;   // RGBA

// scanlines, each prefixed with filter type 0
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0;
  Buffer.from(px.buffer, y * W * 4, W * 4).copy(raw, y * (1 + W * 4) + 1);
}

const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array()),
]);

const out = join(import.meta.dir, "..", "..", "assets", "pixel-art", "crt-desk.png");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
console.log(`wrote ${out} (${W}x${H}, ${png.length} bytes)`);
