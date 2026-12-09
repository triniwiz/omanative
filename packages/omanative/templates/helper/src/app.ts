/**
 * __APP_NAME__: a headless Omarchy helper. No window: it runs on the
 * NativeScript runtime's GLib loop, reacting to the desktop.
 *
 *   omanative dev        run it in this terminal (Ctrl+C stops it)
 *   omanative install    run it as a systemd user service, started with your session
 *   omanative logs __SLUG__
 *
 * Everything below is push-based: Hyprland's event socket and a file monitor on
 * Omarchy's theme state. It idles at zero CPU between events.
 */
import { hypr, native, notify, theme } from '@omanative/core';

const log = (...args: unknown[]) => console.log(`[__SLUG__]`, ...args);

// Stay up with no window open.
native.keepAlive();

// 1. Tell the user when the theme changes (any way: menu, keybinding, CLI).
theme.onChange((next) => {
  log(`theme -> ${next.name} (${next.mode})`);
  notify(`Theme: ${next.name}`, `${next.mode === 'dark' ? 'Dark' : 'Light'} theme with accent ${next.palette.accent}`, { glyph: '󰏘', urgency: 'low' });
});

// 2. Surface urgent windows (a terminal bell, a chat mention) with a "Show" action.
hypr.on('urgent', ({ data: address }) => {
  const client = hypr.clients().find((c) => c.address.replace(/^0x/, '') === address.replace(/^0x/, ''));
  if (!client) return;
  log(`urgent: ${client.class} "${client.title}"`);
  notify(client.title || client.class, `Wants your attention on workspace ${client.workspace.name}`, {
    glyph: '󰂚',
    urgency: 'normal',
    actions: [{ label: 'Show', run: ['hyprctl', 'dispatch', `hl.dsp.focus({ window = "address:${client.address}" })`] }],
  });
});

// 3. Keep a tally of how windows are spread (a place to grow your own logic:
//    auto-moving apps, per-workspace wallpapers, focus timers...).
hypr.on(['openwindow', 'closewindow'], (event) => {
  const perWorkspace = new Map<string, number>();
  for (const c of hypr.clients()) perWorkspace.set(c.workspace.name, (perWorkspace.get(c.workspace.name) ?? 0) + 1);
  log(`${event.name}: ${[...perWorkspace].map(([ws, n]) => `${ws}:${n}`).join(' ') || 'no windows'}`);
});

log(`watching Hyprland ${hypr.available() ? 'and' : '(not found!) and'} the Omarchy theme (${theme.current()?.name ?? 'none'})`);
