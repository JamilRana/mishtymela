/**
 * Pure helpers that turn a picture of the receipt into ESC/POS raster commands.
 * Thermal printers cannot print Bengali text from a text command, so the receipt is drawn as a picture.
 * No React Native imports here: this file is tested in Node (scripts/test-printing.mjs).
 */

export interface DecodedImage {
  width: number;
  height: number;
  data: ArrayLike<number>;
  channels: number;
  depth: number;
}

export interface Monochrome {
  width: number; // always a multiple of 8
  height: number;
  bytesPerRow: number;
  bits: Uint8Array; // 1 = black dot, most significant bit first
}

/** Converts a decoded picture to black and white at the printer's width (nearest-neighbour if it must be resized). */
export function toMonochrome(img: DecodedImage, targetWidth: number, threshold = 150): Monochrome {
  const width = Math.max(8, Math.floor(targetWidth / 8) * 8);
  const scale = width / img.width;
  const height = Math.max(1, Math.round(img.height * scale));
  const bytesPerRow = width / 8;
  const bits = new Uint8Array(bytesPerRow * height);
  const shift = img.depth === 16 ? 8 : 0;
  const ch = img.channels;

  for (let y = 0; y < height; y++) {
    const sy = Math.min(img.height - 1, Math.floor(y / scale));
    for (let x = 0; x < width; x++) {
      const sx = Math.min(img.width - 1, Math.floor(x / scale));
      const i = (sy * img.width + sx) * ch;
      const v = (k: number) => Number(img.data[i + k]) >> shift;
      let lum: number;
      if (ch >= 3) {
        lum = 0.299 * v(0) + 0.587 * v(1) + 0.114 * v(2);
        if (ch === 4) {
          const a = v(3) / 255;
          lum = lum * a + 255 * (1 - a); // transparent pixels are paper-white
        }
      } else {
        lum = v(0);
        if (ch === 2) {
          const a = v(1) / 255;
          lum = lum * a + 255 * (1 - a);
        }
      }
      if (lum < threshold) bits[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return { width, height, bytesPerRow, bits };
}

/** ESC @ (reset), the picture in bands of GS v 0 raster commands, then a few blank lines to tear off. */
export function buildRasterCommands(mono: Monochrome, opts: { bandRows?: number; feedLines?: number } = {}): Uint8Array {
  const bandRows = opts.bandRows ?? 128; // short bands are safer on printers with small buffers
  const feedLines = opts.feedLines ?? 4;
  const parts: Uint8Array[] = [Uint8Array.from([0x1b, 0x40])];

  for (let y = 0; y < mono.height; y += bandRows) {
    const rows = Math.min(bandRows, mono.height - y);
    parts.push(
      Uint8Array.from([0x1d, 0x76, 0x30, 0x00, mono.bytesPerRow & 0xff, (mono.bytesPerRow >> 8) & 0xff, rows & 0xff, (rows >> 8) & 0xff])
    );
    parts.push(mono.bits.subarray(y * mono.bytesPerRow, (y + rows) * mono.bytesPerRow));
  }
  parts.push(Uint8Array.from([0x1b, 0x64, feedLines]));

  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[a >> 2] + B64[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : "=";
    out += i + 2 < bytes.length ? B64[c & 63] : "=";
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const n = [0, 1, 2, 3].map((k) => (i + k < clean.length ? B64.indexOf(clean[i + k]) : 0));
    const triple = (n[0] << 18) | (n[1] << 12) | (n[2] << 6) | n[3];
    if (o < out.length) out[o++] = (triple >> 16) & 255;
    if (o < out.length) out[o++] = (triple >> 8) & 255;
    if (o < out.length) out[o++] = triple & 255;
  }
  return out;
}
