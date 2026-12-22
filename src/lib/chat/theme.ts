import type React from "react";

/**
 * Typed Chat Appearance & SVG Wallpaper engine adapted from `public/Chat-Theme-Kit/theme.mjs`.
 * Pure & browser-safe (also usable on the server for strict validation).
 * Caches generated SVG artwork by (wallpaper, mode, theme, background) so font/slider updates never regenerate SVGs.
 */

export type ChatThemeName = "Iris" | "Lagoon" | "Pine" | "Rose" | "Amber" | "Slate";
export type ChatThemeMode = "Light" | "Dark" | "System";
export type ChatStaticWallpaperName = "Peaks" | "Waves" | "Bloom" | "Orbit" | "Plain";
export type ChatAnimatedWallpaperId =
  | "phewa"
  | "aurora"
  | "sakura"
  | "mustang"
  | "koi"
  | "monsoon"
  | "paper"
  | "fireflies"
  | "jellies"
  | "dunes"
  | "lanterns"
  | "citrus";
export type ChatWallpaperName = ChatStaticWallpaperName | ChatAnimatedWallpaperId | "photo";
export type ChatFontName = "DM Sans" | "Nunito" | "Lora" | "DM Mono" | "System";

export interface AnimatedWallpaperEntry {
  id: ChatAnimatedWallpaperId;
  title: string;
  theme: "light" | "dark";
  colorTheme: ChatThemeName;
  description: string;
  stillUrl: string;
  animatedUrl: string;
}

const ANIMATED_PACK_BASE = "/Animated-Chat-Wallpapers/Chat-Wallpapers";

export const ANIMATED_WALLPAPERS: AnimatedWallpaperEntry[] = [
  { id: "phewa", title: "Phewa at Dawn", theme: "light", colorTheme: "Lagoon", description: "Painted boats drift across the sunrise on Phewa Lake.", stillUrl: `${ANIMATED_PACK_BASE}/still/phewa.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/phewa.svg` },
  { id: "aurora", title: "Aurora Pines", theme: "dark", colorTheme: "Pine", description: "Two curtains of polar light glide above a pine forest.", stillUrl: `${ANIMATED_PACK_BASE}/still/aurora.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/aurora.svg` },
  { id: "sakura", title: "Sakura Letters", theme: "light", colorTheme: "Rose", description: "Pale petals float between arching cherry branches.", stillUrl: `${ANIMATED_PACK_BASE}/still/sakura.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/sakura.svg` },
  { id: "mustang", title: "Mustang Balloons", theme: "light", colorTheme: "Amber", description: "Striped balloons rise and settle above the copper valley.", stillUrl: `${ANIMATED_PACK_BASE}/still/mustang.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/mustang.svg` },
  { id: "koi", title: "Lotus Pond", theme: "light", colorTheme: "Rose", description: "Three koi glide among floating lily pads and lotus flowers.", stillUrl: `${ANIMATED_PACK_BASE}/still/koi.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/koi.svg` },
  { id: "monsoon", title: "Kathmandu Rain", theme: "dark", colorTheme: "Slate", description: "Fine rain passes over pagoda roofs and glowing windows.", stillUrl: `${ANIMATED_PACK_BASE}/still/monsoon.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/monsoon.svg` },
  { id: "paper", title: "Paper Post", theme: "light", colorTheme: "Lagoon", description: "Folded paper planes bob along a looping flight path.", stillUrl: `${ANIMATED_PACK_BASE}/still/paper.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/paper.svg` },
  { id: "fireflies", title: "Firefly Trail", theme: "dark", colorTheme: "Pine", description: "Golden fireflies hover above a winding forest path.", stillUrl: `${ANIMATED_PACK_BASE}/still/fireflies.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/fireflies.svg` },
  { id: "jellies", title: "Jellyfish Drift", theme: "dark", colorTheme: "Lagoon", description: "Translucent jellyfish float through shafts of blue light.", stillUrl: `${ANIMATED_PACK_BASE}/still/jellies.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/jellies.svg` },
  { id: "dunes", title: "Saffron Wind", theme: "light", colorTheme: "Amber", description: "Birds glide over amber dunes with ribbons of windblown sand.", stillUrl: `${ANIMATED_PACK_BASE}/still/dunes.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/dunes.svg` },
  { id: "lanterns", title: "Lantern Valley", theme: "dark", colorTheme: "Iris", description: "Warm paper lanterns rise slowly over a violet valley.", stillUrl: `${ANIMATED_PACK_BASE}/still/lanterns.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/lanterns.svg` },
  { id: "citrus", title: "Citrus Garden", theme: "light", colorTheme: "Amber", description: "Leaves sway and tiny white flowers drift past orange slices.", stillUrl: `${ANIMATED_PACK_BASE}/still/citrus.svg`, animatedUrl: `${ANIMATED_PACK_BASE}/animated/citrus.svg` },
];

export const ANIMATED_WALLPAPER_MAP = new Map<ChatAnimatedWallpaperId, AnimatedWallpaperEntry>(
  ANIMATED_WALLPAPERS.map((entry) => [entry.id, entry])
);

export function isAnimatedWallpaperId(wall: string): wall is ChatAnimatedWallpaperId {
  return ANIMATED_WALLPAPER_MAP.has(wall as ChatAnimatedWallpaperId);
}

export interface ChatCustomColors {
  bg?: string;
  incoming?: string;
  outgoing?: string;
  accent?: string;
}

export interface ChatAppearanceConfig {
  theme: ChatThemeName;
  mode: ChatThemeMode;
  wall: ChatWallpaperName;
  intensity: number; // 0..100
  dim: number; // 0..80 (darkening overlay %)
  brightness: number; // 50..130 (%)
  photoId?: string | null; // Private user-owned asset ID when wall === "photo"
  focalX?: number; // 0..1 normalized horizontal focal point
  focalY?: number; // 0..1 normalized vertical focal point
  font: ChatFontName;
  size: number; // 13..24
  radius: number; // 4..26
  light: ChatCustomColors;
  dark: ChatCustomColors;
}

export const CHAT_THEME_PALETTES: Record<ChatThemeName, [string, string, string, string, string, string]> = {
  Iris: ["#6543ce", "#e4e0ff", "#46378f", "#ffc991", "#211c39", "#ad98fc"],
  Lagoon: ["#0969af", "#d8edff", "#174e83", "#ffcd89", "#101f33", "#88c9ff"],
  Pine: ["#087866", "#ddf3e8", "#115852", "#ffcf91", "#102a27", "#73dac0"],
  Rose: ["#b63568", "#ffe5ef", "#8a395c", "#ffc489", "#341d2b", "#f6a9c6"],
  Amber: ["#a64912", "#ffe9d1", "#8e4123", "#ffb04d", "#342317", "#ffb98d"],
  Slate: ["#415672", "#e2e8ee", "#324963", "#ffdcaf", "#19202b", "#afc6e5"],
};

export const CHAT_THEME_NAMES: ChatThemeName[] = ["Iris", "Lagoon", "Pine", "Rose", "Amber", "Slate"];
export const CHAT_STATIC_WALLPAPERS: ChatStaticWallpaperName[] = ["Peaks", "Waves", "Bloom", "Orbit", "Plain"];
export const CHAT_WALLPAPERS: ChatWallpaperName[] = [
  ...CHAT_STATIC_WALLPAPERS,
  ...ANIMATED_WALLPAPERS.map((w) => w.id),
  "photo",
];
export const CHAT_MODES: ChatThemeMode[] = ["Light", "Dark", "System"];
export const CHAT_FONTS: ChatFontName[] = ["DM Sans", "Nunito", "Lora", "DM Mono", "System"];

export const CHAT_FONT_FAMILIES: Record<ChatFontName, string> = {
  "DM Sans": '"DM Sans", "Inter", system-ui, sans-serif',
  Nunito: '"Nunito", "Inter", system-ui, sans-serif',
  Lora: '"Lora", Georgia, serif',
  "DM Mono": '"DM Mono", monospace',
  System: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

export const CHAT_APPEARANCE_DEFAULTS: ChatAppearanceConfig = {
  theme: "Iris",
  mode: "System",
  wall: "Peaks",
  intensity: 88,
  dim: 0,
  brightness: 100,
  photoId: null,
  focalX: 0.5,
  focalY: 0.5,
  font: "DM Sans",
  size: 15,
  radius: 20,
  light: {},
  dark: {},
};

const HEX_RE = /^#[0-9a-f]{6}$/i;
const PHOTO_ID_RE = /^[a-z0-9_-]{4,64}$/i;
export const isValidHex = (v: unknown): v is string => typeof v === "string" && HEX_RE.test(v);

function clampFloat(v: unknown, min: number, max: number, fallback: number): number {
  const num = Number(v);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function clampInt(v: unknown, min: number, max: number, fallback: number): number {
  const num = Number(v);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizeColors(obj: unknown): ChatCustomColors {
  if (!obj || typeof obj !== "object") return {};
  const src = obj as Record<string, unknown>;
  const out: ChatCustomColors = {};
  for (const key of ["bg", "incoming", "outgoing", "accent"] as const) {
    if (isValidHex(src[key])) {
      out[key] = src[key].toLowerCase();
    }
  }
  return out;
}

export function cleanChatAppearance(input: unknown): ChatAppearanceConfig {
  const a = input && typeof input === "object" ? (input as Record<string, unknown>) : {};
  const theme =
    typeof a.theme === "string" && Object.prototype.hasOwnProperty.call(CHAT_THEME_PALETTES, a.theme)
      ? (a.theme as ChatThemeName)
      : CHAT_APPEARANCE_DEFAULTS.theme;
  const mode =
    typeof a.mode === "string" && CHAT_MODES.includes(a.mode as ChatThemeMode)
      ? (a.mode as ChatThemeMode)
      : CHAT_APPEARANCE_DEFAULTS.mode;
  const wall =
    typeof a.wall === "string" && CHAT_WALLPAPERS.includes(a.wall as ChatWallpaperName)
      ? (a.wall as ChatWallpaperName)
      : CHAT_APPEARANCE_DEFAULTS.wall;
  const font =
    typeof a.font === "string" && Object.prototype.hasOwnProperty.call(CHAT_FONT_FAMILIES, a.font)
      ? (a.font as ChatFontName)
      : CHAT_APPEARANCE_DEFAULTS.font;

  const photoId =
    typeof a.photoId === "string" && PHOTO_ID_RE.test(a.photoId.trim()) ? a.photoId.trim() : null;

  return {
    theme,
    mode,
    wall: wall === "photo" && !photoId ? "Plain" : wall,
    intensity: clampInt(a.intensity, 0, 100, CHAT_APPEARANCE_DEFAULTS.intensity),
    dim: clampInt(a.dim, 0, 80, CHAT_APPEARANCE_DEFAULTS.dim),
    brightness: clampInt(a.brightness, 50, 130, CHAT_APPEARANCE_DEFAULTS.brightness),
    photoId,
    focalX: Number(clampFloat(a.focalX, 0, 1, 0.5).toFixed(3)),
    focalY: Number(clampFloat(a.focalY, 0, 1, 0.5).toFixed(3)),
    font,
    size: clampInt(a.size, 13, 24, CHAT_APPEARANCE_DEFAULTS.size),
    radius: clampInt(a.radius, 4, 26, CHAT_APPEARANCE_DEFAULTS.radius),
    light: sanitizeColors(a.light),
    dark: sanitizeColors(a.dark),
  };
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

export function mixHex(a: string, b: string, t: number): string {
  const y = rgb(b);
  return (
    "#" +
    rgb(a)
      .map((x, i) =>
        Math.round(x + (y[i] - x) * t)
          .toString(16)
          .padStart(2, "0")
      )
      .join("")
  );
}

export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex)
    .map((n) => n / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = luminance(hexA);
  const l2 = luminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function readableInk(hex: string): string {
  return luminance(hex) > 0.29 ? "#191827" : luminance(hex) > 0.17912878 ? "#000000" : "#ffffff";
}

export interface ResolvedChatTheme {
  bg: string;
  accent: string;
  incoming: string;
  outgoing: string;
  dark: boolean;
  deep: string;
  sun: string;
  light: string;
  panel: string;
  config: ChatAppearanceConfig;
  vars: Record<string, string>;
}

export function resolveChatTheme(config: unknown, systemDark = false): ResolvedChatTheme {
  const a = cleanChatAppearance(config);
  const dark = a.mode === "System" ? systemDark : a.mode === "Dark";
  const [main, sky, deep, sun, darkBg, light] = CHAT_THEME_PALETTES[a.theme];
  const overrides = dark ? a.dark : a.light;

  const bg = overrides.bg || (dark ? darkBg : sky);
  const accent = overrides.accent || (dark ? light : main);
  const incoming = overrides.incoming || (dark ? mixHex(darkBg, "#ffffff", 0.105) : "#ffffff");
  const outgoing = overrides.outgoing || (dark ? mixHex(main, "#191323", 0.18) : main);
  const panel = dark ? "#15191F" : "#FFFFFF";

  return {
    bg,
    accent,
    incoming,
    outgoing,
    dark,
    deep,
    sun,
    light,
    panel,
    config: a,
    vars: {
      "--chat-bg": bg,
      "--chat-accent": accent,
      "--chat-on-accent": readableInk(accent),
      "--chat-in": incoming,
      "--chat-on-in": readableInk(incoming),
      "--chat-out": outgoing,
      "--chat-on-out": readableInk(outgoing),
      "--chat-panel": panel,
      "--chat-text": dark ? "#F3F5F7" : "#1E1D29",
      "--chat-muted": dark ? "#A3ACB8" : "#625F73",
      "--chat-line": dark ? "#2A313B" : "#E7E6ED",
      "--chat-soft": dark ? "#1C222B" : "#F5F4F9",
      "--chat-tint": mixHex(panel, accent, dark ? 0.19 : 0.12),
      "--chat-font": CHAT_FONT_FAMILIES[a.font],
      "--chat-size": `${a.size}px`,
      "--chat-radius": `${a.radius}px`,
      "--chat-opacity": String(a.intensity / 100),
    },
  };
}

const wallpaperCache = new Map<string, string>();

// SVG markup comes strictly from fixed local geometry and validated #RRGGBB palette colors.
export function generateChatWallpaperSvg(config: unknown, systemDark = false): string {
  const { bg, dark, deep, sun, light, config: a } = resolveChatTheme(config, systemDark);
  const cacheKey = `${a.wall}:${dark ? "d" : "l"}:${a.theme}:${bg}`;
  const cached = wallpaperCache.get(cacheKey);
  if (cached) return cached;

  const far = dark ? mixHex(bg, light, 0.37) : mixHex(bg, deep, 0.29);
  const close = dark ? mixHex(deep, "#070a1a", 0.81) : mixHex(deep, "#171332", 0.35);
  const glow = dark ? mixHex(bg, light, 0.54) : mixHex(bg, sun, 0.64);
  const snow = dark ? mixHex(light, "#ffffff", 0.12) : "#fff7f2";
  let s = 187;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const rect = (fill: string, op = 1) => `<rect width="1200" height="900" fill="${fill}" opacity="${op}"/>`;
  const circ = (x: number, y: number, r: number, c: string, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${o}"/>`;
  const path = (d: string, c: string, o = 1) => `<path d="${d}" fill="${c}" opacity="${o}"/>`;
  const stroke = (d: string, c: string, w: number, o = 1) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" opacity="${o}"/>`;
  const grad = (id: string, c1: string, c2: string) =>
    `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;

  let art = "";
  if (a.wall === "Peaks") {
    const mid = dark ? mixHex(bg, light, 0.22) : mixHex(bg, deep, 0.51);
    art =
      "<defs>" +
      grad("sky", bg, glow) +
      grad("ridge", mid, far) +
      grad("lake", far, mid) +
      '<path id="fir" d="M0 -100 10 -69 5 -71 17 -51 10 -54 22 -31 13 -35 28 -9 4 -14 4 0 -4 0 -4 -14 -26 -9 -13 -35 -22 -31 -9 -54 -16 -51 -5 -71 -10 -69Z"/></defs><rect width="1200" height="608" fill="url(#sky)"/>';
    for (let i = 0; i < 70; i++) {
      art += circ(Math.floor(rand() * 1200), Math.floor(rand() * 410), 1 + (i % 3) * 0.45, snow, dark ? 0.68 : 0.44);
    }
    const orb = dark ? snow : sun;
    art += circ(861, 234, 143, orb, 0.1) + circ(861, 234, 113, orb, 0.19) + circ(861, 234, 88, orb);
    if (dark) art += circ(890, 206, 68, mixHex(bg, glow, 0.35));
    for (let i = 0; i < 14; i++) {
      const x = Math.floor(rand() * 1200);
      const y = Math.floor(180 + rand() * 300);
      art += path(`M${x} ${y} q20 -7 40 -5 q35 -27 77 -5 q51 -6 112 10Z`, snow, dark ? 0.07 : 0.29);
    }
    art += path("M0 416 115 366 198 405 280 350 306 359 398 308 453 342 472 338 523 374 585 347 704 427 835 351 906 370 1006 319 1058 347 1121 305 1200 345V670H0Z", far);
    art += path("M0 415 135 339 188 362 231 304 273 278 295 245 310 256 332 219 353 246 377 251 426 325 477 339 490 362 515 359 618 439 706 413 733 380 749 386 778 351 808 382 815 381 874 446 937 412 1021 344 1052 356 1109 279 1200 385V629H0Z", "url(#ridge)");
    art += path("M135 339 188 362 231 304 273 278 295 245 310 256 332 219 362 311 333 293 356 340 332 325 302 277 278 330 286 300 251 329 207 401Z", snow, 0.84);
    art += path("M332 219 353 246 377 251 426 325 477 339 490 362 515 359 618 439 536 400 477 394 453 354 395 327 368 291 358 278Z", snow, 0.62);
    art += path("M733 380 749 386 778 351 758 415 749 396 703 432ZM935 416 1021 344 1052 356 1109 279 1098 340 1072 352 1060 390 1023 355Z", snow, 0.65);
    for (const [x, y, l] of [[545, 265, 16], [589, 251, 11], [570, 280, 8], [699, 204, 12]]) {
      art += stroke(`M${x - l} ${y} q${0.6 * l} 0 ${l} ${l * 0.46} q${0.4 * l} ${-0.68 * l} ${l} ${-l * 0.7}`, deep, 2.6, 0.77);
    }
    art += path("M0 473Q128 383 228 429T420 484Q520 441 622 479T823 500Q1000 435 1200 440V642H0Z", mid, 0.83);
    art += path("M0 470 Q206 465 367 535 T676 570 Q862 539 937 520 T1200 466 V635H0Z", mixHex(mid, close, 0.3));
    art += path("M0 608H1200V900H0Z", "url(#lake)");
    for (let i = 0; i < 110; i++) {
      art += stroke(`M${Math.round(rand() * 1200)} ${Math.round(615 + rand() * 239)}h${Math.floor(7 + rand() * 79)}`, snow, 1 + (i % 3), 0.2);
    }
    const tree = (x: number, y: number, h: number, c: string) =>
      `<use href="#fir" transform="translate(${x} ${y}) scale(${(h / 100).toFixed(3)})" fill="${c}"/>`;
    for (let j = 0; j < 3; j++) {
      for (let side = 0; side < 2; side++) {
        const w = [690, 495, 325][j] - (side === 1 ? 108 : 0);
        const y = [622, 701, 824][j];
        const c = mixHex(mid, close, [0.5, 0.77, 1][j]);
        art += `<g transform="${side === 1 ? "translate(1200 0) scale(-1 1)" : "translate(0 0)"}">`;
        let d = `M-4 ${y}`;
        let trees = "";
        for (let x = -4; x < w; x += j === 2 ? 13 : 6) {
          const t = x / w;
          const yy = Math.floor(y - (1 - t) * (138 - 20 * Math.sin(x / 35 + side * 3) - 13 * Math.cos(x / 67)));
          d += `L${x} ${yy}`;
          const h = Math.round((0.33 + rand()) * [45, 92, 181][j] * (1 - t));
          trees += tree(x, yy + 7, h, c);
        }
        art += path(`${d}L${w} ${y}H0Z`, c) + trees + "</g>";
      }
    }
    art += path("M0 720 Q182 789 298 817 T537 863 Q707 827 893 854 Q1078 803 1200 712 V900H0Z", close);
    for (const [x, y, h] of [[38, 825, 294], [118, 821, 188], [95, 849, 105], [191, 831, 91], [1062, 847, 182], [1138, 840, 304], [1190, 830, 252], [982, 877, 118]]) {
      art += tree(x, y, h, close);
    }
  } else if (a.wall === "Waves") {
    art = rect(bg);
    for (let i = 0; i < 15; i++) {
      const y = i * 65 - 40;
      const line = `M-50 ${y} C300 ${y - 280} 360 ${y + 230} 675 ${y + 42} S1000 ${y - 88} 1280 ${y + 24}`;
      art += path(`${line}V1050H-50Z`, mixHex(bg, dark ? light : deep, i / 20)) + stroke(line, snow, 3, 0.43);
      for (let j = 1; j < 5; j++) {
        art += `<g transform="translate(0 ${j * 12})">${stroke(line, snow, 1.2, 0.28)}</g>`;
      }
    }
  } else if (a.wall === "Bloom") {
    art = rect(bg);
    for (let i = 0; i < 34; i++) {
      const x = Math.round((i % 6) * 230 + (i % 12 > 5 ? 90 : 0) - 40);
      const y = Math.round(Math.floor(i / 6) * 190 + 12);
      const c = [far, glow, dark ? light : deep, snow][i % 4];
      art += `<g transform="translate(${x} ${y}) rotate(${i * 29}) scale(${(rand() * 0.72 + 0.52).toFixed(2)})" opacity=".73">`;
      for (let j = 0; j < 8; j++) {
        art += `<ellipse ry="39" rx="21" cy="-47" fill="${c}" transform="rotate(${j * 45})"/>`;
      }
      art += circ(0, 0, 16, dark ? deep : sun) + "</g>";
      art += path(`M${x + 94} ${y + 94}q-20 -45 41 -71q8 55 -41 71`, dark ? light : deep, 0.36);
    }
  } else if (a.wall === "Orbit") {
    art = "<defs>" + grad("space", bg, dark ? close : far) + "</defs>" + rect("url(#space)");
    const c = dark ? snow : deep;
    for (let i = 0; i < 140; i++) {
      const x = Math.round(rand() * 1200);
      const y = Math.round(rand() * 900);
      art += i % 7
        ? circ(x, y, 1 + (i % 3), c, 0.45)
        : path(`M${x} ${y}q0 10 10 10q-10 0 -10 10q0 -10 -10 -10q10 0 10 -10`, c, 0.69);
    }
    for (const [x, y, r] of [[200, 120, 65], [973, 622, 96], [338, 832, 123], [1120, 34, 89]]) {
      art += `<g transform="translate(${x} ${y}) rotate(-25)">${circ(0, 0, r, glow)}<ellipse rx="${r * 1.68}" ry="${r * 0.27}" fill="none" stroke="${c}" stroke-width="4" opacity=".68"/>${path(`M-${r} 0 a${r} ${r} 0 1 1 ${r * 2} 0Z`, glow)}</g>`;
    }
  } else {
    art = rect(bg);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900" preserveAspectRatio="none">${art}</svg>`;
  wallpaperCache.set(cacheKey, svg);
  return svg;
}

export function getChatWallpaperDataUrl(config: unknown, systemDark = false): string {
  const clean = cleanChatAppearance(config);
  if (clean.wall === "Plain" || clean.wall === "photo") return "none";
  if (isAnimatedWallpaperId(clean.wall)) {
    const entry = ANIMATED_WALLPAPER_MAP.get(clean.wall);
    return entry ? `url("${entry.stillUrl}")` : "none";
  }
  return `url("data:image/svg+xml,${encodeURIComponent(generateChatWallpaperSvg(clean, systemDark))}")`;
}

export function getChatThemeStyleVars(
  config: unknown,
  systemDark = false
): { style: React.CSSProperties; resolved: ResolvedChatTheme } {
  const resolved = resolveChatTheme(config, systemDark);
  // Wallpaper rendering is now handled by the memoized <ChatWallpaperLayer /> component
  // so typing/messaging/scrolling never regenerate SVG data URLs or restart animations.
  return {
    resolved,
    style: {
      ...resolved.vars,
      "--chat-wall": "none",
    } as React.CSSProperties,
  };
}
