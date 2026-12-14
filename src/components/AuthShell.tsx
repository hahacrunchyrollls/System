import { readFile } from "node:fs/promises";
import path from "node:path";
import type { ReactNode } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { LoginArt } from "@/components/LoginArt";
import { ThemeToggle } from "@/components/ThemeToggle";

const ART_CANDIDATES: Array<{ file: string; url?: string; type: string }> = [
  { file: "public/login-art.png", url: "/login-art.png", type: "image/png" },
  { file: "public/login-art.jpg", url: "/login-art.jpg", type: "image/jpeg" },
  { file: "Build_Core_login.png", type: "image/png" },
  { file: "Build_Core_login.jpg", type: "image/jpeg" },
  { file: "Build_Core_login.jpeg", type: "image/jpeg" },
];

let cachedArtwork: string | null = null;

/**
 * Resolves the sign-in illustration once, on the server, so the panel never
 * depends on a client-side probe. Artwork under public/ is referenced by URL
 * (a full-size PNG would bloat the HTML if inlined as base64); a legacy file
 * at the project root is embedded as a data URL because it is not web-served.
 * Falls back to the built-in SVG when nothing is available.
 */
async function getArtwork(): Promise<string | null> {
  if (cachedArtwork) return cachedArtwork;

  for (const candidate of ART_CANDIDATES) {
    // Artwork under public/ is served statically by the platform. Reference it
    // by URL rather than reading the file: a serverless bundle (Vercel, Render)
    // does not reliably include project files at runtime.
    if (candidate.url) {
      cachedArtwork = candidate.url;
      return cachedArtwork;
    }
    try {
      const location = path.isAbsolute(candidate.file)
        ? candidate.file
        : path.join(process.cwd(), candidate.file);
      const file = await readFile(location);
      cachedArtwork = `data:${candidate.type};base64,${file.toString("base64")}`;
      return cachedArtwork;
    } catch {
      // Try the next location.
    }
  }

  return null;
}

function BrandLockup() {
  return (
    <div className="flex items-center gap-2.5">
      <BrandLogo size={38} />
      <div className="leading-tight">
        <p className="text-[17px] font-bold tracking-tight text-stone-900">
          CoreSync
        </p>
        <p className="text-[10px] font-semibold tracking-[0.26em] text-amber-700">
          Furniture Operations
        </p>
      </div>
    </div>
  );
}

export async function AuthShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const artwork = await getArtwork();

  return (
    <div className="flex min-h-screen bg-white">
      {/* Form panel */}
      <div className="flex w-full flex-col lg:w-[52%]">
        <header className="flex items-center justify-between gap-4 px-6 py-6 sm:px-10 lg:px-12 lg:py-8">
          <BrandLockup />
        </header>

        <main className="flex flex-1 justify-center px-6 pb-16 sm:px-10 lg:px-12">
          <div className="animate-rise w-full max-w-[420px] pt-2 lg:pt-12">
            <h1 className="text-3xl font-bold tracking-tight text-stone-900">
              {title}
            </h1>
            {subtitle ? (
              <p className="mt-2 text-sm text-stone-500">{subtitle}</p>
            ) : null}
            <div className="mt-8">{children}</div>
          </div>
        </main>
      </div>

      {/* Illustration panel */}
      <aside className="animate-art relative hidden w-[48%] overflow-hidden lg:block">
        {artwork ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={artwork}
            alt="CoreSync furniture showroom and workshop operations"
            className="absolute inset-0 h-full w-full object-cover"
            draggable={false}
          />
        ) : (
          <LoginArt className="absolute inset-0 h-full w-full" />
        )}
      </aside>

      <div className="fixed right-5 bottom-5 z-40 sm:right-6 sm:bottom-6">
        <ThemeToggle tone="light" size="lg" />
      </div>
    </div>
  );
}
