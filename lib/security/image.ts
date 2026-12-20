import crypto from "node:crypto";

export type AllowedImageType = {
  mime: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_FILES_PER_REQUEST = 10;

const POLYGLOT_MARKERS = [
  "<script",
  "<svg",
  "<?php",
  "<html",
  "<!doctype html",
  "javascript:"
];

/**
 * Inspect magic bytes (actual file header) rather than trusting filename or MIME header.
 */
export function detectImageMagicBytes(buffer: Buffer): AllowedImageType | null {
  if (buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mime: "image/png", ext: "png" };
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { mime: "image/webp", ext: "webp" };
  }

  return null;
}

/**
 * Reject executables, SVG/HTML, and polyglot payloads embedded in image headers/tails.
 */
export function hasPolyglotOrScriptPayload(buffer: Buffer): boolean {
  // Check PE/MZ, ELF, Mach-O, shebang
  if (buffer.length >= 4) {
    if (buffer[0] === 0x4d && buffer[1] === 0x5a) return true; // MZ
    if (buffer[0] === 0x7f && buffer[1] === 0x45 && buffer[2] === 0x4c && buffer[3] === 0x46) return true; // ELF
    if (buffer[0] === 0x23 && buffer[1] === 0x21) return true; // #!
  }

  const head = buffer.subarray(0, Math.min(buffer.length, 4096)).toString("latin1").toLowerCase();
  const tail = buffer.subarray(Math.max(0, buffer.length - 4096)).toString("latin1").toLowerCase();

  return POLYGLOT_MARKERS.some((marker) => head.includes(marker) || tail.includes(marker));
}

export function validateUploadedImageBuffer(buffer: Buffer):
  | { ok: true; type: AllowedImageType }
  | { ok: false; error: string } {
  if (buffer.length === 0) {
    return { ok: false, error: "Uploaded file is empty." };
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    return { ok: false, error: "Image exceeds the 10 MB size limit." };
  }
  if (hasPolyglotOrScriptPayload(buffer)) {
    return { ok: false, error: "File contains disallowed script or executable content." };
  }
  const detected = detectImageMagicBytes(buffer);
  if (!detected) {
    return { ok: false, error: "Only valid JPEG, PNG, and WebP images are allowed." };
  }
  return { ok: true, type: detected };
}

type SharpFactory = (input: Buffer) => {
  rotate: () => {
    resize: (opts: { width: number; height?: number; fit?: "inside" | "cover"; withoutEnlargement?: boolean }) => {
      webp: (opts?: { quality?: number }) => { toBuffer: () => Promise<Buffer> };
      jpeg: (opts?: { quality?: number }) => { toBuffer: () => Promise<Buffer> };
      png: (opts?: { compressionLevel?: number }) => { toBuffer: () => Promise<Buffer> };
    };
    webp: (opts?: { quality?: number }) => { toBuffer: () => Promise<Buffer> };
    jpeg: (opts?: { quality?: number }) => { toBuffer: () => Promise<Buffer> };
    png: (opts?: { compressionLevel?: number }) => { toBuffer: () => Promise<Buffer> };
  };
};

/**
 * Re-encode the image server-side (stripping all EXIF/GPS metadata) and generate a 480px WebP thumbnail.
 * Requires `sharp` to be installed on the server.
 */
export async function processImageWithSharp(
  buffer: Buffer,
  type: AllowedImageType
): Promise<{ ok: true; main: Buffer; thumbnail: Buffer; mime: string; ext: string } | { ok: false; error: string }> {
  let sharpFn: SharpFactory;
  try {
    // Dynamic import so builds succeed even if sharp isn't installed yet, while failing closed at upload time.
    const mod = (await import(/* webpackIgnore: true */ "sharp")) as { default?: SharpFactory };
    sharpFn = mod.default ?? (mod as unknown as SharpFactory);
  } catch {
    return {
      ok: false,
      error: "Server image processor (sharp) is not installed. Run `npm install sharp` before uploading images."
    };
  }

  try {
    // Calling .rotate() without .withMetadata() strips all EXIF, GPS, and ICC metadata.
    const pipeline = sharpFn(buffer).rotate().resize({
      width: 2400,
      height: 2400,
      fit: "inside",
      withoutEnlargement: true
    });

    const main =
      type.ext === "png"
        ? await pipeline.png({ compressionLevel: 9 }).toBuffer()
        : type.ext === "webp"
          ? await pipeline.webp({ quality: 86 }).toBuffer()
          : await pipeline.jpeg({ quality: 86 }).toBuffer();

    const thumbnail = await sharpFn(buffer)
      .rotate()
      .resize({ width: 480, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();

    return {
      ok: true,
      main,
      thumbnail,
      mime: type.mime,
      ext: type.ext
    };
  } catch {
    return { ok: false, error: "Image could not be decoded or re-encoded." };
  }
}

export function buildStoragePaths(ext: string, now = new Date()): { imagePath: string; thumbnailPath: string } {
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  const id = crypto.randomUUID();
  return {
    imagePath: `gallery/${year}/${month}/${id}.${ext}`,
    thumbnailPath: `gallery/${year}/${month}/thumb_${id}.webp`
  };
}
