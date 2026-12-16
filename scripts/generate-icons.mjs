// Generates public/icons/*.png (3x3 grid glyph, waffle palette). Run: node scripts/generate-icons.mjs
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const BG = [0xa8, 0x5d, 0x1c]; // --accent (syrup)
const PAPER = [0xf2, 0xc9, 0x7c]; // --waffle
const CENTER = [0xff, 0xf0, 0xa6]; // --butter

function crc32(buf) {
  let c, crc = ~0;
  for (const b of buf) {
    c = (crc ^ b) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return ~crc >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, content) {
  const raw = Buffer.alloc((size * 3 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const c = pixel(x / size, y / size, content);
      raw.set(c, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}
// content = fraction of the icon the glyph occupies (maskable needs the safe zone: <= 0.6)
function pixel(u, v, content) {
  const half = content / 2, gap = content * 0.06;
  const gx = (u - (0.5 - half)) / content, gy = (v - (0.5 - half)) / content;
  if (gx < 0 || gx >= 1 || gy < 0 || gy >= 1) return BG;
  const cell = 1 / 3, g = gap / content;
  const ix = Math.floor(gx / cell), iy = Math.floor(gy / cell);
  const lx = gx - ix * cell, ly = gy - iy * cell;
  if (lx < g / 2 || lx > cell - g / 2 || ly < g / 2 || ly > cell - g / 2) return BG;
  return ix === 1 && iy === 1 ? CENTER : PAPER;
}

mkdirSync("public/icons", { recursive: true });
for (const [name, size, content] of [
  ["icon-192.png", 192, 0.64],
  ["icon-512.png", 512, 0.64],
  ["icon-maskable-512.png", 512, 0.5],
  ["apple-touch-icon.png", 180, 0.64],
]) writeFileSync(`public/icons/${name}`, png(size, content));
console.log("icons written");
