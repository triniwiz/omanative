# @omanative/core

The library and CLI for Omanative apps. It is TypeScript over the NativeScript Linux runtime's GLib, GIO and GTK bindings.

```ts
import { omarchy } from '@omanative/core';

omarchy.init();
omarchy.notify('Backup done', '42 GB in 3m', { glyph: '󰁯' });
omarchy.hypr.on('openwindow', (e) => console.log(e.data));
await omarchy.theme.set('catppuccin-latte');
```

The namespaces are also named exports: `theme`, `desktop`, `hypr`, `shell`, `system`, `native`.

On other Linux desktops, the theme comes from the XDG Settings portal (color scheme and accent color, through `desktop`), Hyprland queries return empty lists, and `omarchy.isOmarchy()` returns false.

## `init(options?)`

Call `init` once in `app.ts(x)`, before `startReactApp` or `Application.run`.

| Option | Default | |
| --- | --- | --- |
| `theme` | `true` | Apply the active theme as shadcn tokens, and re-apply it when the theme changes (including GTK's light/dark) |
| `font` | `'omarchy'` | `'omarchy'` (from `omarchy-font-current`), `'system'`, or a font family |
| `chrome` | `'none'` | `'none'` hides GTK's titlebar; `'native'` keeps it |
| `window` | | `{ width, height, minWidth, minHeight, title }` |
| `closeOnEscape` | `false` | Close the window on Escape |
| `closeOnBlur` | `false` | Close the window when it loses focus |
| `tokens` | | `(theme) => ({ '--sidebar': theme.palette.darker_background })`: extra CSS variables, recomputed for each theme |

Ctrl+Q quits and Ctrl+W closes the window. `shortcut('ctrl+k', fn)` adds a shortcut and returns a disposable; return `false` from `fn` to let the key through. For games, `isKeyDown('left')` says whether a key is held, and `onKey((key, down) => ...)` reports every press and release. Also exported: `quit()`, `closeWindow()`, `nativeWindows()`, `activeTheme()` and `onThemeApplied(fn)`.

`previewTheme(theme)` paints only this app with another theme, and `previewTheme(null)` goes back to the desktop's. You can call it on every slider move: calls are coalesced and the stylesheet is replaced in place.

### Theme classes

The shadcn classes (`bg-primary`, `text-muted-foreground`, `border-border`, `bg-chart-3`, …) follow the theme:
- `--primary` is the accent and `--card` the lighter background.
- `--chart-1` to `--chart-5` are ANSI colors.
- Foregrounds are checked for contrast.

The raw palette is available as `--om-*` variables and Tailwind colors such as `text-om-accent`, `bg-om-red` and `bg-om-bright_blue`.

## `theme`

| | |
| --- | --- |
| `current()` | `{ slug, name, mode, palette, dir, preview, user }`, or `null` |
| `list()` | Packaged and user themes, with their palettes |
| `set(slugOrTheme)` | Runs `omarchy-theme-set` |
| `nextBackground()` | Runs `omarchy-theme-bg-next` |
| `onChange(fn)` | Called once per theme change; returns a disposable |
| `tokens(theme)`, `stylesheet(theme)`, `paletteVariables(theme)` | The mapping `init` uses |
| `font()` | The current Omarchy font |
| `isOmarchy()` | Whether this is an Omarchy desktop |

`palette` uses the keys from Omarchy 4's `colors.toml`. Missing keys are filled in the same way Omarchy fills them.

### Writing themes

Themes are saved to `~/.config/omarchy/themes/<slug>/`, so they appear in Omarchy's theme menu.

| | |
| --- | --- |
| `COLOR_KEYS` | Every `colors.toml` color in file order, with a label, group and usage |
| `deriveShades(palette, mode)` | Recomputes the derived shades from the background, foreground and accent |
| `toColorsToml(palette, mode)` | The palette as a `colors.toml` |
| `save(name, palette, mode, { backgroundsFrom })` | Writes the theme folder and returns its path |
| `remove(slug)` | Runs `omarchy-theme-remove` (user themes only) |
| `paletteFromImage(path, mode, base)` | A palette from an image, using ImageMagick |
| `currentBackground()`, `slugify(name)`, `userThemesDir()` | |

Color helpers: `mix`, `alpha`, `contrast`, `contrastRating`, `readable`, `luminance`, `toHsl`, `fromHsl`, `parseHex`, `toHex`.

## `desktop`

The XDG Settings portal: `available()`, `colorScheme()` (`'dark'`, `'light'` or `null`), `accentColor()`, and `onChange(fn)`.

## `hypr`

Queries go directly to Hyprland's socket and are synchronous: `clients()`, `workspaces()`, `monitors()`, `binds()`, `activeWindow()`, `activeWorkspace()`, `version()`, `selfWindow()`, `available()`. For anything else, use `json(cmd)` or `request(cmd)`.

`on(name | names[] | '*', fn)` subscribes to the event socket and returns a disposable. Each event is `{ name, data, args }`. The whole app shares one connection, which reconnects by itself.

Actions use Hyprland's Lua dispatchers (Lua config, Hyprland 0.50 or later):

```ts
hypr.focusWorkspace(3);
hypr.focusWindow(addr);
hypr.closeWindow(addr);
hypr.moveWindowToWorkspace(addr, 2, false);
hypr.setFloating(addr, 'toggle');
hypr.centerWindow(addr);
hypr.pinWindow(addr);
hypr.resizeWindow(addr, 800, 500);
hypr.fullscreenWindow(addr, 'maximized');
hypr.toggleSpecial('scratchpad');
hypr.dispatch('window.float', { action: 'on' });
hypr.dispatch('hl.dsp.exec_cmd("foot")');
```

`formatBind(bind)` formats a bind as `SUPER + SHIFT + T`.

## `shell`

| | |
| --- | --- |
| `notify(title, body?, opts?)` | An Omarchy notification. Options: `glyph`, `urgency`, `icon`, `timeout`, `sticky`, `transient`, `replaces`, `actions: [{ label, run }]`, `onClick` |
| `dismissNotifications()` | |
| `osd({ icon, message, progress, duration })` | The on-screen display |
| `openMenu(id?)`, `refreshMenu()` | Open the Omarchy menu, optionally at a submenu |
| `toggle(name)`, `toggleState(name)`, `TOGGLES` | `nightlight`, `idle`, `notification-silencing`, `animations`, `bar`, `screensaver`, `suspend` |
| `powerProfiles()`, `setPowerProfile(p)` | power-profiles-daemon |
| `launchApp(argv)`, `launchOrFocus(pattern, argv)` | Launch the way Omarchy does (uwsm scope), or focus the app if it's running |
| `terminal(cmd?)` | Omarchy's floating terminal |
| `screenshot()`, `screenrecord()`, `colorPick()` | Omarchy's capture tools; `colorPick` resolves to a hex color |
| `lock()`, `suspend()`, `openUrl(url)` | |
| `omarchyVersion()`, `updateAvailable()` | |
| `shellCall(target, method, ...args)` | Quickshell IPC through `omarchy-shell` |
| `omarchy(...words)` | Runs `omarchy-<words>` |

## `system`

Reads from `/proc` and `/sys` without starting processes: `cpu()`, `memory()`, `load()`, `uptime()`, `disk(mount)`, `battery()`, `hasBattery()`, `temperature()`, `network()`, `connections()`, `topProcesses(n)`, `info()`, `userUnitActive(unit)`, `formatBytes()`, `formatDuration()`.

## `native`

`run(argv, { input, cwd, env })` runs a subprocess asynchronously and resolves to `{ ok, status, stdout, stderr }`. The rest: `sh(script)`, `launch(argv)` (detached), `runSync(argv)`, `which`, `env`, `homeDir`, `expand`, `exists`, `isDir`, `readText`, `writeText`, `listDir`, `readLink`, `remove`, `watch(path, fn)`, `socketRequest(path, req)`, `socketLines(path, onLine)`, and `keepAlive()` for helpers without a window.

## React hooks: `@omanative/core/react`

| Hook | Updates when |
| --- | --- |
| `useOmarchyTheme()` | The theme changes |
| `useThemes()` | Returns `{ themes, refresh }` |
| `useHyprClients()`, `useHyprWorkspaces()`, `useHyprMonitors()`, `useActiveWindow()` | Hyprland reports a related event |
| `useHyprQuery(read, events)` | One of `events` happens |
| `useHyprEvent(name, handler)` | Subscribes only; doesn't re-render |
| `useSystemStats(ms, history)` | Every `ms`, with CPU and memory history |
| `useToggle(name)` | Returns `[on, flip, busy]` |
| `useShortcut('ctrl+k', fn)` | Registered while mounted |
| `useCommand()` | Returns `[exec, { running, result }]` |
| `useTick(ms)` | Every `ms` |

## Vite plugin: `@omanative/core/vite`

```ts
import { omanative } from '@omanative/core/vite';
export default defineConfig(({ mode }) => mergeConfig(reactConfig({ mode }), { plugins: [...omanative()] }));
```

The templates already include it. It dedupes `@nativescript/core` and React, so a linked `@omanative/core` shares the app's copies. It also patches older `@nativescript/core` Linux builds and leaves newer ones alone:
- `getAppConfig()` returned the ES module namespace of `~/package.json`, so the window class fell back to "GTK Application".
- The appearance can be set at runtime, and it uses `gtk-interface-color-scheme` where GTK has it instead of the deprecated `gtk-application-prefer-dark-theme`.

## `omanative.json`

Each project's desktop settings, used by `omanative dev` and `omanative install` and validated by [`omanative.schema.json`](omanative.schema.json):

```jsonc
{
  "name": "Disk Glance",
  "id": "dev.you.diskglance",           // also the Wayland app_id / Hyprland window class
  "kind": "utility",                     // app | utility | helper | game
  "glyph": "󰋊",                          // menu entry and app icon
  "iconColor": "#7aa2f7",                // optional; otherwise derived from the id
  "bind": "SUPER + ALT + D",
  "menu": true, "dock": false, "single": true,
  "window": { "float": true, "center": true, "size": [600, 460], "opacity": "0.97 0.92" }
}
```

## App icon

The icon is the project's `glyph` on a rounded tile, with a color derived from the app id. Its source is `icon.svg` in the project root:
- `omanative install` renders it to `App_Resources/Linux/icon.png` and refreshes the Omarchy shell.
- `omanative icon` regenerates it; use `--glyph` and `--color` to change it.

To use your own icon, put a PNG at `App_Resources/Linux/icon.png` and delete `icon.svg`, or edit `icon.svg` and remove its `omanative:generated` line. Omanative doesn't overwrite icons it didn't generate.

## What `omanative install` writes

- `~/.local/share/omanative/apps/<id>/`: the release build and a `launch` script
- `~/.local/share/applications/<id>.desktop` and the icon in `~/.local/share/icons`
- `~/.config/hypr/omanative.lua`: window rules and keybindings, loaded once from `hyprland.lua`
- A marked block in `~/.config/omarchy/extensions/omarchy-menu.jsonc`; your own entries aren't touched
- For helpers, `~/.config/systemd/user/omanative-<name>.service`

`omanative uninstall` removes all of it.

## CLI

```
omanative new [name] [--kind app|utility|helper|game] [--engine three|pixi] [--id dev.you.app] [--bind "SUPER + ALT + X"]
omanative dev | build [--debug]
omanative icon [--glyph X] [--color #hex] [--force]
omanative install [--bind ...] [--dock]   omanative uninstall [app]
omanative list | open <app> | logs <helper>
omanative theme [--json|--css] | doctor
```
