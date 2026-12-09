#!/usr/bin/env node
/**
 * omanative: create, run and install NativeScript apps, utilities and helpers on Omarchy.
 *
 *   omanative new [name] [--kind app|utility|helper]   scaffold a project
 *   omanative dev                                      run it with rebuild-on-save
 *   omanative install [--bind "SUPER + ALT + X"] [--dock]
 *                                                   build a release and make it part of the desktop
 *   omanative uninstall [id|name]                      remove it again, cleanly
 *   omanative list | open <app> | logs <helper> | theme | doctor
 *
 * Everything omanative writes into your Omarchy config is in clearly marked, owned places:
 *   ~/.local/share/omanative/apps/<id>/           installed builds
 *   ~/.local/share/omanative/registry.json        what is installed
 *   ~/.local/share/applications/<id>.desktop   launcher entries
 *   ~/.config/hypr/omanative.lua                  window rules + keybindings (one require line in hyprland.lua)
 *   ~/.config/omarchy/extensions/omarchy-menu.jsonc   a "// >>> omanative" ... "// <<< omanative" block
 *   ~/.config/systemd/user/omanative-<slug>.service      helpers
 */
import { spawnSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PKG = path.resolve(HERE, '..');
const TEMPLATES = path.join(PKG, 'templates');
const HOME = os.homedir();
const DATA = process.env.XDG_DATA_HOME || path.join(HOME, '.local/share');
const CONFIG = process.env.XDG_CONFIG_HOME || path.join(HOME, '.config');
const OMANATIVE_HOME = path.join(DATA, 'omanative');
const APPS_DIR = path.join(OMANATIVE_HOME, 'apps');
const REGISTRY = path.join(OMANATIVE_HOME, 'registry.json');
const HYPR_LUA = path.join(CONFIG, 'hypr/omanative.lua');
const HYPR_MAIN = path.join(CONFIG, 'hypr/hyprland.lua');
const MENU = path.join(CONFIG, 'omarchy/extensions/omarchy-menu.jsonc');
const SYSTEMD = path.join(CONFIG, 'systemd/user');
const VERSION = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8')).version;

// ------------------------------------------------------------------ output

const tty = process.stdout.isTTY;
const c = (code) => (s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const bold = c('1');
const dim = c('2');
const green = c('32');
const red = c('31');
const yellow = c('33');
const cyan = c('36');
const ok = (msg) => console.log(`${green('✓')} ${msg}`);
const warn = (msg) => console.log(`${yellow('!')} ${msg}`);
const info = (msg) => console.log(`${cyan('›')} ${msg}`);
const die = (msg) => {
  console.error(`${red('✗')} ${msg}`);
  process.exit(1);
};

// ------------------------------------------------------------------ helpers

const has = (cmd) => spawnSync('sh', ['-c', `command -v ${cmd}`], { stdio: 'ignore' }).status === 0;

function sh(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', ...opts });
  return { ok: r.status === 0, code: r.status, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

/** Runs a command with inherited stdio; resolves its exit code. */
function stream(cmd, args, opts = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { stdio: 'inherit', ...opts });
    child.on('exit', (code) => resolve(code ?? 1));
    child.on('error', () => resolve(127));
  });
}

function parseArgs(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=');
      if (v !== undefined) flags[k] = v;
      else if (argv[i + 1] && !argv[i + 1].startsWith('-')) flags[k] = argv[++i];
      else flags[k] = true;
    } else if (a === '-y') flags.yes = true;
    else positional.push(a);
  }
  return { flags, positional };
}

const slugify = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'app';

const idFrom = (slug) => `dev.omanative.${slug.replace(/-/g, '')}`;

const readJson = (file, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
};

const writeJson = (file, value) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
};

const registry = () => readJson(REGISTRY, { apps: {} });
const saveRegistry = (r) => writeJson(REGISTRY, r);

/** The project folder (has omanative.json) at or above cwd. */
function findProject(from = process.cwd()) {
  let dir = path.resolve(from);
  while (true) {
    if (fs.existsSync(path.join(dir, 'omanative.json'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) die('Not inside an Omanative project (no omanative.json). Run `omanative new` first.');
    dir = parent;
  }
}

function manifest(project) {
  const m = readJson(path.join(project, 'omanative.json'), null);
  if (!m) die(`Can't read ${path.join(project, 'omanative.json')}`);
  return m;
}

/** Asks with gum when it's there (Omarchy has it), else readline. */
async function ask(question, fallback = '') {
  if (!process.stdin.isTTY) return fallback;
  if (has('gum')) {
    const r = spawnSync('gum', ['input', '--placeholder', fallback, '--prompt', `${question} `, '--value', ''], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() || fallback : fallback;
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = (await rl.question(`${question} ${dim(`(${fallback})`)} `)).trim();
  rl.close();
  return answer || fallback;
}

async function choose(question, options, fallback) {
  if (!process.stdin.isTTY) return fallback;
  if (has('gum')) {
    const r = spawnSync('gum', ['choose', '--header', question, '--selected', fallback, ...options], { stdio: ['inherit', 'pipe', 'inherit'], encoding: 'utf8' });
    return r.status === 0 ? r.stdout.trim() || fallback : fallback;
  }
  return ask(`${question} [${options.join('/')}]`, fallback);
}

const luaString = (s) => JSON.stringify(String(s));
const regexEscape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ------------------------------------------------------------------ kinds

const KINDS = {
  app: {
    describe: 'a windowed app (sidebar shell, shadcn/ui), tiled like any other app',
    glyph: '󰣇',
    window: { float: false, center: false, size: [1100, 720] },
  },
  utility: {
    describe: 'a small floating tool: centered, Escape closes it, one instance, great on a keybinding',
    glyph: '󱁤',
    window: { float: true, center: true, size: [600, 460] },
  },
  helper: {
    describe: 'a headless background helper (systemd user service) reacting to Hyprland and Omarchy events',
    glyph: '󰒓',
    window: null,
  },
};

// ------------------------------------------------------------------ icons

// Gradient pairs for generated icons; an app gets one by its id unless omanative.json sets iconColor.
const ICON_COLORS = [
  ['#7aa2f7', '#3d59a1'], // blue
  ['#bb9af7', '#6d4fc2'], // violet
  ['#5fd7c7', '#1f8a8a'], // teal
  ['#9ece6a', '#3f8f3a'], // green
  ['#ff9e64', '#d9572b'], // orange
  ['#f7a8d8', '#c2477f'], // pink
  ['#f7768e', '#b8344f'], // red
  ['#e0af68', '#b07a1e'], // gold
];
const ICON_MARK = 'omanative:generated';
const STOCK_ICON = path.join(TEMPLATES, 'base/App_Resources/Linux/icon.png');

const hexMix = (hex, target, amount) => {
  const a = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16));
  const b = target.replace('#', '').match(/../g).map((x) => parseInt(x, 16));
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('');
};

function iconColors(m) {
  if (/^#[0-9a-f]{6}$/i.test(m.iconColor ?? '')) return [hexMix(m.iconColor, '#ffffff', 0.12), hexMix(m.iconColor, '#000000', 0.35)];
  let h = 2166136261; // FNV-1a over the id: stable, and spreads similar ids apart
  for (const ch of m.id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return ICON_COLORS[h % ICON_COLORS.length];
}

const xmlEscape = (s) => String(s).replace(/[<>&"]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[ch]);

const ICON_FONT = 'JetBrainsMono Nerd Font, Symbols Nerd Font';

/**
 * Where a glyph really sits. Nerd Font icons overflow their advance width (so
 * text-anchor centering is off) and vary in size, so render it once, trim it, and
 * return the font size and offset that center it and make its larger side 200px.
 */
function glyphFit(glyph) {
  const fallback = { size: 236, dx: 0, dy: 0 };
  if (!has('rsvg-convert') || !has('magick')) return fallback;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omanative-icon-'));
  try {
    const svg = path.join(tmp, 'glyph.svg');
    const png = path.join(tmp, 'glyph.png');
    fs.writeFileSync(
      svg,
      `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><text x="512" y="512" text-anchor="middle" dominant-baseline="central" font-family="${ICON_FONT}" font-size="472" fill="#ffffff">${xmlEscape(glyph)}</text></svg>`,
    );
    if (!sh('rsvg-convert', [svg, '-o', png]).ok) return fallback;
    const box = sh('magick', [png, '-format', '%@', 'info:']).stdout.match(/(\d+)x(\d+)\+(-?\d+)\+(-?\d+)/);
    if (!box) return fallback;
    const [w, h, x, y] = box.slice(1).map(Number);
    if (!w || !h || w >= 1024 || h >= 1024) return fallback;
    // Measured at 2x; in the 512 icon at font-size 236 the glyph's center is off by (cx, cy).
    const cx = (x + w / 2) / 2 - 256;
    const cy = (y + h / 2) / 2 - 256;
    const k = 200 / (Math.max(w, h) / 2); // scaling about the anchor scales the offset too
    const round = (v) => Math.round(v * 10) / 10;
    return { size: round(236 * k), dx: round(-cx * k), dy: round(-cy * k) };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** The app's icon: its Nerd Font glyph on a rounded gradient tile. Plain SVG, yours to edit. */
function iconSvg(m) {
  const [from, to] = iconColors(m);
  const glyph = m.glyph || KINDS[m.kind]?.glyph || '󰣇';
  const fit = glyphFit(glyph);
  const mark = `${ICON_MARK} glyph=${[...glyph].map((ch) => ch.codePointAt(0).toString(16)).join(',')} color=${from}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <!-- ${mark}: \`omanative icon\` regenerates this file; delete this line to keep your edits -->
  <defs>
    <linearGradient id="tile" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
    <linearGradient id="shine" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect x="32" y="32" width="448" height="448" rx="104" fill="url(#tile)"/>
  <rect x="32" y="32" width="448" height="448" rx="104" fill="url(#shine)"/>
  <rect x="33" y="33" width="446" height="446" rx="103" fill="none" stroke="#ffffff" stroke-opacity="0.14" stroke-width="2"/>
  <text x="${256 + fit.dx}" y="${256 + fit.dy}" text-anchor="middle" dominant-baseline="central" font-family="${ICON_FONT}" font-size="${fit.size}" fill="#ffffff">${xmlEscape(glyph)}</text>
</svg>
`;
}

function renderPng(svg, png, size = 512) {
  if (has('rsvg-convert')) return sh('rsvg-convert', ['-w', String(size), '-h', String(size), svg, '-o', png]).ok;
  if (has('magick')) return sh('magick', ['-background', 'none', '-density', '384', svg, '-resize', `${size}x${size}`, png]).ok;
  return false;
}

const sameFile = (a, b) => {
  try {
    return fs.readFileSync(a).equals(fs.readFileSync(b));
  } catch {
    return false;
  }
};

/**
 * Keeps App_Resources/Linux/icon.png (what the build ships) in step with ./icon.svg, its
 * source. The SVG stays out of App_Resources: the build would ship it instead of the PNG,
 * and its Nerd Font text only renders where that font is installed. Generates the SVG
 * when the project still has the stock NativeScript icon or the glyph/color changed, and re-renders the PNG when the SVG is newer. Your own icon.png
 * (no icon.svg) or an SVG without the omanative marker is never touched.
 */
function ensureIcon(project, m, { force = false } = {}) {
  const res = path.join(project, 'App_Resources/Linux');
  const svg = path.join(project, 'icon.svg');
  const png = path.join(res, 'icon.png');
  if (!fs.existsSync(res)) return null;
  const misplaced = path.join(res, 'icon.svg'); // where an earlier omanative put it
  if (fs.existsSync(misplaced) && fs.readFileSync(misplaced, 'utf8').includes(ICON_MARK)) fs.rmSync(misplaced);
  const stock = !fs.existsSync(png) || sameFile(png, STOCK_ICON);
  const current = fs.existsSync(svg) ? fs.readFileSync(svg, 'utf8') : null;
  const generated = current?.includes(ICON_MARK);
  const fresh = iconSvg(m);
  if (force || (!current && stock) || (generated && current !== fresh)) fs.writeFileSync(svg, fresh);
  if (!fs.existsSync(svg)) return { png, changed: false };
  const stale = stock || fs.statSync(svg).mtimeMs > fs.statSync(png).mtimeMs;
  if (!stale) return { png, changed: false };
  if (!renderPng(svg, png)) {
    warn('Install rsvg-convert (librsvg) or ImageMagick to render the app icon; keeping the old one');
    return { png, changed: false };
  }
  return { png, changed: true };
}

/** Puts an icon where the dock, launcher and window titlebars look it up. */
function installIcon(id, png) {
  const dest = path.join(DATA, 'icons/hicolor/512x512/apps');
  fs.mkdirSync(dest, { recursive: true });
  fs.copyFileSync(png, path.join(dest, `${id}.png`));
  if (has('gtk-update-icon-cache')) sh('gtk-update-icon-cache', ['-q', '-t', path.join(DATA, 'icons/hicolor')]);
  nudgeOmarchyIcons();
}

/**
 * The Omarchy shell caches icon images and redraws them when icons.revision changes
 * (omarchy-theme-set-icons writes "<draw rev>\t<links rev>"). Bump the draw revision,
 * under the same lock, so the dock and launcher pick up a replaced icon right away.
 */
function nudgeOmarchyIcons() {
  const current = path.join(HOME, '.local/state/omarchy/current');
  const file = path.join(current, 'icons.revision');
  if (!fs.existsSync(file)) return;
  const script = 'read -r _ links _ < "$1"; printf "%s\\t%s\\n" "$(date +%s%6N)" "${links:-0}" > "$1"';
  if (has('flock')) sh('flock', [path.join(current, '.icons.lock'), 'sh', '-c', script, 'sh', file]);
  else sh('sh', ['-c', script, 'sh', file]);
}

// ------------------------------------------------------------------ new

function copyTree(from, to, vars, { skipVarsIn = [] } = {}) {
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const name = entry.name === 'gitignore' ? '.gitignore' : entry.name;
    const dest = path.join(to, name);
    if (entry.isDirectory()) {
      fs.mkdirSync(dest, { recursive: true });
      copyTree(src, dest, vars, { skipVarsIn });
      continue;
    }
    const buf = fs.readFileSync(src);
    const textual = /\.(tsx?|mjs|mts|json|css|md|lua|txt|html)$/.test(name) || name.startsWith('.');
    // App_Resources/Linux keeps the NativeScript CLI's own placeholders (__EXEC__, ...).
    if (textual && !skipVarsIn.some((p) => src.includes(p))) {
      let text = buf.toString('utf8');
      for (const [k, v] of Object.entries(vars)) text = text.split(`__${k}__`).join(v);
      fs.writeFileSync(dest, text);
    } else {
      fs.writeFileSync(dest, buf);
    }
  }
}

async function cmdNew({ flags, positional }) {
  console.log(`${bold('omanative new')} ${dim(`v${VERSION}`)}\n`);
  const name = positional[0] || (await ask('App name?', 'My Omarchy App'));
  const kind = flags.kind || (await choose('What are you building?', Object.keys(KINDS), 'app'));
  if (!KINDS[kind]) die(`Unknown kind "${kind}". Use one of: ${Object.keys(KINDS).join(', ')}`);
  const slug = flags.slug || slugify(name);
  const id = flags.id || idFrom(slug);
  if (!/^[a-zA-Z][\w-]*(\.[a-zA-Z][\w-]*)+$/.test(id)) die(`"${id}" isn't a reverse-DNS app id (like dev.you.app)`);
  const dir = path.resolve(flags.dir || slug);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) die(`${dir} already exists and isn't empty`);
  const k = KINDS[kind];
  const description = flags.description || `${name}, built with Omanative`;

  const vars = {
    APP_ID: id,
    APP_NAME: name,
    SLUG: slug,
    DESCRIPTION: description,
    OMANATIVE_DEP: flags.dep || `file:${PKG}`,
    WIDTH: String(k.window?.size[0] ?? 800),
    HEIGHT: String(k.window?.size[1] ?? 600),
  };
  fs.mkdirSync(dir, { recursive: true });
  if (kind !== 'helper') copyTree(path.join(TEMPLATES, 'base'), dir, vars, { skipVarsIn: ['App_Resources'] });
  copyTree(path.join(TEMPLATES, kind), dir, vars, { skipVarsIn: ['App_Resources'] });

  const m = {
    $schema: `file://${path.join(PKG, 'omanative.schema.json')}`,
    name,
    id,
    kind,
    description,
    glyph: k.glyph,
    menu: kind !== 'helper',
    dock: false,
    single: kind !== 'helper',
    bind: flags.bind || null,
    window: k.window,
  };
  writeJson(path.join(dir, 'omanative.json'), m);
  ensureIcon(dir, m, { force: true });
  ok(`Created ${bold(name)} ${dim(`(${kind}, ${id})`)} in ${dir}`);

  if (!flags['no-install']) {
    info('Installing dependencies (npm install)…');
    const code = await stream('npm', ['install', '--no-fund', '--no-audit', '--loglevel=error'], { cwd: dir });
    if (code !== 0) die('npm install failed; fix the error above and run it again in the project folder');
    ok('Dependencies installed');
  }

  console.log(`
${bold('Next')}
  cd ${path.relative(process.cwd(), dir) || '.'}
  ${cyan('omanative dev')}        ${dim('run it; saves rebuild and restart it')}
  ${cyan('omanative install')}    ${dim(kind === 'helper' ? 'run it as a background service' : 'add it to the Omarchy menu, launcher' + (kind === 'utility' ? ' and a keybinding' : ''))}
`);
}

// ------------------------------------------------------------------ dev / build

async function cmdDev({ flags }) {
  const project = findProject();
  const m = manifest(project);
  if (m.kind !== 'helper') {
    // Window rules apply in dev too, so a utility floats at its size from the first run.
    const reg = registry();
    if (!reg.apps[m.id]) {
      reg.apps[m.id] = { ...m, dev: true, project };
      saveRegistry(reg);
      writeHyprConfig(reg);
    }
  }
  info(`${bold(m.name)}: building and launching (Ctrl+C to stop; saving a file rebuilds)`);
  const args = ['ns', 'run', 'linux', '--no-hmr'];
  if (flags.release) args.push('--release');
  process.exit(await stream('npx', args, { cwd: project }));
}

async function cmdBuild({ flags }) {
  const project = findProject();
  const args = ['ns', 'build', 'linux'];
  if (!flags.debug) args.push('--release');
  const code = await stream('npx', args, { cwd: project });
  if (code !== 0) die('Build failed');
  return project;
}

function releaseFolder(project) {
  const platform = path.join(project, 'platforms/linux');
  for (const name of fs.existsSync(platform) ? fs.readdirSync(platform) : []) {
    const dist = path.join(platform, name, 'dist', name);
    if (fs.existsSync(path.join(dist, name))) return { dir: dist, exe: name };
  }
  die(`No release build found under ${platform}`);
}

// ------------------------------------------------------------------ icon

/** `omanative icon [--glyph X] [--color #hex]`: regenerate the app icon (and swap it in if installed). */
function cmdIcon({ flags }) {
  const project = findProject();
  const m = manifest(project);
  if (typeof flags.glyph === 'string') m.glyph = flags.glyph;
  if (typeof flags.color === 'string') {
    if (!/^#[0-9a-f]{6}$/i.test(flags.color)) die('--color takes a hex color like #7aa2f7');
    m.iconColor = flags.color;
  }
  if (flags.color === true) delete m.iconColor; // bare --color: back to the automatic one
  writeJson(path.join(project, 'omanative.json'), m);
  const svg = path.join(project, 'icon.svg');
  if (fs.existsSync(svg) && !fs.readFileSync(svg, 'utf8').includes(ICON_MARK) && !flags.force) {
    die(`${path.relative(project, svg)} is your own (no omanative marker); --force replaces it`);
  }
  const icon = ensureIcon(project, m, { force: true });
  if (!icon?.changed) die('Could not render the icon');
  ok(`Icon ${dim(path.relative(project, icon.png))} ${dim(`(${iconColors(m)[0]}, ${m.glyph})`)}`);
  if (registry().apps[m.id]) {
    installIcon(m.id, icon.png);
    ok('Updated the installed icon (dock, launcher, titlebar)');
  }
}

// ------------------------------------------------------------------ install

function launcherScript(entry) {
  const exe = JSON.stringify(path.join(entry.dir, entry.exe));
  const pattern = JSON.stringify(`^${regexEscape(entry.id)}$`);
  // In a uwsm scope like Omarchy's own launchers; one instance focuses the open window.
  return `#!/bin/sh
# ${entry.name}: written by omanative.
set -- ${exe} "$@"
command -v uwsm-app >/dev/null 2>&1 && set -- uwsm-app -- "$@"
${entry.single ? `command -v omarchy-launch-or-focus >/dev/null 2>&1 && exec omarchy-launch-or-focus ${pattern} -- "$@"\n` : ''}exec "$@"
`;
}

function desktopEntry(entry) {
  return `[Desktop Entry]
Type=Application
Name=${entry.name}
Comment=${entry.description ?? ''}
Exec=${path.join(entry.dir, 'launch')}
Icon=${entry.id}
Terminal=false
Categories=Utility;
StartupWMClass=${entry.id}
X-Omanative-Kind=${entry.kind}
`;
}

function serviceUnit(entry) {
  return `[Unit]
Description=${entry.name} (Omanative helper)
PartOf=graphical-session.target
After=graphical-session.target

[Service]
ExecStart=${path.join(entry.dir, entry.exe)}
Restart=on-failure
RestartSec=3

[Install]
WantedBy=graphical-session.target
`;
}

/** Regenerates ~/.config/hypr/omanative.lua from the registry and reloads Hyprland. */
function writeHyprConfig(reg) {
  const lines = [
    '-- Window rules and keybindings for apps made with Omanative.',
    '-- Generated by `omanative install` / `omanative uninstall`: edit omanative.json in the',
    '-- app project instead, then run `omanative install` again.',
    '',
  ];
  for (const entry of Object.values(reg.apps).sort((a, b) => a.id.localeCompare(b.id))) {
    if (entry.kind === 'helper') continue;
    const match = luaString(`^(${regexEscape(entry.id)})$`);
    const w = entry.window;
    lines.push(`-- ${entry.name}${entry.dev ? ' (dev)' : ''}`);
    if (w?.float) {
      const rules = ['float = true'];
      if (w.center) rules.push('center = true');
      if (w.size) rules.push(`size = { ${w.size[0]}, ${w.size[1]} }`);
      lines.push(`o.window(${match}, { ${rules.join(', ')} })`);
    }
    if (w?.opacity) lines.push(`o.transparent_window(${match}, ${luaString(w.opacity)})`);
    if (entry.bind && !entry.dev) {
      lines.push(`o.bind(${luaString(entry.bind)}, ${luaString(entry.name)}, ${luaString(path.join(entry.dir, 'launch'))})`);
    }
    lines.push('');
  }
  fs.mkdirSync(path.dirname(HYPR_LUA), { recursive: true });
  fs.writeFileSync(HYPR_LUA, lines.join('\n'));

  // One guarded line in the user's hyprland.lua, added once.
  if (fs.existsSync(HYPR_MAIN)) {
    const main = fs.readFileSync(HYPR_MAIN, 'utf8');
    if (!main.includes('hypr.omanative')) {
      fs.writeFileSync(HYPR_MAIN, `${main.replace(/\n*$/, '\n')}\n-- Apps made with Omanative (window rules, keybindings).\npcall(require, "hypr.omanative")\n`);
    }
  }
  if (has('hyprctl')) sh('hyprctl', ['reload']);
}

const MENU_BEGIN = '  // >>> omanative: managed by `omanative install`; changes here are overwritten';
const MENU_END = '  // <<< omanative';

/** Rewrites the omanative block in the Omarchy menu extension file. */
function writeMenu(reg) {
  const entries = Object.values(reg.apps).filter((e) => e.menu && !e.dev);
  const row = (id, fields) => `  ${JSON.stringify(id)}: ${JSON.stringify(fields)},`;
  const block = [
    MENU_BEGIN,
    row('omanative', { icon: '󰣇', label: 'NativeScript', aliases: ['omanative', 'ns'], description: 'Apps made with Omanative' }),
    row('omanative.new', {
      icon: '󰐕',
      label: 'New app…',
      description: 'Scaffold an app, utility or helper',
      action: `omarchy-launch-floating-terminal-with-presentation "cd ~/Projects 2>/dev/null || cd; omanative new"`,
    }),
    ...entries.map((e) =>
      row(`omanative.${slugify(e.slug ?? e.name)}`, {
        icon: e.glyph || '󰣇',
        label: e.name,
        description: e.description ?? '',
        action: path.join(e.dir, 'launch'),
      }),
    ),
    row('omanative.doctor', {
      icon: '󰓙',
      label: 'Doctor',
      description: 'Check the Omanative toolchain',
      action: 'omarchy-launch-floating-terminal-with-presentation "omanative doctor"',
    }),
    MENU_END,
  ].join('\n');

  fs.mkdirSync(path.dirname(MENU), { recursive: true });
  let text = fs.existsSync(MENU) ? fs.readFileSync(MENU, 'utf8') : '{\n}\n';
  const begin = text.indexOf(MENU_BEGIN);
  const end = text.indexOf(MENU_END);
  if (begin >= 0 && end > begin) {
    text = text.slice(0, begin) + block + text.slice(end + MENU_END.length);
  } else {
    const close = text.lastIndexOf('}');
    if (close < 0) die(`${MENU} doesn't look like a JSONC object; not touching it`);
    text = `${text.slice(0, close).replace(/\s*$/, '\n')}${block}\n}\n`;
  }
  fs.writeFileSync(MENU, text);
  if (has('omarchy-menu')) sh('omarchy-menu', ['refresh']);
}

async function cmdInstall({ flags }) {
  const project = findProject();
  const m = manifest(project);
  if (flags.bind) m.bind = flags.bind === true ? null : flags.bind;
  if (flags.dock) m.dock = true;

  const icon = ensureIcon(project, m);
  if (icon?.changed) ok(`App icon ${dim(path.relative(project, icon.png))}`);
  info(`Building ${bold(m.name)} (release)…`);
  if (!flags['no-build']) await cmdBuild({ flags: {} });
  const { dir: built, exe } = releaseFolder(project);

  const dir = path.join(APPS_DIR, m.id);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  // verbatimSymlinks: the release has `app -> app.nsbundle.unpacked` (relative). Node would
  // otherwise rewrite it to an absolute path back into the project's build folder.
  fs.cpSync(built, dir, { recursive: true, verbatimSymlinks: true });
  const entry = { ...m, slug: slugify(m.name), dir, exe, project, installedAt: new Date().toISOString() };
  delete entry.$schema;

  if (m.kind === 'helper') {
    const unit = `omanative-${entry.slug}.service`;
    fs.mkdirSync(SYSTEMD, { recursive: true });
    fs.writeFileSync(path.join(SYSTEMD, unit), serviceUnit(entry));
    sh('systemctl', ['--user', 'daemon-reload']);
    const r = sh('systemctl', ['--user', 'enable', '--now', unit]);
    if (r.ok) sh('systemctl', ['--user', 'restart', unit]);
    r.ok ? ok(`Helper running as ${bold(unit)} ${dim(`(omanative logs ${entry.slug})`)}`) : warn(`systemctl failed: ${r.stderr.trim()}`);
    entry.unit = unit;
  } else {
    fs.writeFileSync(path.join(dir, 'launch'), launcherScript(entry), { mode: 0o755 });
    // Desktop entry + icons, so the app launcher, the dock and notifications know the app.
    const apps = path.join(DATA, 'applications');
    fs.mkdirSync(apps, { recursive: true });
    fs.writeFileSync(path.join(apps, `${m.id}.desktop`), desktopEntry(entry));
    if (icon && fs.existsSync(icon.png)) installIcon(m.id, icon.png);
    if (has('update-desktop-database')) sh('update-desktop-database', [apps]);
    ok(`Installed to ${dim(dir)}`);
    ok(`Launcher entry ${dim(`${m.id}.desktop`)}`);
  }

  const reg = registry();
  reg.apps[m.id] = entry;
  saveRegistry(reg);
  if (m.kind !== 'helper') {
    writeHyprConfig(reg);
    ok(`Hyprland rules${entry.bind ? ` and ${bold(entry.bind)}` : ''} ${dim('(~/.config/hypr/omanative.lua)')}`);
    if (m.menu) {
      writeMenu(reg);
      ok(`Omarchy menu ${dim('→ NativeScript →')} ${entry.name}`);
    }
    if (m.dock && has('omarchy-dock')) {
      sh('omarchy-dock', ['pin', m.id]);
      ok('Pinned to the dock');
    }
  }
  if (has('omarchy-notification-send') && !flags.quiet) {
    sh('omarchy-notification-send', ['-g', m.glyph || '󰣇', `${m.name} installed`, m.kind === 'helper' ? 'Running in the background' : entry.bind ? `Press ${entry.bind}` : 'Find it in the Omarchy menu under NativeScript']);
  }
}

function resolveEntry(query) {
  const reg = registry();
  if (!query) {
    const project = findProject();
    query = manifest(project).id;
  }
  const entry = Object.values(reg.apps).find((e) => e.id === query || e.slug === query || slugify(e.name) === slugify(query));
  if (!entry) die(`"${query}" isn't installed. See \`omanative list\`.`);
  return { reg, entry };
}

async function cmdUninstall({ positional }) {
  const { reg, entry } = resolveEntry(positional[0]);
  if (entry.unit) {
    sh('systemctl', ['--user', 'disable', '--now', entry.unit]);
    fs.rmSync(path.join(SYSTEMD, entry.unit), { force: true });
    sh('systemctl', ['--user', 'daemon-reload']);
  }
  fs.rmSync(path.join(DATA, 'applications', `${entry.id}.desktop`), { force: true });
  fs.rmSync(path.join(DATA, 'icons/hicolor/512x512/apps', `${entry.id}.png`), { force: true });
  if (entry.dock && has('omarchy-dock')) sh('omarchy-dock', ['unpin', entry.id]);
  if (entry.dir?.startsWith(APPS_DIR)) fs.rmSync(entry.dir, { recursive: true, force: true });
  delete reg.apps[entry.id];
  saveRegistry(reg);
  writeHyprConfig(reg);
  writeMenu(reg);
  ok(`Removed ${bold(entry.name)}`);
}

function cmdList() {
  const apps = Object.values(registry().apps);
  if (!apps.length) return info('Nothing installed yet. `omanative new` to start.');
  for (const e of apps) {
    const where = e.dev ? yellow('dev') : e.kind === 'helper' ? (sh('systemctl', ['--user', 'is-active', '--quiet', e.unit]).ok ? green('running') : red('stopped')) : green('installed');
    console.log(`${e.glyph ?? '•'}  ${bold(e.name.padEnd(22))} ${dim(e.kind.padEnd(8))} ${where.padEnd(18)} ${dim(e.id)}${e.bind ? `  ${cyan(e.bind)}` : ''}`);
  }
}

function cmdOpen({ positional }) {
  const { entry } = resolveEntry(positional[0]);
  spawn(path.join(entry.dir, 'launch'), [], { detached: true, stdio: 'ignore' }).unref();
}

async function cmdLogs({ positional }) {
  const { entry } = resolveEntry(positional[0]);
  if (!entry.unit) die(`${entry.name} isn't a helper; run it with \`omanative dev\` to see its output`);
  process.exit(await stream('journalctl', ['--user', '-u', entry.unit, '-f', '-n', '50']));
}

// ------------------------------------------------------------------ theme / doctor

function themePalette() {
  const r = sh('omarchy-theme-color', ['--all']);
  if (!r.ok) return null;
  return Object.fromEntries(
    r.stdout
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split('\t')),
  );
}

function cmdTheme({ flags }) {
  const palette = themePalette();
  if (!palette) die('No Omarchy theme found (omarchy-theme-color failed)');
  const name = (fs.readFileSync(path.join(HOME, '.local/state/omarchy/current/theme.name'), 'utf8') || '').trim();
  if (flags.json) return console.log(JSON.stringify({ name, palette }, null, 2));
  if (flags.css) {
    console.log(':root {');
    for (const [k, v] of Object.entries(palette)) if (/^#/.test(v) && !/^color\d/.test(k)) console.log(`  --om-${k.replace(/_/g, '-')}: ${v};`);
    return console.log('}');
  }
  console.log(`${bold(name)} ${dim(palette.mode ?? '')}\n`);
  const swatch = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return tty ? `\x1b[48;2;${r};${g};${b}m      \x1b[0m` : '';
  };
  for (const k of ['background', 'foreground', 'accent', 'selection', 'muted', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta']) {
    if (palette[k]) console.log(`${swatch(palette[k])} ${k.padEnd(12)} ${dim(palette[k])}`);
  }
  console.log(`\n${dim('In code: useOmarchyTheme(), theme.current(), or Tailwind: bg-om-accent, text-om-green')}`);
}

function cmdDoctor() {
  console.log(`${bold('omanative doctor')} ${dim(`v${VERSION}`)}\n`);
  let problems = 0;
  const check = (label, pass, hint) => {
    if (pass) ok(label);
    else {
      problems++;
      console.log(`${red('✗')} ${label}${hint ? `\n    ${dim(hint)}` : ''}`);
    }
  };
  const node = process.versions.node.split('.').map(Number);
  check(`Node.js ${process.versions.node}`, node[0] >= 20, 'Node 20+ is needed: `mise use -g node@24`');
  check('npm', has('npm'), 'Install Node with npm, e.g. `mise use -g node@24`');
  const omarchy = fs.existsSync(path.join(HOME, '.local/state/omarchy/current/theme.name'));
  check('Omarchy theme state', omarchy, 'Not an Omarchy session? Apps still run; theming falls back to the system');
  const version = (fs.existsSync('/usr/share/omarchy/version') && fs.readFileSync('/usr/share/omarchy/version', 'utf8').trim()) || '';
  if (version) ok(`Omarchy ${version}`);
  const runtime = process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid?.()}`;
  const hypr = fs.existsSync(path.join(runtime, 'hypr')) && fs.readdirSync(path.join(runtime, 'hypr')).some((d) => fs.existsSync(path.join(runtime, 'hypr', d, '.socket.sock')));
  check('Hyprland IPC socket', hypr, 'Hyprland isn\'t running in this session; window rules and hypr.* won\'t work');
  check('GTK 4', sh('pkg-config', ['--exists', 'gtk4']).ok || fs.existsSync('/usr/lib/libgtk-4.so.1'), 'Install gtk4');
  const layer = sh('pkg-config', ['--modversion', 'gtk4-layer-shell-0']);
  check(`gtk4-layer-shell ${layer.stdout.trim()}`.trim(), layer.ok, 'Optional: `sudo pacman -S gtk4-layer-shell` for overlay surfaces');
  for (const cmd of ['omarchy-theme-set', 'omarchy-notification-send', 'omarchy-osd', 'omarchy-launch-or-focus', 'hyprctl', 'gum']) {
    check(`${cmd}`, has(cmd), `${cmd} not on PATH`);
  }
  check('Hyprland config includes omanative.lua', !fs.existsSync(HYPR_MAIN) || !fs.existsSync(HYPR_LUA) || fs.readFileSync(HYPR_MAIN, 'utf8').includes('hypr.omanative'), 'Run `omanative install` in a project to add it');
  check(`omanative on PATH`, has('omanative'), `Run ${path.join(path.resolve(PKG, '../..'), 'install.sh')}`);
  console.log(problems ? `\n${yellow(`${problems} thing(s) to look at`)}` : `\n${green('All good. `omanative new` to start building.')}`);
}

/** First-run wiring (install.sh): the menu block, so "New app…" is one click away. */
function cmdSetup() {
  writeMenu(registry());
  ok('Omarchy menu → NativeScript');
  if (!has('omanative')) warn(`Add ~/.local/bin to PATH to use \`omanative\` everywhere`);
}

function help() {
  console.log(`${bold('omanative')} ${dim(`v${VERSION}`)}  NativeScript apps, utilities and helpers for Omarchy

${bold('Create')}
  omanative new [name] [--kind app|utility|helper] [--id dev.you.app] [--bind "SUPER + ALT + X"]

${bold('Develop')}  ${dim('(inside a project)')}
  omanative dev                    build, launch, rebuild on save
  omanative build [--debug]        release build (default) or debug build
  omanative icon [--glyph X] [--color #hex]
                                   regenerate the app icon from its glyph

${bold('Ship to your desktop')}
  omanative install [--bind "SUPER + ALT + X"] [--dock]
                                   menu, launcher, window rules, keybinding, dock; helpers become services
  omanative uninstall [app]        removes all of it again
  omanative list                   what's installed
  omanative open <app>             launch (or focus) an installed app
  omanative logs <helper>          follow a helper's output

${bold('Omarchy')}
  omanative theme [--json|--css]   the active theme's palette
  omanative doctor                 check the toolchain

Kinds:
${Object.entries(KINDS)
  .map(([k, v]) => `  ${cyan(k.padEnd(8))} ${v.describe}`)
  .join('\n')}
`);
}

// ------------------------------------------------------------------ main

const [command, ...rest] = process.argv.slice(2);
const args = parseArgs(rest);
const commands = {
  new: cmdNew,
  create: cmdNew,
  dev: cmdDev,
  run: cmdDev,
  build: cmdBuild,
  install: cmdInstall,
  uninstall: cmdUninstall,
  remove: cmdUninstall,
  list: cmdList,
  ls: cmdList,
  open: cmdOpen,
  logs: cmdLogs,
  theme: cmdTheme,
  icon: cmdIcon,
  doctor: cmdDoctor,
  setup: cmdSetup,
  help,
  '--help': help,
  '-h': help,
  '--version': () => console.log(VERSION),
};

const handler = commands[command ?? 'help'];
if (!handler) {
  console.error(`Unknown command "${command}"\n`);
  help();
  process.exit(1);
}
await handler(args);
