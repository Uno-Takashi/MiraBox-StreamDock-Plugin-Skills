// Image helpers shared by the scripts: PNG dimensions from a file, a buffer or a data URL, whether a PNG is blank, and
// a tiny PNG writer for placeholders and tests. Node.js standard library only.

import { readFileSync } from "node:fs";
import { deflateSync, inflateSync } from "node:zlib";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** {width, height} of a PNG buffer, or null when it is not a PNG. Reads the IHDR chunk only. */
export function pngSize(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  if (buffer.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

/**
 * Whether every pixel of a PNG is fully transparent: true or false for 8-bit RGBA and grey-alpha PNGs without
 * interlacing (what browsers and resvg write), null for anything else, which this does not decode.
 */
export function pngAllTransparent(buffer) {
  const size = pngSize(buffer);
  if (!size) return null;
  const channels = { 6: 4, 4: 2 }[buffer[25]];
  if (buffer[24] !== 8 || !channels || buffer[28] !== 0) return null;
  const parts = [];
  for (let at = 8; at + 8 <= buffer.length; ) {
    const length = buffer.readUInt32BE(at);
    const kind = buffer.toString("ascii", at + 4, at + 8);
    if (kind === "IDAT") parts.push(buffer.subarray(at + 8, at + 8 + length));
    if (kind === "IEND") break;
    at += 12 + length;
  }
  const stride = size.width * channels;
  const expected = size.height * (stride + 1);
  if (!Number.isSafeInteger(expected) || expected > 2 ** 30) return null; // not a picture a script makes
  let raw;
  try {
    raw = inflateSync(Buffer.concat(parts), { maxOutputLength: expected });
  } catch {
    return null;
  }
  if (raw.length < expected) return null;
  const line = Buffer.alloc(stride);
  const previous = Buffer.alloc(stride);
  for (let y = 0; y < size.height; y++) {
    const start = y * (stride + 1);
    const filter = raw[start];
    if (filter > 4) return null;
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? line[x - channels] : 0;
      const up = previous[x];
      const corner = x >= channels ? previous[x - channels] : 0;
      let value = raw[start + 1 + x];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - corner;
        const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
        value += pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      }
      line[x] = value & 0xff;
    }
    for (let x = channels - 1; x < stride; x += channels) if (line[x] !== 0) return false;
    line.copy(previous);
  }
  return true;
}

/** {width, height} of a PNG file, or null when it is not a PNG (throws when it cannot be read). */
export function pngFileSize(path) {
  return pngSize(readFileSync(path));
}

/**
 * Describe an image data URL as sent in setImage.
 * Returns {format: "png" | "svg" | "other" | "invalid", width?, height?, detail?}.
 */
export function describeDataUrl(value) {
  if (typeof value !== "string" || !value.startsWith("data:")) {
    return { format: "invalid", detail: "not a data: URL" };
  }
  const comma = value.indexOf(",");
  if (comma < 0) return { format: "invalid", detail: "no comma in data URL" };
  const header = value.slice(5, comma).toLowerCase();
  const body = value.slice(comma + 1);
  if (header.startsWith("image/svg+xml")) return { format: "svg" };
  if (!header.startsWith("image/png")) return { format: "other", detail: header || "no media type" };
  if (!header.includes(";base64")) return { format: "invalid", detail: "PNG data URL without ;base64" };
  const size = pngSize(Buffer.from(body, "base64"));
  if (!size) return { format: "invalid", detail: "base64 body is not a PNG" };
  return { format: "png", ...size };
}

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const typed = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, crc]);
}

/** A valid one-colour PNG of any size, for placeholders and tests. rgba: [r, g, b, a] 0-255. */
export function solidPng(width, height, rgba = [0, 0, 0, 255]) {
  const row = Buffer.alloc(1 + width * 4); // filter byte 0, then pixels
  for (let x = 0; x < width; x++) row.set(rgba, 1 + x * 4);
  const raw = Buffer.concat(Array.from({ length: height }, () => row));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA, deflate, standard filters, no interlace
  return Buffer.concat([PNG_SIGNATURE, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
