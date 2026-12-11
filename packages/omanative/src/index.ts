/**
 * Omanative: NativeScript, native to Omarchy.
 *
 *   import { omarchy } from '@omanative/core';
 *   omarchy.init();                                // theme, font, window, keys
 *   await omarchy.notify('Backup done', '12 GB', { glyph: '󰁯' });
 *   omarchy.hypr.focusWorkspace(3);
 *   omarchy.theme.set('nord');
 *
 * Each namespace is also a named export: `import { hypr, theme } from '@omanative/core'`.
 */
import * as native from './native';
import * as theme from './theme';
import * as hypr from './hyprland';
import * as shell from './shell';
import * as system from './system';
import * as app from './app';
import * as desktop from './desktop';

export { native, theme, hypr, shell, system, desktop };
export * from './color';
export type { OmarchyTheme, Palette, Tokens, Mode, ColorKey, ColorGroup, SaveOptions } from './theme';
export type { HyprClient, HyprWorkspace, HyprMonitor, HyprBind, HyprEvent, HyprEventName } from './hyprland';
export type { NotifyOptions, NotifyAction, OsdOptions, ToggleName, PowerProfile } from './shell';
export type { RunResult, RunOptions, Disposable } from './native';
export type { InitOptions } from './app';

export const { init, shortcut, isKeyDown, onKey, quit, closeWindow, activeTheme, onThemeApplied, nativeWindows, previewTheme } = app;
export const { notify, osd, toggle, toggleState, openMenu, launchApp, launchOrFocus, terminal, openUrl } = shell;
export const { run, sh, launch, readText, writeText, watch, which, isLinux } = native;

/** Everything under one name, for `omarchy.<thing>` call sites. */
export const omarchy = {
  init: app.init,
  shortcut: app.shortcut,
  isKeyDown: app.isKeyDown,
  onKey: app.onKey,
  quit: app.quit,
  closeWindow: app.closeWindow,
  isOmarchy: theme.isOmarchy,
  theme,
  desktop,
  hypr,
  system,
  shell,
  native,
  notify: shell.notify,
  osd: shell.osd,
  toggle: shell.toggle,
  toggleState: shell.toggleState,
  menu: shell.openMenu,
  run: native.run,
  sh: native.sh,
  launch: shell.launchApp,
  launchOrFocus: shell.launchOrFocus,
  terminal: shell.terminal,
  /** `omarchy.cmd('theme', 'bg', 'next')` runs `omarchy-theme-bg-next`. */
  cmd: shell.omarchy,
};

export default omarchy;
