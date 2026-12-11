/**
 * `omarchy.init()`: one call that makes a NativeScript app a native Omarchy citizen.
 *
 *  - Identity: the Wayland app_id is the app id, so Hyprland rules, the dock and
 *    `omarchy-launch-or-focus` find the window.
 *  - Chrome: no GTK titlebar (Omarchy is a tiling desktop; Hyprland draws the border).
 *  - Theme: shadcn tokens come from the active Omarchy theme and follow
 *    `omarchy-theme-set` live, light/dark included. The Omarchy font too.
 *  - Keyboard: Ctrl+Q / Ctrl+W, optional Escape-to-close, and app-wide shortcuts.
 *  - Utilities: optional close-on-blur, for launcher-style popups.
 */
import { addTaggedAdditionalCSS, Application, removeTaggedAdditionalCSS } from '@nativescript/core';
import { isLinux, type Disposable } from './native';
import * as theme from './theme';
import type { OmarchyTheme } from './theme';

const G: any = globalThis;

export interface InitOptions {
  /** Live Omarchy theming of shadcn tokens. Default true. */
  theme?: boolean;
  /**
   * `'omarchy'` uses the Omarchy font (`omarchy-font-current`) for all text,
   * `'system'` leaves fonts alone, or a font family name. Default `'omarchy'`.
   */
  font?: 'omarchy' | 'system' | (string & {});
  /** `'none'` (default) hides the GTK titlebar; `'native'` keeps GTK's. */
  chrome?: 'none' | 'native';
  /** Window defaults (also `linux.window` in nativescript.config.ts). */
  window?: { width?: number; height?: number; minWidth?: number; minHeight?: number; title?: string };
  /** Close the window on Escape (utilities). Default false. */
  closeOnEscape?: boolean;
  /** Close when the window loses focus (popups). Default false. */
  closeOnBlur?: boolean;
  /** Extra CSS variables layered over the theme tokens, recomputed on theme change. */
  tokens?: (theme: OmarchyTheme) => Record<string, string>;
  /** App id / name override; normally taken from nativescript.config.ts. */
  id?: string;
  name?: string;
}

let options: InitOptions = {};
let active: OmarchyTheme | null = null;
let initialized = false;
const themeListeners = new Set<(t: OmarchyTheme) => void>();

// ------------------------------------------------------------------ shortcuts

type ShortcutHandler = () => void | boolean;
const shortcuts = new Map<string, Set<ShortcutHandler>>();

const MOD_BITS: Record<string, number> = {
  shift: 1,
  ctrl: 4,
  control: 4,
  alt: 8,
  super: 1 << 26,
  meta: 1 << 28,
};
const MOD_MASK = 1 | 4 | 8 | (1 << 26) | (1 << 28);

function normalize(combo: string): string {
  const parts = combo.toLowerCase().split('+').map((p) => p.trim()).filter(Boolean);
  const key = parts.pop() ?? '';
  const mods = parts.map((m) => (m === 'control' ? 'ctrl' : m)).sort();
  return [...mods, key === 'esc' ? 'escape' : key].join('+');
}

function comboFromEvent(keyval: number, state: number): string {
  const name = keyName(keyval);
  const mods = Object.entries({ alt: 8, ctrl: 4, meta: 1 << 28, shift: 1, super: 1 << 26 })
    .filter(([, bit]) => state & MOD_MASK & bit)
    .map(([m]) => m);
  return [...mods, name].join('+');
}

/**
 * Registers an app-wide keyboard shortcut (`'ctrl+k'`, `'escape'`, `'super+shift+p'`).
 * Return `false` from the handler to let the key through to the focused view.
 */
export function shortcut(combo: string, handler: ShortcutHandler): Disposable {
  const key = normalize(combo);
  if (!shortcuts.has(key)) shortcuts.set(key, new Set());
  shortcuts.get(key)!.add(handler);
  return { dispose: () => shortcuts.get(key)?.delete(handler) };
}

// ------------------------------------------------------------------ held keys

type KeyListener = (key: string, down: boolean) => void;
const held = new Set<string>();
const keyListeners = new Set<KeyListener>();
const KEY_ALIASES: Record<string, string> = { esc: 'escape', enter: 'return', ' ': 'space', arrowleft: 'left', arrowright: 'right', arrowup: 'up', arrowdown: 'down' };

const keyName = (keyval: number): string => (G.gdk_keyval_name(G.gdk_keyval_to_lower(keyval)) ?? '').toString().toLowerCase();
const normalizeKey = (key: string) => KEY_ALIASES[key.toLowerCase()] ?? key.toLowerCase();

function setKey(key: string, down: boolean) {
  if (!key || held.has(key) === down) return;
  if (down) held.add(key);
  else held.delete(key);
  for (const l of [...keyListeners]) l(key, down);
}

function releaseKeys() {
  for (const key of [...held]) setKey(key, false);
}

/** Whether a key is held, by its GDK name (`'left'`, `'a'`, `'space'`, `'return'`; `'enter'` and `'arrowleft'` work too). */
export function isKeyDown(key: string): boolean {
  return held.has(normalizeKey(key));
}

/** Every key going down or up (not auto-repeats). Keys still held when the window loses focus go up. */
export function onKey(listener: KeyListener): Disposable {
  keyListeners.add(listener);
  return { dispose: () => keyListeners.delete(listener) };
}

function attachKeys(window: any) {
  const controller = G.gtk_event_controller_key_new();
  G.gtk_event_controller_set_propagation_phase(controller, 1 /* GTK_PHASE_CAPTURE */);
  G.g_signal_connect(controller, 'key-released', (_c: any, keyval: number) => setKey(keyName(keyval), false));
  G.g_signal_connect(controller, 'key-pressed', (_c: any, keyval: number, _code: number, state: number) => {
    setKey(keyName(keyval), true);
    const handlers = shortcuts.get(comboFromEvent(keyval, state));
    if (!handlers?.size) return 0;
    let handled = false;
    for (const h of [...handlers]) handled = h() !== false || handled;
    return handled ? 1 : 0;
  });
  G.gtk_widget_add_controller(window, controller);
}

// ------------------------------------------------------------------ windows

function decorate(window: any) {
  if (options.chrome !== 'native') G.gtk_window_set_decorated(window, 0);
  const w = options.window;
  if (w?.width || w?.height) G.gtk_window_set_default_size(window, w.width ?? 1024, w.height ?? 768);
  if (w?.minWidth || w?.minHeight) G.gtk_widget_set_size_request(window, w.minWidth ?? -1, w.minHeight ?? -1);
  if (w?.title || options.name) G.gtk_window_set_title(window, w?.title ?? options.name);
  attachKeys(window);
  G.g_signal_connect(window, 'notify::is-active', () => {
    if (!G.gtk_window_is_active(window)) releaseKeys();
  });
  if (options.closeOnBlur) {
    let seenActive = false;
    G.g_signal_connect(window, 'notify::is-active', () => {
      const isActive = !!G.gtk_window_is_active(window);
      if (isActive) seenActive = true;
      else if (seenActive) G.gtk_window_close(window);
    });
  }
}

/** The GTK windows the app has open. */
export function nativeWindows(): any[] {
  const app: any = Application;
  const list = app._getWindows?.() ?? [];
  return list.map((w: any) => w.linux?.window ?? w.nativeWindow).filter(Boolean);
}

/** Closes every window, which ends the app. */
export function quit() {
  for (const w of nativeWindows()) G.gtk_window_close(w);
}

/** Closes the focused window (or the primary one). */
export function closeWindow() {
  const windows = nativeWindows();
  const focused = windows.find((w) => G.gtk_window_is_active(w)) ?? windows[0];
  if (focused) G.gtk_window_close(focused);
}

// ------------------------------------------------------------------ theme

const coreSetAppearance = (Application as any).linux?.setAppearance as ((mode: 'dark' | 'light') => void) | undefined;

/**
 * Tells GTK (its own widgets: entries, scrollbars, dialogs) and core (the
 * `.ns-dark`/`.ns-light` root class) which appearance the Omarchy theme has.
 */
function setGtkAppearance(mode: 'dark' | 'light') {
  if (coreSetAppearance) {
    coreSetAppearance.call(Application.linux, mode);
    return;
  }
  // older core: read by the Vite plugin's patch
  G.__omanativeAppearance = mode;
  setColorScheme(mode);
}

/** GTK 4.20+ takes `gtk-interface-color-scheme`; older GTK the prefer-dark flag. */
function setColorScheme(mode: 'dark' | 'light') {
  const settings = G.gtk_settings_get_default?.();
  if (!settings) return;
  const klass = G.g_type_class_peek(G.gtk_settings_get_type());
  if (klass && G.g_object_class_find_property(klass, 'gtk-interface-color-scheme')) {
    G.g_object_set(settings, 'gtk-interface-color-scheme', mode === 'dark' ? 2 /* DARK */ : 3 /* LIGHT */, null);
  } else {
    G.g_object_set(settings, 'gtk-application-prefer-dark-theme', mode === 'dark' ? 1 : 0, null);
  }
}

G.__omanativeSetColorScheme = setColorScheme;

function fontCss(): string {
  const choice = options.font ?? 'omarchy';
  if (choice === 'system') return '';
  const family = choice === 'omarchy' ? theme.font() : choice;
  return family ? `.ns-root, .ns-modal { font-family: "${family}"; }\n` : '';
}

let fontRule = '';

const CSS_TAG = 'omanative-theme';
let desktop: OmarchyTheme | null = null;
let preview: OmarchyTheme | null = null;
let previewTimer: ReturnType<typeof setTimeout> | null = null;

/** Follows the desktop theme; a preview, while one is set, stays on screen. */
function applyTheme(next: OmarchyTheme, initial: boolean) {
  desktop = next;
  if (!preview) paint(next, initial);
}

/**
 * Paints the app with a theme. The stylesheet is replaced by tag rather than
 * added, so live previews and long sessions with many theme switches don't pile
 * up stylesheets.
 */
function paint(next: OmarchyTheme, initial = false) {
  active = next;
  const extra = options.tokens?.(next) ?? {};
  removeTaggedAdditionalCSS(CSS_TAG);
  addTaggedAdditionalCSS(theme.stylesheet(next, extra) + fontRule, CSS_TAG);
  setGtkAppearance(next.mode);
  const root: any = Application.getRootView?.();
  if (!initial && root) {
    // Pin core's appearance to the theme's (it otherwise follows the GTK setting).
    const app: any = Application;
    app.setAutoSystemAppearanceChanged?.(true);
    app.systemAppearanceChanged?.(root, next.mode);
    // Variables resolve when a view's style is applied: re-apply the whole tree.
    const restyle = (view: any) => {
      view._onCssStateChange?.();
      view.eachChild?.((child: any) => {
        restyle(child);
        return true;
      });
    };
    restyle(root);
    for (const modal of root._getRootModalViews?.() ?? []) restyle(modal);
  }
  for (const l of [...themeListeners]) l(next);
}

/** The theme the app is currently painted with (a preview while one is set). */
export function activeTheme(): OmarchyTheme | null {
  return active;
}

/**
 * Paints this app with `theme` without touching the desktop, e.g. to preview a
 * palette while editing it; `null` goes back to the desktop theme. Calls are
 * coalesced, so it's fine to call on every slider move.
 */
export function previewTheme(next: OmarchyTheme | null) {
  preview = next;
  if (previewTimer) return;
  previewTimer = setTimeout(() => {
    previewTimer = null;
    const target = preview ?? desktop;
    if (target && target !== active) paint(target);
  }, 32);
}

/** Called after the app re-themed (follows `omarchy-theme-set`). */
export function onThemeApplied(listener: (t: OmarchyTheme) => void): Disposable {
  themeListeners.add(listener);
  return { dispose: () => themeListeners.delete(listener) };
}

// ------------------------------------------------------------------ init

/**
 * Wires the app into Omarchy. Call once, before `Application.run()` /
 * `startReactApp()`. Safe on other platforms (does nothing).
 */
export function init(opts: InitOptions = {}) {
  if (initialized || !isLinux) return;
  initialized = true;
  options = opts;

  if (opts.id) G.g_set_prgname(opts.id);
  // Read the theme now so core creates the first window in the right appearance.
  if (opts.theme !== false) {
    const initial = theme.current();
    if (initial) setGtkAppearance(initial.mode);
  }

  // Every GTK window core makes goes through _newGtkWindow: decorate it before it maps.
  const app: any = Application;
  const make = app._newGtkWindow;
  if (typeof make === 'function') {
    app._newGtkWindow = function (...args: unknown[]) {
      const window = make.apply(this, args);
      try {
        decorate(window);
      } catch (e) {
        console.error('[omanative] window setup failed:', e);
      }
      return window;
    };
  }

  shortcut('ctrl+q', () => quit());
  shortcut('ctrl+w', () => closeWindow());
  if (opts.closeOnEscape) shortcut('escape', () => closeWindow());

  const start = () => {
    fontRule = fontCss();
    if (opts.theme === false) {
      if (fontRule) Application.addCss(fontRule);
      return;
    }
    const first = theme.current();
    if (first) applyTheme(first, true);
    theme.onChange((next) => applyTheme(next, false));
  };
  // After gtk_init (GtkSettings exist) and before the first window's content.
  // Code loaded after startup (Vite HMR) has already missed ready.
  if (G.gtk_is_initialized?.()) start();
  else Application.on((Application as any).readyEvent ?? 'ready', start);
}
