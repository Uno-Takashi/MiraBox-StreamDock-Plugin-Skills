// Image helpers shared by the scripts: PNG dimensions from a file, a buffer or a data URL, and a tiny PNG
// writer for placeholders and tests. Node.js standard library only.

import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** {width, height} of a PNG buffer, or null when it is not a PNG. Reads the IHDR chunk only. */
export function pngSize(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 24) return null;
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  if (buffer.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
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
