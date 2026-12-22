/**
 * Zero-dependency binary image validator for private chat wallpaper uploads.
 * Inspects magic bytes and container headers strictly server-side:
 * - Allows static JPEG, PNG, and WebP ONLY.
 * - Rejects animated PNG (acTL chunk), animated WebP (VP8X anim bit / ANIM chunk), GIF, SVG, HTML, remote URLs.
 * - Enforces <= 8 MiB and <= 20 megapixels.
 */

export const WALLPAPER_MAX_BYTES = 8 * 1024 * 1024; // 8 MiB
export const WALLPAPER_MAX_PIXELS = 20_000_000; // 20 MP
export const WALLPAPER_MAX_PHOTOS_PER_USER = 20;
export const WALLPAPER_MAX_USER_STORAGE_BYTES = 40 * 1024 * 1024; // 40 MiB

export type AllowedWallpaperMime = "image/jpeg" | "image/png" | "image/webp";

export interface ValidatedImageInfo {
  ok: true;
  mimeType: AllowedWallpaperMime;
  width: number;
  height: number;
}

export interface InvalidImageInfo {
  ok: false;
  reason: string;
}

function parsePng(buf: Buffer): ValidatedImageInfo | InvalidImageInfo {
  if (buf.length < 33) return { ok: false, reason: "Malformed PNG file" };
  // IHDR must start at offset 8: length (4) + "IHDR" (4) + width (4) + height (4)
  const chunkType = buf.toString("ascii", 12, 16);
  if (chunkType !== "IHDR") return { ok: false, reason: "Invalid PNG header" };
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);

  // Scan chunks to reject APNG (acTL chunk)
  let offset = 8;
  while (offset + 12 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString("ascii", offset + 4, offset + 8);
    if (type === "acTL") {
      return { ok: false, reason: "Animated PNG images are not supported" };
    }
    if (type === "IEND") break;
    const next = offset + 12 + len;
    if (next <= offset || next > buf.length) break;
    offset = next;
  }

  return checkDimensions("image/png", width, height);
}

function parseJpeg(buf: Buffer): ValidatedImageInfo | InvalidImageInfo {
  if (buf.length < 4) return { ok: false, reason: "Malformed JPEG file" };
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    // Skip fill bytes
    while (offset < buf.length && buf[offset] === 0xff) offset++;
    if (offset >= buf.length) break;
    const marker = buf[offset++];
    // Standalone markers
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      continue;
    }
    if (offset + 2 > buf.length) break;
    const segLen = buf.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buf.length) break;

    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (segLen < 7) return { ok: false, reason: "Corrupted JPEG frame header" };
      const height = buf.readUInt16BE(offset + 3);
      const width = buf.readUInt16BE(offset + 5);
      return checkDimensions("image/jpeg", width, height);
    }
    offset += segLen;
  }
  return { ok: false, reason: "Could not read JPEG dimensions" };
}

function parseWebp(buf: Buffer): ValidatedImageInfo | InvalidImageInfo {
  if (buf.length < 20) return { ok: false, reason: "Malformed WebP file" };
  let offset = 12;
  let width = 0;
  let height = 0;

  while (offset + 8 <= buf.length) {
    const fourcc = buf.toString("ascii", offset, offset + 4);
    const chunkSize = buf.readUInt32LE(offset + 4);
    const dataOffset = offset + 8;

    if (fourcc === "ANIM" || fourcc === "ANMF") {
      return { ok: false, reason: "Animated WebP images are not supported" };
    }
    if (fourcc === "VP8X" && chunkSize >= 10 && dataOffset + 10 <= buf.length) {
      const flags = buf[dataOffset];
      if ((flags & 0x02) !== 0) {
        return { ok: false, reason: "Animated WebP images are not supported" };
      }
      width = 1 + (buf[dataOffset + 4] | (buf[dataOffset + 5] << 8) | (buf[dataOffset + 6] << 16));
      height = 1 + (buf[dataOffset + 7] | (buf[dataOffset + 8] << 8) | (buf[dataOffset + 9] << 16));
    } else if (fourcc === "VP8 " && chunkSize >= 10 && dataOffset + 10 <= buf.length && width === 0) {
      // Lossy VP8 frame header: 3 bytes tag + 3 bytes start code (9D 01 2A)
      if (buf[dataOffset + 3] === 0x9d && buf[dataOffset + 4] === 0x01 && buf[dataOffset + 5] === 0x2a) {
        width = buf.readUInt16LE(dataOffset + 6) & 0x3fff;
        height = buf.readUInt16LE(dataOffset + 8) & 0x3fff;
      }
    } else if (fourcc === "VP8L" && chunkSize >= 5 && dataOffset + 5 <= buf.length && width === 0) {
      if (buf[dataOffset] === 0x2f) {
        const b1 = buf[dataOffset + 1];
        const b2 = buf[dataOffset + 2];
        const b3 = buf[dataOffset + 3];
        const b4 = buf[dataOffset + 4];
        width = 1 + (b1 | ((b2 & 0x3f) << 8));
        height = 1 + (((b2 >> 6) & 0x03) | (b3 << 2) | ((b4 & 0x0f) << 10));
      }
    }

    const padded = chunkSize + (chunkSize % 2);
    const next = dataOffset + padded;
    if (next <= offset || next > buf.length) break;
    offset = next;
  }

  return checkDimensions("image/webp", width, height);
}

function checkDimensions(
  mimeType: AllowedWallpaperMime,
  width: number,
  height: number
): ValidatedImageInfo | InvalidImageInfo {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { ok: false, reason: "Invalid or unreadable image dimensions" };
  }
  if (width * height > WALLPAPER_MAX_PIXELS) {
    return { ok: false, reason: "Image exceeds 20 megapixel limit" };
  }
  return { ok: true, mimeType, width, height };
}

export function validateStaticImageBuffer(buf: Buffer): ValidatedImageInfo | InvalidImageInfo {
  if (!buf || buf.length === 0) {
    return { ok: false, reason: "Empty image file" };
  }
  if (buf.length > WALLPAPER_MAX_BYTES) {
    return { ok: false, reason: "Image exceeds 8 MiB limit" };
  }

  // PNG magic: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return parsePng(buf);
  }

  // JPEG magic: FF D8 FF
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return parseJpeg(buf);
  }

  // WebP magic: "RIFF" .... "WEBP"
  if (
    buf.length >= 12 &&
    buf.toString("ascii", 0, 4) === "RIFF" &&
    buf.toString("ascii", 8, 12) === "WEBP"
  ) {
    return parseWebp(buf);
  }

  return { ok: false, reason: "Unsupported file format. Only static JPEG, PNG, and WebP are allowed." };
}
