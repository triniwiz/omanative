# @omanative/core

The library behind Omanative: NativeScript on Omarchy. Everything is plain
TypeScript over the NativeScript Linux runtime's GLib/GIO bindings. On a
non-Omarchy Linux desktop it degrades gracefully: no theme means shadcn defaults,
and no Hyprland means empty lists.

```ts
import { omarchy } from '@omanative/core';

omarchy.init();                                   // theme, font, identity, chrome, shortcuts
omarchy.notify('Backup done', '42 GB in 3m', { glyph: '󰁯' });
omarchy.hypr.on('openwindow', (e) => console.log(e.data));
await omarchy.theme.set('catppuccin-latte');      // the whole desktop follows
```

Every namespace is also a named export: `theme`, `hypr`, `shell`, `system`, `native`.

## `init(options?)`

Call once in `app.ts(x)`, before `startReactApp`/`Application.run`.

| Option | Default | |
| --- | --- | --- |
| `theme` | `true` | shadcn tokens from the active Omarchy theme, re-applied live on change (light/dark included, GTK widgets too) |
| `font` | `'omarchy'` | `'omarchy'` (from `omarchy-font-current`), `'system'`, or a family name |
| `chrome` | `'none'` | `'none'` hides GTK's titlebar (Hyprland draws borders); `'native'` keeps it |
| `window` | | `{ width, height, minWidth, minHeight, title }` |
| `closeOnEscape` | `false` | utilities |
| `closeOnBlur` | `false` | popups: close when focus leaves |
| `tokens` | | `(theme) => ({ '--sidebar': theme.palette.darker_background })`: extra variables, recomputed per theme |

Built-in shortcuts: **Ctrl+Q** quits, **Ctrl+W** closes the window. Add your own
with `shortcut('ctrl+k', fn)` (returns a disposable; return `false` from the
handler to let the key through). `quit()` and `closeWindow()` are exported too.

`previewTheme(theme | null)` paints just this app with another palette, for
example while editing one, and `null` returns to the desktop theme. Calls are
coalesced, so it's fine to call on every slider move. The stylesheet is
replaced in place rather than appended, so long sessions don't pile up CSS.

### Styling with the theme

The usual shadcn classes (`bg-primary`, `text-muted-foreground`, `border-border`,
`bg-chart-3`, …) follow the Omarchy theme. The raw palette is available as
`--om-*` variables and Tailwind colors: `text-om-accent`, `bg-om-red`,
`border-om-selection`, `bg-om-bright_blue`, and so on.

## `theme`

| | |
| --- | --- |
| `current(): OmarchyTheme \| null` | `{ slug, name, mode: 'dark' \| 'light', palette, dir, preview, user }` |
| `list(): OmarchyTheme[]` | Packaged and user themes, each with its full palette |
| `set(slugOrTheme)` | Runs `omarchy-theme-set` |
| `nextBackground()` | `omarchy-theme-bg-next` |
| `onChange(fn): Disposable` | Fires once per real theme change (file monitor, debounced) |
| `tokens(theme)`, `stylesheet(theme)`, `paletteVariables(theme)` | The token mapping `init` uses, for custom setups |
| `font()` | The current Omarchy font family |

`palette` has Omarchy 4's `colors.toml` keys: `accent`, `selection`, `muted`;
`background` with `dark_`, `darker_` and `lighter_background`; `foreground` with
`dark_`, `light_` and `bright_foreground`; `red`, `orange`, `yellow`, `green`,
`cyan`, `blue`, `magenta`, `brown` and their `bright_*` variants (no bright
orange or brown); and `splash_accent`/`splash_foreground`. Missing keys are
filled in the way Omarchy's own resolver does.

### Making themes

The authoring API behind Theme Studio. Themes are written where Omarchy looks for
them (`~/.config/omarchy/themes/<slug>/`), so they show up in Omarchy's own
theme menu.

| | |
| --- | --- |
| `COLOR_KEYS` | Every `colors.toml` color in file order, with a label, group and where Omarchy uses it |
| `deriveShades(palette, mode)` | Recomputes the derived backgrounds, foregrounds, selection and muted from background, foreground and accent |
| `toColorsToml(palette, mode)` | A `colors.toml` in Omarchy's layout |
| `save(name, palette, mode, { backgroundsFrom })` | Writes the theme (colors, `keyboard.rgb`, backgrounds copied from another theme or Omarchy's generated one); resolves its folder |
| `remove(slug)` | `omarchy-theme-remove`, user themes only |
| `paletteFromImage(path, mode, base)` | A palette from an image via ImageMagick: background and foreground from its darkest/lightest tones, accent from its most vivid color, ANSI hues matched and kept readable |
| `currentBackground()`, `slugify(name)`, `userThemesDir()` | |

Color helpers are also exported: `mix`, `alpha`, `contrast`, `contrastRating`
(WCAG AAA / AA / AA large), `readable`, `luminance`, `toHsl`, `fromHsl`,
`parseHex`, `toHex`.

## `hypr`: Hyprland

Queries go straight to Hyprland's socket (synchronous, about 1 ms):
`clients()`, `workspaces()`, `monitors()`, `binds()`, `activeWindow()`,
`activeWorkspace()`, `version()`, `selfWindow()` (this process's window),
`available()`, plus `json(cmd)` and `request(cmd)` for anything else.

**Events**: `on(name | names[] | '*', (e) => …)` returns a disposable. `e` is
`{ name, data, args }`, from the event socket (`openwindow`, `closewindow`,
`activewindowv2`, `workspacev2`, `urgent`, `configreloaded`, …). One shared
connection serves the whole app and reconnects on its own.

**Actions** (Lua dispatchers, Hyprland ≥ 0.50 Lua config):

```ts
hypr.focusWorkspace(3);
hypr.focusWindow(addr);           hypr.closeWindow(addr);
hypr.moveWindowToWorkspace(addr, 2, /* follow */ false);
hypr.setFloating(addr, 'toggle'); hypr.centerWindow(addr);
hypr.pinWindow(addr);             hypr.resizeWindow(addr, 800, 500);
hypr.fullscreenWindow(addr, 'maximized');
hypr.toggleSpecial('scratchpad');
hypr.dispatch('window.float', { action: 'on' });          // any hl.dsp.* dispatcher
hypr.dispatch('hl.dsp.exec_cmd("foot")');                 // or a raw expression
```

`formatBind(bind)` renders a bind as `SUPER + SHIFT + T`.

## `shell`: Omarchy itself

| | |
| --- | --- |
| `notify(title, body?, opts?)` | Omarchy notification: `glyph`, `urgency`, `icon`, `timeout`, `sticky`, `transient`, `replaces`, `actions: [{ label, run: argv }]`, `onClick: argv` |
| `osd({ icon, message, progress, duration })` | The volume/brightness-style pill |
| `openMenu(id?)`, `refreshMenu()` | `omarchy-menu summon <id>`: `'root'`, `'appearance'`, `'omanative'`… |
| `toggle(name)`, `toggleState(name)` | `nightlight`, `idle` (stay awake), `notification-silencing`, `animations`, `bar`, `screensaver`, `suspend`. State is read without side effects |
| `TOGGLES` | Labels, glyphs and descriptions for building toggle UIs |
| `powerProfiles()`, `setPowerProfile(p)` | power-profiles-daemon |
| `launchApp(argv)`, `launchOrFocus(pattern, argv)` | Omarchy-style launching (uwsm scope, focus if running) |
| `terminal(cmd?)` | Omarchy's floating "presentation" terminal |
| `screenshot()`, `screenrecord()`, `colorPick()` | Omarchy's capture tools; `colorPick` resolves to the hex |
| `lock()`, `suspend()`, `openUrl(url)` | |
| `shellCall(target, method, ...args)` | Raw Quickshell IPC (`omarchy-shell`) |
| `omarchy(...words)` | Run any `omarchy-<words>` command |

## `system`

Read straight from `/proc` and `/sys`, with no subprocesses: `cpu()` (overall
and per-core, delta-based), `memory()`, `load()`, `uptime()`, `disk(mount)`,
`battery()`, `temperature()`, `network()` (rates), `topProcesses(n)`, `info()`,
`hasBattery()`, `userUnitActive(unit)`, `formatBytes()`, `formatDuration()`.

## `native`: the GIO layer

`run(argv, { input, cwd, env })` resolves to `{ ok, status, stdout, stderr }`
(async GSubprocess). Also `sh(script)`, `launch(argv)` (detached),
`runSync(argv)`, `which`, `env`, `homeDir`, `expand('~/…')`, `exists`,
`readText`, `writeText`, `listDir`, `remove`, `watch(path, fn)` (GFileMonitor),
`socketRequest(path, req)`, `socketLines(path, onLine)`, and `keepAlive()` for
windowless helpers.

## React: `@omanative/core/react`

| Hook | Re-renders when |
| --- | --- |
| `useOmarchyTheme()` | The theme changes and has been applied |
| `useThemes()` | → `{ themes, refresh }` |
| `useHyprClients()`, `useHyprWorkspaces()`, `useHyprMonitors()`, `useActiveWindow()` | Hyprland reports a relevant event (coalesced per frame) |
| `useHyprQuery(read, events)` | Your own query, on your chosen events |
| `useHyprEvent(name, handler)` | (Subscription only) |
| `useSystemStats(ms, history)` | Every `ms`, with CPU/memory history for charts |
| `useToggle(name)` | → `[on, flip, busy]` |
| `useShortcut('ctrl+k', fn)` | (Registered while mounted) |
| `useCommand()` | → `[exec, { running, result }]` |
| `useTick(ms)` | Every `ms` (clocks) |

## Vite: `@omanative/core/vite`

```ts
import { omanative } from '@omanative/core/vite';
export default defineConfig(({ mode }) => mergeConfig(reactConfig({ mode }), { plugins: [...omanative()] }));
```

It dedupes `@nativescript/core`/React when the kit is linked, and patches two
`@nativescript/core` Linux bugs at build time (app-id lookup, runtime
appearance). Templates include it already.

## `omanative.json`

Each project's desktop identity, read by `omanative dev`/`install` and validated
by [`omanative.schema.json`](omanative.schema.json):

```jsonc
{
  "name": "Disk Glance",
  "id": "dev.you.diskglance",           // also the Hyprland window class
  "kind": "utility",                     // app | utility | helper
  "glyph": "󰋊",                          // Omarchy menu row and app icon
  "iconColor": "#7aa2f7",                // optional; otherwise picked from the id
  "bind": "SUPER + ALT + D",
  "menu": true, "dock": false, "single": true,
  "window": { "float": true, "center": true, "size": [600, 460], "opacity": "0.97 0.92" }
}
```

## App icon

Every project gets its own icon: its `glyph` on a rounded gradient tile, in a color
picked from the app id, so no two apps look alike in the dock. The source is
`icon.svg` in the project root. `omanative install` renders it to
`App_Resources/Linux/icon.png` (what the build ships) and tells the Omarchy shell to
redraw, so the dock, app launcher and window titlebars all update. `omanative icon`
regenerates it: `--glyph` and `--color` change it, and an installed app updates in
place.

To use your own artwork, put a PNG at `App_Resources/Linux/icon.png` and delete
`icon.svg`, or edit `icon.svg` and remove its `omanative:generated` line. Omanative never
overwrites an icon it didn't generate.

## CLI

```
omanative new [name] [--kind app|utility|helper] [--id dev.you.app] [--bind "SUPER + ALT + X"]
omanative dev | build [--debug]
omanative icon [--glyph X] [--color #hex] [--force]
omanative install [--bind ...] [--dock]   omanative uninstall [app]
omanative list | open <app> | logs <helper>
omanative theme [--json|--css] | doctor
```
