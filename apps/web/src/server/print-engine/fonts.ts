import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseOpentypeFont, type Font } from "opentype.js";
import {
  createOpentypeMeasurer,
  createProportionalMeasurer,
  type TextMeasurer,
} from "@printforge/domain";

export type SupportedFontFamily =
  | "Space Grotesk"
  | "IBM Plex Sans"
  | "JetBrains Mono";

const FONT_FILE_MAP: Record<SupportedFontFamily, string> = {
  "Space Grotesk": "SpaceGrotesk-Bold.ttf",
  "IBM Plex Sans": "IBMPlexSans-Bold.ttf",
  "JetBrains Mono": "JetBrainsMono-Bold.ttf",
};

interface CachedFontEntry {
  familyName: SupportedFontFamily;
  filePath: string;
  buffer: Buffer;
  opentypeFont: Font;
  measurer: TextMeasurer;
}

const fontCache = new Map<SupportedFontFamily, CachedFontEntry>();
let resolvedFontDir: string | null | undefined;

function findFontDirectory(): string | null {
  if (resolvedFontDir !== undefined) {
    return resolvedFontDir;
  }

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(/*turbopackIgnore: true*/ process.cwd(), "assets", "fonts"),
    path.resolve(
      /*turbopackIgnore: true*/ process.cwd(),
      "apps",
      "web",
      "assets",
      "fonts",
    ),
    path.resolve(/*turbopackIgnore: true*/ currentDir, "../../../assets/fonts"),
    path.resolve(/*turbopackIgnore: true*/ currentDir, "../../../../assets/fonts"),
  ];

  for (const dir of candidates) {
    if (fs.existsSync(/*turbopackIgnore: true*/ path.join(/*turbopackIgnore: true*/ dir, "SpaceGrotesk-Bold.ttf"))) {
      resolvedFontDir = dir;
      return dir;
    }
  }

  resolvedFontDir = null;
  return null;
}

export function normalizeFontFamily(fontFamily?: string): SupportedFontFamily {
  const lower = (fontFamily ?? "").toLowerCase();
  if (lower.includes("mono")) return "JetBrains Mono";
  if (lower.includes("ibm") || lower.includes("plex") || lower.includes("sans")) {
    return "IBM Plex Sans";
  }
  return "Space Grotesk";
}

function loadFontEntry(family: SupportedFontFamily): CachedFontEntry | null {
  const existing = fontCache.get(family);
  if (existing) return existing;

  const dir = findFontDirectory();
  if (!dir) return null;

  const filePath = path.join(/*turbopackIgnore: true*/ dir, FONT_FILE_MAP[family]);
  if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) return null;

  const buffer = fs.readFileSync(/*turbopackIgnore: true*/ filePath);
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength,
  );
  const otFont = parseOpentypeFont(arrayBuffer);
  const entry: CachedFontEntry = {
    familyName: family,
    filePath,
    buffer,
    opentypeFont: otFont,
    measurer: createOpentypeMeasurer(otFont),
  };
  fontCache.set(family, entry);
  return entry;
}

export function getBundledFontFiles(): string[] {
  const families: SupportedFontFamily[] = [
    "Space Grotesk",
    "IBM Plex Sans",
    "JetBrains Mono",
  ];
  const files: string[] = [];
  for (const family of families) {
    const entry = loadFontEntry(family);
    if (entry) files.push(entry.filePath);
  }
  return files;
}

export function getBundledFontBuffer(fontFamily?: string): Buffer | null {
  const normalized = normalizeFontFamily(fontFamily);
  return loadFontEntry(normalized)?.buffer ?? null;
}

export function getBundledFontMeasurer(fontFamily?: string): TextMeasurer {
  const normalized = normalizeFontFamily(fontFamily);
  const entry = loadFontEntry(normalized);
  return entry?.measurer ?? createProportionalMeasurer();
}
