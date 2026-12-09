/**
 * The Omarchy desktop's own verbs: notifications, the OSD, the menu, toggles, power
 * profiles, launching, screenshots. Each goes through Omarchy's command (so it looks and
 * behaves exactly like the rest of the desktop and respects the user's settings), with
 * a freedesktop fallback where one exists.
 */
import { exists, homeDir, launch, readText, run, which, type RunResult } from './native';

/** Runs an Omarchy command by its `omarchy <group> <verb>` words or full name. */
export function omarchy(...words: string[]): Promise<RunResult> {
  // `omarchy('theme', 'set', 'nord')` -> omarchy-theme-set nord, falling back to the dispatcher.
  for (let n = words.length; n > 0; n--) {
    const name = ['omarchy', ...words.slice(0, n)].join('-');
    if (which(name)) return run([name, ...words.slice(n)]);
  }
  return run(['omarchy', ...words]);
}

// ------------------------------------------------------------------ notifications

export interface NotifyAction {
  label: string;
  /** Program and arguments run when the action is clicked. */
  run: string[];
}

export interface NotifyOptions {
  /** Nerd Font glyph shown by Omarchy's notification center (e.g. `󰢌`). */
  glyph?: string;
  urgency?: 'low' | 'normal' | 'critical';
  /** Icon name or path. */
  icon?: string;
  /** Expire after this many milliseconds. */
  timeout?: number;
  /** Replace a notification sent earlier (its id). */
  replaces?: number;
  sticky?: boolean;
  transient?: boolean;
  appName?: string;
  /** Up to a few buttons, each running a command. */
  actions?: NotifyAction[];
  /** Run this when the notification body is clicked. */
  onClick?: string[];
}

/** Sends a desktop notification through Omarchy's notification center. Resolves its id. */
export async function notify(title: string, body = '', options: NotifyOptions = {}): Promise<number | null> {
  if (which('omarchy-notification-send')) {
    const args = ['omarchy-notification-send', '-p'];
    if (options.appName) args.push('--app-name', options.appName);
    if (options.glyph) args.push('-g', options.glyph);
    if (options.urgency) args.push('-u', options.urgency);
    if (options.icon) args.push('-i', options.icon);
    if (options.timeout != null) args.push('-t', String(options.timeout));
    if (options.replaces) args.push('-r', String(options.replaces));
    if (options.sticky) args.push('--sticky');
    if (options.transient) args.push('--transient');
    args.push(title, body);
    if (options.onClick) args.push('--exec', ...options.onClick);
    else for (const action of options.actions ?? []) args.push('--action', action.label, ...action.run);
    const { stdout } = await run(args);
    const id = parseInt(stdout.trim(), 10);
    return Number.isFinite(id) ? id : null;
  }
  const args = ['notify-send', '-p', '-u', options.urgency ?? 'normal'];
  if (options.icon) args.push('-i', options.icon);
  if (options.timeout != null) args.push('-t', String(options.timeout));
  if (options.appName) args.push('-a', options.appName);
  const { stdout } = await run([...args, title, body]);
  const id = parseInt(stdout.trim(), 10);
  return Number.isFinite(id) ? id : null;
}

export function dismissNotifications() {
  return omarchy('notification', 'dismiss');
}

// ------------------------------------------------------------------ OSD

export interface OsdOptions {
  /** Omarchy OSD icon name (`brightness`, `volume`, ...) or a glyph. */
  icon?: string;
  message?: string;
  /** 0-100 progress bar. */
  progress?: number;
  duration?: number;
}

/** Shows Omarchy's on-screen display (the volume/brightness pill). */
export function osd(options: OsdOptions) {
  const args = ['omarchy-osd'];
  if (options.icon) args.push('-i', options.icon);
  if (options.message) args.push('-m', options.message);
  if (options.progress != null) args.push('-p', String(Math.round(options.progress)));
  if (options.duration != null) args.push('-d', String(options.duration));
  return run(args);
}

// ------------------------------------------------------------------ shell IPC & menu

/** Calls the running Omarchy shell (Quickshell) over its IPC: `omarchy-shell <target> <method> ...`. */
export function shellCall(target: string, method: string, ...args: string[]) {
  return run(['omarchy-shell', target, method, ...args]);
}

/** Opens the Omarchy menu at a route (`root`, `appearance`, `setup.power`, ...). */
export function openMenu(route = 'root') {
  return run(['omarchy-menu', 'summon', route]);
}

/** Re-reads menu extensions (after editing ~/.config/omarchy/extensions). */
export function refreshMenu() {
  return run(['omarchy-menu', 'refresh']);
}

// ------------------------------------------------------------------ toggles

export type ToggleName = 'nightlight' | 'idle' | 'notification-silencing' | 'animations' | 'bar' | 'screensaver' | 'touchpad' | 'suspend';

export interface ToggleInfo {
  name: ToggleName;
  label: string;
  glyph: string;
  description: string;
}

export const TOGGLES: ToggleInfo[] = [
  { name: 'nightlight', label: 'Nightlight', glyph: '󰖔', description: 'Warm the display (hyprsunset)' },
  { name: 'idle', label: 'Stay awake', glyph: '󰅶', description: 'Skip idle lock and screensaver' },
  { name: 'notification-silencing', label: 'Do not disturb', glyph: '󰂛', description: 'Silence notifications' },
  { name: 'animations', label: 'Animations', glyph: '󰪐', description: 'Window and workspace animations' },
  { name: 'bar', label: 'Top bar', glyph: '󰍜', description: 'Show or hide the bar' },
  { name: 'screensaver', label: 'Screensaver', glyph: '󱄄', description: 'Run the screensaver when idle' },
];

/** Flips an Omarchy toggle (`omarchy-toggle-<name>`). */
export function toggle(name: ToggleName) {
  return run([`omarchy-toggle-${name}`]);
}

/** Reads a toggle's state without changing it. */
export async function toggleState(name: ToggleName): Promise<boolean | null> {
  switch (name) {
    case 'idle':
      return exists(`${homeDir()}/.local/state/omarchy/indicators/stay-awake`);
    case 'nightlight': {
      const { stdout, ok } = await run(['hyprctl', 'hyprsunset', 'temperature']);
      const temp = parseInt(stdout.match(/\d+/)?.[0] ?? '', 10);
      return ok && Number.isFinite(temp) ? temp < 6000 : false;
    }
    case 'notification-silencing': {
      const { stdout, ok } = await run(['omarchy-shell', 'notifications', 'isDnd']);
      return ok ? stdout.trim() === 'on' : null;
    }
    case 'animations': {
      // Exits 0 when animations are OFF (toggle or CPU-only session).
      const { ok } = await run(['omarchy-hyprland-animations-off']);
      return !ok;
    }
    // The rest are "<x>-off" flag files under toggles/. Most omarchy-toggle-* scripts
    // ignore arguments and flip immediately, so state is never read by running them.
    case 'bar':
    case 'screensaver':
    case 'suspend':
      return !exists(`${homeDir()}/.local/state/omarchy/toggles/${name}-off`);
    default:
      return null;
  }
}

// ------------------------------------------------------------------ power

export type PowerProfile = 'power-saver' | 'balanced' | 'performance';

export async function powerProfiles(): Promise<{ current: PowerProfile | null; available: PowerProfile[] }> {
  const [list, get] = await Promise.all([run(['powerprofilesctl', 'list']), run(['powerprofilesctl', 'get'])]);
  const available = [...list.stdout.matchAll(/^\s*\*?\s*([a-z-]+):\s*$/gm)].map((m) => m[1] as PowerProfile);
  return { current: get.ok ? (get.stdout.trim() as PowerProfile) : null, available };
}

export function setPowerProfile(profile: PowerProfile) {
  return which('omarchy-powerprofiles-set') ? run(['omarchy-powerprofiles-set', profile]) : run(['powerprofilesctl', 'set', profile]);
}

export const lock = () => run(['omarchy-system-lock']);
export const suspend = () => run(['systemctl', 'suspend']);

// ------------------------------------------------------------------ launch & capture

/** Launches a desktop app the Omarchy way (uwsm scope, detached). */
export function launchApp(command: string[]) {
  return which('uwsm-app') ? launch(['uwsm-app', '--', ...command]) : launch(command);
}

/** Focuses an existing window matching `pattern` or launches `command`. */
export function launchOrFocus(pattern: string, command: string[]) {
  return launch(['omarchy-launch-or-focus', pattern, '--', ...command]);
}

/** Opens a floating terminal running a command (Omarchy's "presentation" terminal). */
export function terminal(command: string) {
  return launch(['omarchy-launch-floating-terminal-with-presentation', command]);
}

export const openUrl = (url: string) => launch(['xdg-open', url]);
export const screenshot = () => launch(['omarchy-capture-screenshot']);
export const screenrecord = () => launch(['omarchy-capture-screenrecording']);
export const colorPick = async () => (await run(['hyprpicker', '-a'])).stdout.trim();

// ------------------------------------------------------------------ info

export function omarchyVersion(): string | null {
  return (readText('/usr/share/omarchy/version') ?? '').trim() || null;
}

export async function updateAvailable(): Promise<boolean> {
  return (await run(['omarchy-update-available'])).ok;
}
