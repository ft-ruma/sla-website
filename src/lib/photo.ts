import "server-only";
import sharp from "sharp";

const MAX_UPLOAD = 4 * 1024 * 1024;

/** An uploaded photo as a JPEG of at most 1000px, turned upright and without its camera and location data. Null when it is not a photo. */
export async function photoJpeg(file: File): Promise<Buffer | null> {
  if (!file.size || file.size > MAX_UPLOAD) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  const jpg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const png = bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  if (!jpg && !png) return null;
  try {
    return await sharp(bytes, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(1000, 1000, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 85 })
      .toBuffer();
  } catch {
    return null;
  }
}
