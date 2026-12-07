// Run with: node scripts/test-printing.mjs   (Node 22.18+ runs the .ts import directly)
import assert from "node:assert/strict";
import { encode, decode } from "fast-png";
import { toMonochrome, buildRasterCommands, bytesToBase64, base64ToBytes } from "../src/printing/escposRaster.ts";

// base64 round trip, all lengths
for (const n of [0, 1, 2, 3, 4, 5, 300]) {
  const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 37 + 11) % 256);
  assert.deepEqual(base64ToBytes(bytesToBase64(bytes)), bytes, `base64 length ${n}`);
}
assert.equal(bytesToBase64(Uint8Array.from([77, 97, 110])), "TWFu");

// 16x4 picture: left half black, right half white, through a real PNG encode/decode
const w = 16, h = 4;
const rgba = new Uint8Array(w * h * 4);
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
  const v = x < 8 ? 0 : 255, i = (y * w + x) * 4;
  rgba[i] = rgba[i + 1] = rgba[i + 2] = v; rgba[i + 3] = 255;
}
const png = decode(encode({ width: w, height: h, data: rgba, channels: 4, depth: 8 }));
const mono = toMonochrome(png, 16);
assert.equal(mono.bytesPerRow, 2);
assert.deepEqual([...mono.bits], [0xff, 0x00, 0xff, 0x00, 0xff, 0x00, 0xff, 0x00]);

// command stream: reset, one raster header, data, feed
const cmd = buildRasterCommands(mono, { feedLines: 3 });
assert.deepEqual([...cmd.subarray(0, 2)], [0x1b, 0x40]);
assert.deepEqual([...cmd.subarray(2, 10)], [0x1d, 0x76, 0x30, 0x00, 2, 0, 4, 0]);
assert.deepEqual([...cmd.subarray(10, 18)], [...mono.bits]);
assert.deepEqual([...cmd.subarray(18)], [0x1b, 0x64, 3]);

// resize: a 32-wide picture is scaled to the 16-dot printer width
const wide = new Uint8Array(32 * 8 * 4).fill(255);
for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) { const i = (y * 32 + x) * 4; wide[i] = wide[i + 1] = wide[i + 2] = 0; }
const scaled = toMonochrome({ width: 32, height: 8, data: wide, channels: 4, depth: 8 }, 16);
assert.equal(scaled.width, 16); assert.equal(scaled.height, 4);
assert.deepEqual([...scaled.bits.subarray(0, 2)], [0xff, 0x00]);

// transparent pixels print as paper
const clear = new Uint8Array(8 * 8 * 4); // all zeros: black but fully transparent
assert.ok(toMonochrome({ width: 8, height: 8, data: clear, channels: 4, depth: 8 }, 8).bits.every((b) => b === 0));

// tall picture is split into bands of at most 128 rows
const tall = new Uint8Array(8 * 300 * 4).fill(0).map((_, i) => (i % 4 === 3 ? 255 : 0));
const bands = buildRasterCommands(toMonochrome({ width: 8, height: 300, data: tall, channels: 4, depth: 8 }, 8));
let headers = 0;
for (let i = 0; i + 3 < bands.length; i++) if (bands[i] === 0x1d && bands[i + 1] === 0x76 && bands[i + 2] === 0x30 && bands[i + 3] === 0x00) headers++;
assert.equal(headers, 3);

console.log("printing tests passed");
