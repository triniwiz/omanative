/**
 * Hyprland over its own IPC sockets: no `hyprctl` processes, no polling.
 *
 *   .socket.sock   request/response (`j/clients`, `dispatch ...`)
 *   .socket2.sock  the live event feed (`workspace>>2`, `openwindow>>...`)
 *
 * Omarchy 4 runs Hyprland's Lua config, so dispatchers are Lua expressions
 * (`hl.dsp.focus({ workspace = "2" })`); the helpers below write them for you.
 */
import { env, isLinux, listDir, pid, runtimeDir, socketLines, socketRequest, type Disposable } from './native';

export interface HyprWorkspaceRef {
  id: number;
  name: string;
}

export interface HyprClient {
  address: string;
  mapped: boolean;
  hidden: boolean;
  at: [number, number];
  size: [number, number];
  workspace: HyprWorkspaceRef;
  floating: boolean;
  pinned: boolean;
  fullscreen: number;
  monitor: number;
  class: string;
  title: string;
  initialClass: string;
  initialTitle: string;
  pid: number;
  xwayland: boolean;
  focusHistoryID: number;
  tags?: string[];
}

export interface HyprWorkspace {
  id: number;
  name: string;
  monitor: string;
  monitorID: number;
  windows: number;
  hasfullscreen: boolean;
  lastwindow: string;
  lastwindowtitle: string;
}

export interface HyprMonitor {
  id: number;
  name: string;
  description: string;
  width: number;
  height: number;
  refreshRate: number;
  x: number;
  y: number;
  scale: number;
  focused: boolean;
  activeWorkspace: HyprWorkspaceRef;
}

export interface HyprBind {
  modmask: number;
  key: string;
  /** XKB keycode, set instead of `key` for `code:N` binds. */
  keycode: number;
  description: string;
  dispatcher: string;
  arg: string;
  has_description: boolean;
  submap: string;
}

/** Every event Hyprland emits on socket2, by name; the payload is the raw `a,b,c` text. */
export type HyprEventName =
  | 'workspace'
  | 'workspacev2'
  | 'focusedmon'
  | 'activewindow'
  | 'activewindowv2'
  | 'fullscreen'
  | 'monitoradded'
  | 'monitorremoved'
  | 'createworkspace'
  | 'destroyworkspace'
  | 'moveworkspace'
  | 'openwindow'
  | 'closewindow'
  | 'movewindow'
  | 'movewindowv2'
  | 'windowtitle'
  | 'windowtitlev2'
  | 'changefloatingmode'
  | 'urgent'
  | 'submap'
  | 'pin'
  | 'configreloaded'
  | (string & {});

export interface HyprEvent {
  name: HyprEventName;
  data: string;
  /** `data` split on commas (Hyprland's field separator). */
  args: string[];
}

function instanceDir(): string | null {
  const base = `${runtimeDir()}/hypr`;
  const signature = env('HYPRLAND_INSTANCE_SIGNATURE');
  if (signature) return `${base}/${signature}`;
  // Launched outside the session's environment (ssh, a systemd unit): take the live instance.
  const instances = listDir(base);
  return instances.length ? `${base}/${instances[instances.length - 1]}` : null;
}

/** Whether a Hyprland session is reachable. */
export function available(): boolean {
  return isLinux && !!instanceDir();
}

/** Raw request on Hyprland's command socket (`clients`, `j/monitors`, `dispatch ...`). */
export function request(command: string): string {
  const dir = instanceDir();
  if (!dir) return '';
  return socketRequest(`${dir}/.socket.sock`, command) ?? '';
}

/** A `j/` request parsed as JSON. */
export function json<T = unknown>(command: string): T {
  const text = request(`j/${command}`);
  try {
    return JSON.parse(text) as T;
  } catch {
    return [] as unknown as T;
  }
}

export const clients = () => json<HyprClient[]>('clients').filter((c) => c.mapped !== false);
export const workspaces = () => json<HyprWorkspace[]>('workspaces').sort((a, b) => a.id - b.id);
export const monitors = () => json<HyprMonitor[]>('monitors');
export const binds = () => json<HyprBind[]>('binds');
export const activeWindow = () => {
  const w = json<HyprClient | Record<string, never>>('activewindow');
  return w && 'address' in w ? (w as HyprClient) : null;
};
export const activeWorkspace = () => json<HyprWorkspace>('activeworkspace');
export const version = () => json<{ tag: string; version?: string }>('version');

// ------------------------------------------------------------------ dispatch

const lua = (value: unknown): string => {
  if (typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value && typeof value === 'object') {
    return `{ ${Object.entries(value)
      .map(([k, v]) => `${k} = ${lua(v)}`)
      .join(', ')} }`;
  }
  return 'nil';
};

/**
 * Runs a Hyprland Lua dispatcher, e.g. `dispatch('hl.dsp.window.close()')`, or a
 * dispatcher name plus a table: `dispatch('window.float', { action: 'toggle' })`.
 * Resolves `true` when Hyprland answered `ok`.
 */
export function dispatch(expression: string, args?: Record<string, unknown>): boolean {
  const expr = args !== undefined || !expression.includes('(') ? `hl.dsp.${expression.replace(/^hl\.dsp\./, '')}(${args ? lua(args) : ''})` : expression;
  const reply = request(`dispatch ${expr}`).trim();
  if (reply !== 'ok') console.warn(`[omanative] hyprland dispatch failed: ${expr} -> ${reply}`);
  return reply === 'ok';
}

const target = (address: string) => `address:${address}`;

export const focusWorkspace = (workspace: number | string) => dispatch('focus', { workspace: String(workspace) });
export const focusWindow = (address: string) => dispatch('focus', { window: target(address) });
export const closeWindow = (address: string) => dispatch('window.close', { window: target(address) });
export const moveWindowToWorkspace = (address: string, workspace: number | string, follow = false) =>
  dispatch('window.move', { workspace: String(workspace), window: target(address), follow });
export const setFloating = (address: string, action: 'on' | 'off' | 'toggle' = 'toggle') =>
  dispatch('window.float', { action, window: target(address) });
export const centerWindow = (address: string) => dispatch('window.center', { window: target(address) });
export const pinWindow = (address: string, action: 'on' | 'off' | 'toggle' = 'toggle') =>
  dispatch('window.pin', { action, window: target(address) });
export const fullscreenWindow = (address: string, mode: 'fullscreen' | 'maximized' = 'fullscreen') =>
  dispatch('window.fullscreen', { mode, action: 'toggle', window: target(address) });
export const resizeWindow = (address: string, width: number, height: number) =>
  dispatch('window.resize', { x: width, y: height, window: target(address) });
export const toggleSpecial = (name = 'scratchpad') => dispatch(`hl.dsp.workspace.toggle_special(${lua(name)})`);

/** This app's own Hyprland window (matched by pid), once it's mapped. */
export function selfWindow(): HyprClient | null {
  const me = pid();
  return clients().find((c) => c.pid === me) ?? null;
}

// ------------------------------------------------------------------ events

const handlers = new Map<string, Set<(event: HyprEvent) => void>>();
let feed: Disposable | null = null;

function ensureFeed() {
  if (feed) return;
  const dir = instanceDir();
  if (!dir) return;
  feed = socketLines(`${dir}/.socket2.sock`, (line) => {
    const split = line.indexOf('>>');
    if (split < 0) return;
    const event: HyprEvent = { name: line.slice(0, split), data: line.slice(split + 2), args: line.slice(split + 2).split(',') };
    for (const key of [event.name, '*']) {
      for (const h of handlers.get(key) ?? []) h(event);
    }
  });
}

/**
 * Subscribes to Hyprland events. `'*'` receives all of them. All subscriptions share
 * one socket; it closes when the last one is disposed.
 *
 *   on('workspacev2', ({ args: [id, name] }) => ...)
 */
export function on(name: HyprEventName | '*' | Array<HyprEventName>, handler: (event: HyprEvent) => void): Disposable {
  const names = Array.isArray(name) ? name : [name];
  for (const n of names) {
    if (!handlers.has(n)) handlers.set(n, new Set());
    handlers.get(n)!.add(handler);
  }
  ensureFeed();
  return {
    dispose() {
      for (const n of names) handlers.get(n)?.delete(handler);
      if ([...handlers.values()].every((s) => s.size === 0)) {
        feed?.dispose();
        feed = null;
      }
    },
  };
}

/** Events that change the window/workspace layout, for views that mirror it. */
export const LAYOUT_EVENTS: HyprEventName[] = [
  'workspacev2',
  'createworkspace',
  'destroyworkspace',
  'moveworkspace',
  'openwindow',
  'closewindow',
  'movewindowv2',
  'windowtitlev2',
  'activewindowv2',
  'changefloatingmode',
  'fullscreen',
  'pin',
  'focusedmon',
  'monitoradded',
  'monitorremoved',
];

const MODS: Array<[number, string]> = [
  [64, 'SUPER'],
  [4, 'CTRL'],
  [8, 'ALT'],
  [1, 'SHIFT'],
];

/** `SUPER + SHIFT + K` from a bind's modmask and key. */
// XKB keycodes (evdev + 8) for the rows binds usually use, US layout.
const KEYCODES: Record<number, string> = Object.fromEntries([
  ...'1234567890-='.split('').map((k, i) => [10 + i, k]),
  ...'QWERTYUIOP[]'.split('').map((k, i) => [24 + i, k]),
  ...'ASDFGHJKL;\''.split('').map((k, i) => [38 + i, k]),
  ...'ZXCVBNM,./'.split('').map((k, i) => [52 + i, k]),
  [9, 'ESCAPE'], [22, 'BACKSPACE'], [23, 'TAB'], [36, 'RETURN'], [49, '`'], [65, 'SPACE'],
]);

export function formatBind(bind: Pick<HyprBind, 'modmask' | 'key'> & { keycode?: number }): string {
  const mods = MODS.filter(([bit]) => bind.modmask & bit).map(([, n]) => n);
  const key = bind.key || (bind.keycode ? (KEYCODES[bind.keycode] ?? `code:${bind.keycode}`) : '');
  return [...mods, key.toUpperCase()].filter(Boolean).join(' + ');
}
