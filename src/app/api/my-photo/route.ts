import { ownPhoto } from "@/lib/member-dashboard";
import { isValidSlaaId } from "@/lib/slaa-id";

// The signed-in coach's own photo, shown on their settings page. The database
// checks that the record is theirs.
export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("r") ?? "";
  const data = isValidSlaaId(id) ? await ownPhoto(id).catch(() => null) : null;
  if (!data) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(new Uint8Array(data), {
    headers: {
      // photos sent with the registration form can be PNG
      "Content-Type": data[0] === 0x89 ? "image/png" : "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
