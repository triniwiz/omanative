/**
 * The Omarchy theme as data: the active palette, every installed theme, switching
 * themes, and live change notifications. No UI imports, so headless helpers can use it.
 *
 * Source of truth is Omarchy itself:
 *   ~/.local/state/omarchy/current/theme.name        active theme (slug)
 *   ~/.local/state/omarchy/current/theme/colors.toml  active palette
 *   ~/.config/omarchy/themes/<slug>/                 user themes (win over packaged ones)
 *   $OMARCHY_PATH/themes/<slug>/                     packaged themes
 * and `omarchy-theme-color --all` resolves the same alias/fallback cascade Omarchy
 * bakes into every other app's config, so NativeScript apps match the terminal,
 * the bar and the browser exactly.
 */
import { contrast, fromHsl, luminance, mix, readable, toHsl, type HSL } from './color';
import * as desktop from './desktop';
import { env, exists, homeDir, isDir, isLinux, listDir, readLink, readText, run, runSync, watch, which, writeText, type Disposable } from './native';

export type Mode = 'dark' | 'light';

/** Omarchy's semantic palette (colors.toml after Omarchy's fallback cascade). */
export interface Palette {
  accent: string;
  background: string;
  foreground: string;
  dark_background: string;
  darker_background: string;
  lighter_background: string;
  dark_foreground: string;
  light_foreground: string;
  bright_foreground: string;
  selection: string;
  muted: string;
  red: string;
  orange: string;
  yellow: string;
  green: string;
  cyan: string;
  blue: string;
  magenta: string;
  brown: string;
  bright_red: string;
  bright_yellow: string;
  bright_green: string;
  bright_cyan: string;
  bright_blue: string;
  bright_magenta: string;
  [key: string]: string;
}

export interface OmarchyTheme {
  /** Directory name, e.g. `tokyo-night`. What `omarchy-theme-set` takes. */
  slug: string;
  /** Display name, e.g. `Tokyo Night`. */
  name: string;
  mode: Mode;
  palette: Palette;
  /** Theme folder (user copy preferred), or the live `current/theme` folder. */
  dir: string;
  /** `preview.png` when the theme ships one. */
  preview?: string;
  /** `desktop` off Omarchy: built from the desktop's color scheme and accent color. */
  source?: 'omarchy' | 'desktop';
  /** Installed under ~/.config/omarchy/themes rather than packaged. */
  user: boolean;
}

export const omarchyPath = () => env('OMARCHY_PATH') ?? '/usr/share/omarchy';
const stateDir = () => `${homeDir()}/.local/state/omarchy/current`;
const userThemes = () => `${homeDir()}/.config/omarchy/themes`;
const packagedThemes = () => `${omarchyPath()}/themes`;

/** Whether this machine runs Omarchy (theme state present). */
export function isOmarchy(): boolean {
  return isLinux && (exists(`${stateDir()}/theme.name`) || !!which('omarchy-theme-set'));
}

export function titleCase(slug: string): string {
  return slug.replace(/(^|-)([a-z])/g, (_m, dash, c) => (dash ? ' ' : '') + c.toUpperCase());
}

// ------------------------------------------------------------------ palette

/** Minimal TOML reader for colors.toml (`key = "value"` lines). */
export function parseColorsToml(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#(?![0-9a-fA-F]{3,8}\b).*$/, '').trim();
    const m = /^([A-Za-z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
    if (m) out[m[1]] = m[2].trim();
  }
  return out;
}

const ANSI: Record<string, string> = {
  color1: 'red',
  color2: 'green',
  color3: 'yellow',
  color4: 'blue',
  color5: 'magenta',
  color6: 'cyan',
  color9: 'bright_red',
  color10: 'bright_green',
  color11: 'bright_yellow',
  color12: 'bright_blue',
  color13: 'bright_magenta',
  color14: 'bright_cyan',
};

/** Fills every semantic key the same way Omarchy's resolver would, in pure JS. */
export function completePalette(raw: Record<string, string>): Palette {
  const p: Record<string, string> = { ...raw };
  p.background ??= p.bg ?? p.color0 ?? '#1a1b26';
  p.foreground ??= p.fg ?? p.color7 ?? '#c0caf5';
  for (const [ansi, name] of Object.entries(ANSI)) p[name] ??= p[ansi];
  const dark = (p.mode ?? p.theme_type ?? (luminance(p.background) < 0.4 ? 'dark' : 'light')) === 'dark';
  p.red ??= '#f7768e';
  p.green ??= '#9ece6a';
  p.yellow ??= '#e0af68';
  p.blue ??= '#7aa2f7';
  p.magenta ??= p.purple ?? '#bb9af7';
  p.cyan ??= '#7dcfff';
  p.orange ??= mix(p.red, p.yellow, 0.5);
  p.brown ??= mix(p.orange, p.background, 0.5);
  p.accent ??= p.blue;
  p.bright_foreground ??= p.foreground;
  p.light_foreground ??= mix(p.foreground, p.bright_foreground, 0.5);
  p.dark_foreground ??= mix(p.foreground, p.background, 0.45);
  p.lighter_background ??= mix(p.background, p.foreground, dark ? 0.07 : 0.05);
  p.dark_background ??= mix(p.background, dark ? '#000000' : p.foreground, dark ? 0.25 : 0.05);
  p.darker_background ??= mix(p.background, dark ? '#000000' : p.foreground, dark ? 0.45 : 0.1);
  p.selection ??= p.selection_background ?? mix(p.background, p.accent, 0.22);
  p.muted ??= mix(p.background, p.foreground, 0.3);
  for (const c of ['red', 'yellow', 'green', 'cyan', 'blue', 'magenta']) p[`bright_${c}`] ??= p[c];
  p.mode = dark ? 'dark' : 'light';
  return p as Palette;
}

function resolvePalette(colorsFile: string): Palette | null {
  if (!exists(colorsFile)) return null;
  // Omarchy's own resolver: identical colors to every other themed app.
  if (which('omarchy-theme-color')) {
    const { ok, stdout } = runSync(['omarchy-theme-color', '--file', colorsFile, '--all']);
    if (ok && stdout.trim()) {
      const raw: Record<string, string> = {};
      for (const line of stdout.split('\n')) {
        const [key, value] = line.split('\t');
        if (key && value) raw[key] = value.trim();
      }
      return completePalette(raw);
    }
  }
  const text = readText(colorsFile);
  return text == null ? null : completePalette(parseColorsToml(text));
}

function modeOf(palette: Palette, dir: string): Mode {
  if (palette.mode === 'light' || palette.mode === 'dark') return palette.mode;
  if (exists(`${dir}/light.mode`)) return 'light';
  return luminance(palette.background) < 0.4 ? 'dark' : 'light';
}

// ------------------------------------------------------------------ current / list

/** The active theme: Omarchy's, read fresh from disk, or the desktop theme elsewhere. */
export function current(): OmarchyTheme | null {
  if (!isLinux) return null;
  return isOmarchy() ? omarchyTheme() : desktopTheme();
}

function omarchyTheme(): OmarchyTheme | null {
  const dir = `${stateDir()}/theme`;
  const palette = resolvePalette(`${dir}/colors.toml`);
  if (!palette) return null;
  let slug = (readText(`${stateDir()}/theme.name`) ?? 'custom').trim();
  // omarchy-theme-set takes display names too and lowercases them when no folder
  // has the exact name: resolve the folder the same way.
  if (!exists(`${userThemes()}/${slug}`) && !exists(`${packagedThemes()}/${slug}`)) slug = slug.toLowerCase().replace(/ /g, '-');
  const user = exists(`${userThemes()}/${slug}`);
  const home = user ? `${userThemes()}/${slug}` : `${packagedThemes()}/${slug}`;
  const preview = [`${dir}/preview.png`, `${home}/preview.png`].find(exists);
  return { slug, name: titleCase(slug), mode: modeOf(palette, dir), palette, dir, preview, user, source: 'omarchy' };
}

// libadwaita's window colors and GNOME's palette: neutral on any desktop
const DESKTOP_SURFACES: Record<Mode, { background: string; foreground: string }> = {
  dark: { background: '#242424', foreground: '#ffffff' },
  light: { background: '#fafafa', foreground: '#1e1e1e' },
};
const DESKTOP_COLORS = {
  red: '#e01b24',
  orange: '#ff7800',
  yellow: '#f6d32d',
  green: '#2ec27e',
  cyan: '#2190a4',
  blue: '#3584e4',
  magenta: '#9141ac',
  brown: '#986a44',
};

/** A theme from the desktop's color scheme and accent color (light, blue when it has none). */
export function desktopTheme(): OmarchyTheme {
  const mode = desktop.colorScheme() ?? 'light';
  const accent = desktop.accentColor() ?? DESKTOP_COLORS.blue;
  const palette = completePalette({ ...DESKTOP_COLORS, ...DESKTOP_SURFACES[mode], accent, mode });
  return { slug: 'desktop', name: 'Desktop', mode, palette, dir: '', user: false, source: 'desktop' };
}

/** Reads a theme folder's palette without the resolver (fast, for lists). */
export function readTheme(dir: string, user = false): OmarchyTheme | null {
  const text = readText(`${dir}/colors.toml`);
  if (text == null) return null;
  const slug = dir.substring(dir.lastIndexOf('/') + 1);
  const palette = completePalette(parseColorsToml(text));
  const preview = exists(`${dir}/preview.png`) ? `${dir}/preview.png` : undefined;
  return { slug, name: titleCase(slug), mode: modeOf(palette, dir), palette, dir, preview, user };
}

/** Every installed theme (user themes shadow packaged ones), sorted by name. */
export function list(): OmarchyTheme[] {
  const seen = new Map<string, OmarchyTheme>();
  for (const [root, user] of [
    [userThemes(), true],
    [packagedThemes(), false],
  ] as const) {
    for (const slug of listDir(root)) {
      if (seen.has(slug)) continue;
      const theme = readTheme(`${root}/${slug}`, user);
      if (theme) seen.set(slug, theme);
    }
  }
  // Plain comparison: localeCompare throws in apps without @nativescript/linux-icu.
  return [...seen.values()].sort((a, b) => (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : 1));
}

/**
 * Switches the whole desktop to a theme via `omarchy-theme-set` (terminal, bar,
 * browser, Hyprland, and every running Omanative app through `onChange`).
 */
export async function set(theme: string | OmarchyTheme): Promise<boolean> {
  const slug = typeof theme === 'string' ? theme : theme.slug;
  const { ok, stderr } = await run(['omarchy-theme-set', slug]);
  if (!ok) console.warn(`[omanative] omarchy-theme-set ${slug} failed: ${stderr}`);
  return ok;
}

/** Cycles to the next background of the current theme. */
export function nextBackground() {
  return run(['omarchy-theme-bg-next']);
}

// ------------------------------------------------------------------ authoring

export type ColorGroup = 'core' | 'surfaces' | 'text' | 'colors' | 'bright' | 'splash';

export interface ColorKey {
  key: keyof Palette & string;
  label: string;
  group: ColorGroup;
  /** Where Omarchy uses it. */
  hint: string;
}

/** Every color in an Omarchy 4 colors.toml, in the file's own order. */
export const COLOR_KEYS: ColorKey[] = [
  { key: 'accent', label: 'Accent', group: 'core', hint: 'Active borders, highlights, the bar, buttons' },
  { key: 'selection', label: 'Selection', group: 'core', hint: 'Selected text and rows' },
  { key: 'muted', label: 'Muted', group: 'core', hint: 'Inactive borders, comments, ANSI black (color8)' },
  { key: 'background', label: 'Background', group: 'surfaces', hint: 'Windows, terminal, everything' },
  { key: 'dark_background', label: 'Dark background', group: 'surfaces', hint: 'Sidebars, the bar' },
  { key: 'darker_background', label: 'Darker background', group: 'surfaces', hint: 'Deepest panels' },
  { key: 'lighter_background', label: 'Lighter background', group: 'surfaces', hint: 'Cards, popups, menus' },
  { key: 'foreground', label: 'Foreground', group: 'text', hint: 'Body text' },
  { key: 'dark_foreground', label: 'Dark foreground', group: 'text', hint: 'Secondary text' },
  { key: 'light_foreground', label: 'Light foreground', group: 'text', hint: 'Emphasis' },
  { key: 'bright_foreground', label: 'Bright foreground', group: 'text', hint: 'Headings, cursor, ANSI white (color15)' },
  { key: 'red', label: 'Red', group: 'colors', hint: 'Errors, deletions (color1)' },
  { key: 'orange', label: 'Orange', group: 'colors', hint: 'Numbers, warnings' },
  { key: 'yellow', label: 'Yellow', group: 'colors', hint: 'Classes, warnings (color3)' },
  { key: 'green', label: 'Green', group: 'colors', hint: 'Strings, success (color2)' },
  { key: 'cyan', label: 'Cyan', group: 'colors', hint: 'Types, links (color6)' },
  { key: 'blue', label: 'Blue', group: 'colors', hint: 'Functions, directories (color4)' },
  { key: 'magenta', label: 'Magenta', group: 'colors', hint: 'Keywords (color5)' },
  { key: 'brown', label: 'Brown', group: 'colors', hint: 'Subtle accents' },
  { key: 'bright_red', label: 'Bright red', group: 'bright', hint: 'color9' },
  { key: 'bright_yellow', label: 'Bright yellow', group: 'bright', hint: 'color11' },
  { key: 'bright_green', label: 'Bright green', group: 'bright', hint: 'color10' },
  { key: 'bright_cyan', label: 'Bright cyan', group: 'bright', hint: 'color14' },
  { key: 'bright_blue', label: 'Bright blue', group: 'bright', hint: 'color12' },
  { key: 'bright_magenta', label: 'Bright magenta', group: 'bright', hint: 'color13' },
  { key: 'splash_accent', label: 'Splash accent', group: 'splash', hint: 'Boot splash logo' },
  { key: 'splash_foreground', label: 'Splash foreground', group: 'splash', hint: 'Boot splash text' },
];

/** Shades Omarchy themes usually derive from background, foreground and accent. */
export const DERIVED_KEYS = ['dark_background', 'darker_background', 'lighter_background', 'dark_foreground', 'light_foreground', 'selection', 'muted'] as const;

/** Recomputes the derived shades from background, foreground and accent. */
export function deriveShades(palette: Palette, mode: Mode): Palette {
  const base: Record<string, string> = { ...palette, mode };
  for (const k of DERIVED_KEYS) delete base[k];
  delete base.selection_background;
  return completePalette(base);
}

/** A colors.toml in Omarchy's own layout. */
export function toColorsToml(palette: Palette, mode: Mode): string {
  const p = completePalette({ ...palette, mode });
  p.splash_accent ??= p.accent;
  p.splash_foreground ??= p.bright_foreground;
  const line = (k: string) => `${k} = "${p[k]}"`;
  const block = (group: ColorGroup | ColorGroup[]) =>
    COLOR_KEYS.filter((c) => ([] as ColorGroup[]).concat(group).includes(c.group))
      .map((c) => line(c.key))
      .join('\n');
  return [`mode = "${mode}"`, block('core'), block('splash'), block('surfaces'), block('text'), block('colors'), block('bright')].join('\n\n') + '\n';
}

/** Folder name for a theme name: `My Theme` → `my-theme`. */
export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'my-theme'
  );
}

export const userThemesDir = userThemes;

export interface SaveOptions {
  /** Background images: copied from this theme when the new one has none. */
  backgroundsFrom?: OmarchyTheme | null;
}

/**
 * Writes a user theme to ~/.config/omarchy/themes/<slug>/ (colors.toml, keyboard.rgb,
 * and backgrounds). A theme with no backgrounds of its own gets Omarchy's generated
 * one (the Omarchy mark in its accent), redrawn on every save so it follows the colors.
 * Resolves the theme folder.
 */
export async function save(name: string, palette: Palette, mode: Mode, options: SaveOptions = {}): Promise<string> {
  const dir = `${userThemes()}/${slugify(name)}`;
  await run(['mkdir', '-p', `${dir}/backgrounds`]);
  writeText(`${dir}/colors.toml`, toColorsToml(palette, mode));
  writeText(`${dir}/keyboard.rgb`, `${palette.accent.replace('#', '')}\n`);
  const backgrounds = listDir(`${dir}/backgrounds`).filter((f) => !f.startsWith('.'));
  const generatedOnly = backgrounds.length === 0 || (backgrounds.length === 1 && backgrounds[0] === 'omarchy.png');
  const from = options.backgroundsFrom ? backgroundsOf(options.backgroundsFrom) : null;
  if (backgrounds.length === 0 && from) {
    // Copies, following links: a link could break when the source theme changes or
    // goes (and links into Omarchy's live state folder point at themselves once
    // this theme is applied). omarchy-theme-set copies packaged backgrounds too.
    await run(['sh', '-c', 'for f in "$1"/*; do case "$f" in *.png|*.jpg|*.jpeg|*.webp) cp -L --update=none "$f" "$2/";; esac; done', 'sh', from, `${dir}/backgrounds`]);
  } else if (generatedOnly && which('omarchy-theme-bg-generate')) {
    await run(['omarchy-theme-bg-generate', dir]);
  }
  return dir;
}

/**
 * The real backgrounds folder of a theme. `current()` reports Omarchy's live state
 * folder, which omarchy-theme-set replaces on every switch, so map it back to the
 * theme's own folder (user copy first, like omarchy-theme-dir).
 */
function backgroundsOf(source: OmarchyTheme): string | null {
  const dirs = source.dir.startsWith(stateDir())
    ? [`${userThemes()}/${source.slug}/backgrounds`, `${packagedThemes()}/${source.slug}/backgrounds`]
    : [`${source.dir}/backgrounds`];
  return dirs.find((d) => isDir(d) && listDir(d).some((f) => /\.(png|jpe?g|webp)$/i.test(f))) ?? null;
}

/** Deletes a user theme (`omarchy-theme-remove`). Packaged themes can't be removed. */
export async function remove(slug: string): Promise<boolean> {
  if (!exists(`${userThemes()}/${slug}`)) return false;
  return (await run(['omarchy-theme-remove', slug])).ok;
}

/** The current desktop background image, if any. */
export function currentBackground(): string | null {
  return readLink(`${stateDir()}/background`);
}

const HUES: Array<[keyof Palette & string, number]> = [
  ['red', 355],
  ['orange', 25],
  ['yellow', 45],
  ['green', 110],
  ['cyan', 185],
  ['blue', 220],
  ['magenta', 290],
];

/**
 * A palette from an image (the wallpaper, by default): ImageMagick quantizes it,
 * the darkest/lightest colors become background/foreground for the mode, the most
 * vivid becomes the accent, and each ANSI hue takes the image's nearest color,
 * kept vivid and readable. Falls back to `base` for hues the image doesn't have.
 */
export async function paletteFromImage(image: string, mode: Mode, base: Palette): Promise<Palette | null> {
  const { ok, stdout } = await run(['magick', image, '-resize', '256x256', '-colors', '24', '-unique-colors', 'txt:-']);
  if (!ok) return null;
  const colors = [...stdout.matchAll(/#([0-9A-Fa-f]{6})/g)].map((m) => `#${m[1].toLowerCase()}`);
  if (colors.length < 3) return null;
  const byLight = [...colors].sort((a, b) => luminance(a) - luminance(b));
  const dark = mode === 'dark';
  const anchor = dark ? byLight[0] : byLight[byLight.length - 1];
  const [ah, as] = toHsl(anchor);
  const background = fromHsl([ah, Math.min(as, 35), dark ? 9 : 95]);
  const foreground = fromHsl([ah, Math.min(as, 25), dark ? 82 : 22]);
  const vivid = colors.map((c) => [c, ...toHsl(c)] as const).filter(([, , s, l]) => s > 25 && l > 20 && l < 85);
  const pick = (target: number) => {
    let best: string | null = null;
    let bestDist = 40; // degrees: farther than this, the image has no such hue
    for (const [c, h] of vivid) {
      const d = Math.min(Math.abs(h - target), 360 - Math.abs(h - target));
      if (d < bestDist) [best, bestDist] = [c, d];
    }
    return best;
  };
  const tune = (c: string, h: number) => {
    const [, s, l] = toHsl(c);
    // Vivid enough to read as the hue, light enough to read on the background.
    let out = fromHsl([h, Math.max(s, 45), dark ? Math.max(l, 62) : Math.min(l, 42)]);
    for (let i = 0; i < 6 && contrast(background, out) < 4.5; i++) {
      const [hh, ss, ll] = toHsl(out);
      out = fromHsl([hh, ss, dark ? ll + 5 : ll - 5]);
    }
    return out;
  };
  const next: Record<string, string> = { ...base, background, foreground, bright_foreground: dark ? mix(foreground, '#ffffff', 0.3) : mix(foreground, '#000000', 0.3) };
  for (const [key, target] of HUES) {
    const found = pick(target);
    next[key] = found ? tune(found, toHsl(found)[0]) : tune(base[key] ?? base.blue, toHsl(base[key] ?? base.blue)[0]);
    if (key !== 'orange') next[`bright_${key}`] = fromHsl(((hsl) => [hsl[0], hsl[1], dark ? Math.min(hsl[2] + 8, 90) : Math.max(hsl[2] - 8, 15)])(toHsl(next[key])) as HSL);
  }
  const mostVivid = [...vivid].sort((a, b) => b[2] - a[2])[0];
  next.accent = mostVivid ? tune(mostVivid[0], mostVivid[1]) : next.blue;
  next.brown = mix(next.orange, background, 0.45);
  return deriveShades(next as Palette, mode);
}

const listeners = new Set<(theme: OmarchyTheme) => void>();
let watcher: Disposable | null = null;
let lastKey = '';

function keyOf(theme: OmarchyTheme | null) {
  return theme ? `${theme.slug}|${JSON.stringify(theme.palette)}` : '';
}

function notify() {
  const theme = current();
  const key = keyOf(theme);
  if (!theme || key === lastKey) return;
  lastKey = key;
  for (const l of [...listeners]) {
    try {
      l(theme);
    } catch (e) {
      console.error('[omanative] theme listener failed:', e);
    }
  }
}

/**
 * Calls `listener` whenever the theme changes: Omarchy's (theme switch, palette edit,
 * light/dark flip) or, elsewhere, the desktop's color scheme or accent color. One
 * watcher serves every listener.
 */
export function onChange(listener: (theme: OmarchyTheme) => void): Disposable {
  listeners.add(listener);
  if (!watcher && isLinux) {
    lastKey = keyOf(current());
    // omarchy-theme-set stages the next theme and swaps it in, then bumps
    // theme.generation: watching the folder sees the swap however it's done.
    watcher = isOmarchy() ? watch(stateDir(), notify, 150) : desktop.onChange(notify);
  }
  return {
    dispose() {
      listeners.delete(listener);
      if (listeners.size === 0) {
        watcher?.dispose();
        watcher = null;
      }
    },
  };
}

// ------------------------------------------------------------------ tokens

/** shadcn/ui design tokens derived from an Omarchy palette. */
export type Tokens = Record<string, string>;

/**
 * Maps Omarchy's palette onto shadcn's token set, keeping text readable
 * (WCAG 4.5:1 for body text) whatever the theme does with its dim colors.
 */
export function tokens(theme: OmarchyTheme): Tokens {
  const p = theme.palette;
  const bg = p.background;
  const fg = readable(bg, [p.foreground, p.bright_foreground, p.light_foreground]);
  const surface = p.lighter_background;
  const mutedFg = readable(bg, [p.dark_foreground, mix(fg, bg, 0.3), mix(fg, bg, 0.2), fg]);
  const onAccent = readable(p.accent, [bg, p.darker_background, p.bright_foreground, '#ffffff', '#000000'], 4.5);
  const border = mix(bg, fg, theme.mode === 'dark' ? 0.14 : 0.16);
  const input = mix(bg, fg, theme.mode === 'dark' ? 0.2 : 0.22);
  const destructive = contrast(bg, p.red) >= 3 ? p.red : p.bright_red;
  return {
    background: bg,
    foreground: fg,
    card: surface,
    'card-foreground': fg,
    popover: surface,
    'popover-foreground': fg,
    primary: p.accent,
    'primary-foreground': onAccent,
    secondary: p.selection,
    'secondary-foreground': readable(p.selection, [p.bright_foreground, fg]),
    muted: mix(bg, fg, 0.08),
    'muted-foreground': mutedFg,
    accent: p.selection,
    'accent-foreground': readable(p.selection, [p.bright_foreground, fg]),
    destructive,
    border,
    input,
    ring: p.accent,
    sidebar: p.dark_background,
    'sidebar-foreground': readable(p.dark_background, [fg, p.bright_foreground]),
    'sidebar-primary': p.accent,
    'sidebar-primary-foreground': onAccent,
    'sidebar-accent': p.selection,
    'sidebar-accent-foreground': readable(p.selection, [p.bright_foreground, fg]),
    'sidebar-border': border,
    'sidebar-ring': p.accent,
    'chart-1': p.blue,
    'chart-2': p.green,
    'chart-3': p.yellow,
    'chart-4': p.magenta,
    'chart-5': p.cyan,
  };
}

/** Raw palette as `--om-*` variables, for `text-om-red`, `bg-om-accent`, ... */
export function paletteVariables(theme: OmarchyTheme): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const [key, value] of Object.entries(theme.palette)) {
    if (/^#[0-9a-f]{3,8}$/i.test(value) && !/^color\d+$/.test(key)) vars[`om-${key.replace(/_/g, '-')}`] = value;
  }
  return vars;
}

/**
 * A stylesheet that re-skins a shadcn app with the theme. Two-class selectors so it
 * beats app.css's `:root`/`.dark` blocks whichever appearance class the root carries.
 */
export function stylesheet(theme: OmarchyTheme, extra: Record<string, string> = {}): string {
  const vars = { ...tokens(theme), ...paletteVariables(theme), ...extra };
  const body = Object.entries(vars)
    .map(([k, v]) => `  --${k}: ${v};`)
    .join('\n');
  return `.ns-root.ns-dark, .ns-root.ns-light, .ns-modal.ns-dark, .ns-modal.ns-light, .ns-root, .ns-modal {\n${body}\n}\n`;
}

/** The Omarchy UI font (`omarchy-font-current`), e.g. `JetBrainsMono Nerd Font`. */
export function font(): string | null {
  if (!which('omarchy-font-current')) return null;
  const { ok, stdout } = runSync(['omarchy-font-current']);
  return ok && stdout.trim() ? stdout.trim() : null;
}
