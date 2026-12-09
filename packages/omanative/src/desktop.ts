/**
 * The desktop's appearance from the XDG Settings portal (GNOME, KDE and most others):
 * color scheme and accent color, with change notifications.
 */
import { cstr, isLinux, takeCString, type Disposable } from './native';

const G: any = globalThis;
const APPEARANCE = 'org.freedesktop.appearance';

// undefined: not looked up yet; null: no portal
let portal: any;

function settings(): any {
  if (portal !== undefined) return portal;
  portal = null;
  if (!isLinux) return null;
  const error = new G.interop.Reference(G.interop.types.pointer, null);
  portal =
    G.g_dbus_proxy_new_for_bus_sync(
      2 /* G_BUS_TYPE_SESSION */,
      1 /* G_DBUS_PROXY_FLAGS_DO_NOT_LOAD_PROPERTIES */,
      null,
      'org.freedesktop.portal.Desktop',
      '/org/freedesktop/portal/desktop',
      'org.freedesktop.portal.Settings',
      null,
      error,
    ) ?? null;
  if (error.value) G.g_error_free(error.value);
  return portal;
}

function printed(variant: any): string {
  return takeCString(G.g_variant_print(variant, false)) ?? '';
}

function read(key: string): string | null {
  const proxy = settings();
  if (!proxy) return null;
  // ReadOne is portal version 2; Read wraps the value in one more variant
  for (const method of ['ReadOne', 'Read']) {
    const args = G.g_variant_parse(null, `('${APPEARANCE}', '${key}')`, null, null, null);
    const error = new G.interop.Reference(G.interop.types.pointer, null);
    const result = G.g_dbus_proxy_call_sync(proxy, method, args, 0, 1000, null, error);
    if (error.value) G.g_error_free(error.value);
    if (result) {
      const text = printed(result);
      G.g_variant_unref(result);
      return text;
    }
  }
  return null;
}

function schemeOf(text: string | null): 'dark' | 'light' | null {
  const value = text?.match(/uint32 (\d+)/)?.[1];
  return value === '1' ? 'dark' : value === '2' ? 'light' : null;
}

function accentOf(text: string | null): string | null {
  const rgb = text?.match(/\(\s*([-\d.e+]+),\s*([-\d.e+]+),\s*([-\d.e+]+)\s*\)/);
  if (!rgb) return null;
  const channels = rgb.slice(1, 4).map(Number);
  // out of range means the user picked none
  if (channels.some((c) => !(c >= 0 && c <= 1))) return null;
  return '#' + channels.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
}

/** Whether the desktop serves the Settings portal. */
export function available(): boolean {
  return settings() != null;
}

/** The desktop's preferred color scheme, or null when it has no preference. */
export function colorScheme(): 'dark' | 'light' | null {
  return schemeOf(read('color-scheme'));
}

/** The desktop's accent color as `#rrggbb`, or null when it has none. */
export function accentColor(): string | null {
  return accentOf(read('accent-color'));
}

/** Calls `listener` when the color scheme or accent color changes. */
export function onChange(listener: () => void): Disposable {
  const proxy = settings();
  if (!proxy) return { dispose() {} };
  const id = G.g_signal_connect(proxy, 'g-signal', (_proxy: any, _sender: any, signal: any, params: any) => {
    if (cstr(signal) !== 'SettingChanged') return;
    const text = printed(params);
    if (text.includes(`'${APPEARANCE}'`) && /'(color-scheme|accent-color)'/.test(text)) listener();
  });
  return { dispose: () => G.g_signal_handler_disconnect(proxy, id) };
}
