/**
 * Erzeugt alle PWA-/App-Icons aus dem Maskottchen-SVG.
 * Aufruf: npm run icons
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { PieMascot, type PieMood } from "../src/components/mascot/pie-mascot";

const root = process.cwd();
const iconsDir = path.join(root, "public", "icons");

function mascotMarkup(mood: PieMood, box: { x: number; y: number; size: number }): string {
  return renderToStaticMarkup(<PieMascot mood={mood} x={box.x} y={box.y} size={box.size} />);
}

/** Icon mit abgerundetem Hintergrund (purpose: any). */
function iconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#fff0f5"/>
      <stop offset="1" stop-color="#fbcfe8"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="116" fill="url(#bg)"/>
  ${mascotMarkup("happy", { x: 46, y: 44, size: 420 })}
</svg>`;
}

/** Vollflächig mit Sicherheitszone (purpose: maskable, Apple Touch Icon). */
function maskableSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="bg" cx="0.5" cy="0.45" r="0.75">
      <stop offset="0" stop-color="#fff0f5"/>
      <stop offset="1" stop-color="#fbcfe8"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#bg)"/>
  ${mascotMarkup("happy", { x: 96, y: 92, size: 320 })}
</svg>`;
}

/** Einfarbiges Badge für Android-Benachrichtigungen. */
function badgeSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width="96" height="96">
  <path d="M26 62 Q100 48 174 62 L110 172 Q100 188 90 172 Z" fill="#fff"/>
  <path d="M32 54 Q100 34 168 54" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round"/>
</svg>`;
}

async function png(svg: string, size: number, file: string): Promise<void> {
  await sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png({ compressionLevel: 9 }).toFile(file);
}

async function main(): Promise<void> {
  await mkdir(iconsDir, { recursive: true });

  const any = iconSvg();
  const maskable = maskableSvg();

  await writeFile(path.join(iconsDir, "icon.svg"), any, "utf8");
  for (const size of [72, 96, 128, 144, 152, 192, 256, 384, 512]) {
    await png(any, size, path.join(iconsDir, `icon-${size}.png`));
  }
  for (const size of [192, 512]) {
    await png(maskable, size, path.join(iconsDir, `maskable-${size}.png`));
  }
  await png(badgeSvg(), 96, path.join(iconsDir, "badge-96.png"));
  await png(maskable, 180, path.join(root, "public", "apple-touch-icon.png"));
  await png(maskable, 180, path.join(root, "src", "app", "apple-icon.png"));
  await png(any, 64, path.join(root, "src", "app", "icon.png"));

  const moods: PieMood[] = ["happy", "proud", "sleeping", "thinking", "sad"];
  for (const mood of moods) {
    const svg = renderToStaticMarkup(<PieMascot mood={mood} size={200} />);
    await writeFile(path.join(iconsDir, `pie-${mood}.svg`), svg, "utf8");
  }

  // Vorschaubogen für die schnelle Sichtkontrolle (nicht Teil der App)
  if (process.env.PIE_PREVIEW) {
    const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="1100" height="240" viewBox="0 0 1100 240">
      <rect width="1100" height="240" fill="#fff0f5"/>
      ${moods.map((m, i) => mascotMarkup(m, { x: 10 + i * 216, y: 10, size: 216 })).join("")}
    </svg>`;
    await sharp(Buffer.from(sheet), { density: 200 }).png().toFile(process.env.PIE_PREVIEW);
  }
  console.log("Icons erzeugt in public/icons ✔");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
