import sharp from "sharp";
import { sql } from "@/lib/db";

// The photo of a coach who chose to show it (the database checks on every
// request). It is always re-encoded: the upload can carry the place and time
// it was taken, and sharp drops that data.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!sql || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return missing();
  try {
    const [row] = await sql<{ data: Buffer | null }[]>`SELECT web.coach_photo(${id}::uuid) AS data`;
    if (!row?.data) return missing();
    const image = await sharp(row.data, { limitInputPixels: 60_000_000 })
      .rotate()
      .resize(216, 216, { fit: "cover", position: "attention" })
      .webp({ quality: 82 })
      .toBuffer();
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/webp",
        // short, so a photo disappears soon after its coach hides it
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (e) {
    console.error("coach photo failed", (e as Error).message);
    return missing();
  }
}
