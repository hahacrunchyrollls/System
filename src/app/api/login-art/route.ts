import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

/**
 * Serves the sign-in illustration. Drop the image as Build_Core_login.png in
 * the project root (or public/login-art.png) and it is picked up automatically;
 * until then the client falls back to the built-in SVG illustration.
 */
const CANDIDATES: Array<{ file: string; type: string }> = [
  { file: "public/login-art.png", type: "image/png" },
  { file: "public/login-art.jpg", type: "image/jpeg" },
  { file: "Build_Core_login.png", type: "image/png" },
  { file: "Build_Core_login.jpg", type: "image/jpeg" },
  { file: "Build_Core_login.jpeg", type: "image/jpeg" },
];

export async function GET() {
  for (const candidate of CANDIDATES) {
    try {
      const file = await readFile(path.join(process.cwd(), candidate.file));
      return new Response(new Uint8Array(file), {
        headers: {
          "Content-Type": candidate.type,
          "Cache-Control": "no-cache",
        },
      });
    } catch {
      // Try the next location.
    }
  }

  return new Response("Illustration not found", { status: 404 });
}
