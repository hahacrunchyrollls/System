import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

/**
 * Serves the CoreSync brand mark. Prefers the public copy when it exists, and
 * falls back to the original Build_Core.png kept at the project root.
 */
const CANDIDATES = [
  "public/coresync-logo.png",
  "Build_Core.png",
  "src/app/icon.png",
];

export async function GET() {
  for (const relative of CANDIDATES) {
    try {
      const file = await readFile(path.join(process.cwd(), relative));
      return new Response(new Uint8Array(file), {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "public, max-age=300",
        },
      });
    } catch {
      // Try the next location.
    }
  }

  return new Response("Logo not found", { status: 404 });
}
