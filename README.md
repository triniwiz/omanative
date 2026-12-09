# Omanative

**NativeScript apps, utilities and system helpers for [Omarchy](https://omarchy.org).**
Write TypeScript + React + shadcn/ui, get a native GTK4 app that *belongs* on your
Omarchy desktop: it wears the active theme (and follows `omarchy-theme-set` live),
knows Hyprland, shows up in the Omarchy menu, launches from a keybinding, pins to
the dock, and talks to Omarchy's notifications, OSD, toggles and menus with one-line
calls.

```bash
curl -fsSL https://raw.githubusercontent.com/triniwiz/omanative/main/install.sh | bash   # or ./install.sh from a checkout
```

Then press **Super + Space → NativeScript → New app…**, or:

```bash
omanative new "Disk Glance" --kind utility --bind "SUPER + ALT + D"
cd disk-glance
omanative dev        # live window, rebuilds on save
omanative install    # menu row, launcher, window rules, keybinding, dock
```

That's the whole loop. No `.desktop` files, Hyprland rules, menu JSON or systemd
units to write by hand.

---

## What's in here

| Path | What it is |
| --- | --- |
| [`packages/omanative`](packages/omanative) | `@omanative/core`: the library, its React hooks, Vite plugin, project templates and the `omanative` CLI. See its [README](packages/omanative/README.md) for the API. |
| [`apps/hub`](apps/hub) | **Omarchy Hub**: a full control center built with Omanative, and the reference app. |
| [`apps/theme-studio`](apps/theme-studio) | **Theme Studio**: design an Omarchy theme against a live preview and apply it to the whole desktop. |
| [`install.sh`](install.sh) | One-shot installer: kit to `~/.local/share/omanative/kit`, `omanative` on `PATH`, the Omarchy menu entry. |

### Three kinds of thing you can build

| Kind | Feels like | `omanative install` gives you |
| --- | --- | --- |
| **app** | A regular tiled desktop app (sidebar shell, shadcn/ui) | Launcher entry, menu row, optional keybinding and dock pin |
| **utility** | Omarchy's own popups: floats centered, Escape or clicking away closes it, one instance | All of the above plus float/center/size window rules; perfect on a keybinding |
| **helper** | Nothing visible: a headless process reacting to the desktop | A systemd user service started with your session, logs via `omanative logs` |

### Omarchy Hub

`apps/hub` is a real app on all of this (`SUPER + ALT + H` once installed):

- **Overview**: live CPU/memory charts, per-core bars, disk, battery, network, top processes
- **Windows**: every workspace and window, live from Hyprland's event socket; focus, float/tile, move, close
- **Themes**: all installed Omarchy themes, each drawn in its own palette; click one and the whole desktop (Hub included) re-skins
- **Controls**: Omarchy's toggles (nightlight, stay awake, DnD, animations, screensaver), power profiles, screenshot, color picker, notifications with action buttons, OSD
- **Keybindings**: every described Hyprland bind, searchable, updated when the config reloads
- **Omanative apps**: everything installed with `omanative install`, with service status and logs

### Theme Studio

`apps/theme-studio` (`SUPER + ALT + T`) makes Omarchy themes:

- **Start from any installed theme.** Each one is shown in its own colors; your own themes are edited in place.
- **Edit every `colors.toml` color.** Use hue/saturation/lightness sliders, a hex field, or **Pick from screen** with Omarchy's color picker. **Derive** recomputes the background and text shades from three base colors.
- **From wallpaper** (Ctrl+Shift+W) builds a palette from your current desktop background.
- **Live preview.** A terminal, code, the bar and UI are all drawn in the draft. The studio itself repaints as you edit, and a WCAG contrast report flags unreadable pairs.
- **Save** (Ctrl+S) writes a real Omarchy theme to `~/.config/omarchy/themes`. **Apply to desktop** (Ctrl+Enter) also runs `omarchy-theme-set`, so the terminal, bar, borders, browser and every Omanative app follow.

## How it works

```
 your app (React + shadcn/ui, TypeScript)
        │  @omanative/core: theme · hypr · shell · system · native
        ▼
 NativeScript Linux runtime (V8 + GTK4; every GLib/GIO/GTK function is a JS global)
        │
        ├── GIO subprocess ──► omarchy-* commands (theme-set, notification-send, osd, menu, toggles…)
        ├── GIO sockets ─────► Hyprland .socket.sock (queries, Lua dispatch) and .socket2.sock (events)
        ├── GFileMonitor ────► ~/.local/state/omarchy/current (theme changes)
        └── /proc, /sys ─────► system stats
```

- **No shelling out for hot paths.** Hyprland queries go straight over its Unix
  socket; its event stream is one shared async connection, so `useHyprClients()`
  re-renders exactly when a window opens, moves or closes. Theme changes come from
  a file monitor, not polling. Helpers idle at zero CPU between events.
- **Theme bridge.** The active theme's `colors.toml` is mapped to shadcn's tokens
  (`--primary` = accent, `--card` = lighter background, `--chart-1..5` = the ANSI
  colors, contrast-checked foregrounds) plus raw `--om-*` palette variables
  (`text-om-accent`, `bg-om-red`, …). GTK's own light/dark follows too, so native
  widgets match. The Omarchy font (`omarchy-font-current`) is applied app-wide.
- **Identity.** The window's Wayland `app_id` is your app id, so the Hyprland rules,
  `omarchy-launch-or-focus` and the dock all find it.
- **Desktop integration is generated, and owned.** `omanative install` writes:
  - `~/.local/share/omanative/apps/<id>/`: the release build and a `launch` script (uwsm scope, launch-or-focus)
  - `~/.local/share/applications/<id>.desktop`, plus the app's icon in `~/.local/share/icons`
    (generated per app from its glyph, see [App icon](packages/omanative/README.md#app-icon))
  - `~/.config/hypr/omanative.lua`: window rules and binds in Omarchy's Lua helpers, loaded from `hyprland.lua` once
  - a fenced block in `~/.config/omarchy/extensions/omarchy-menu.jsonc` (your own entries are left alone)
  - for helpers, `~/.config/systemd/user/omanative-<name>.service`

  `omanative uninstall` removes every piece again.

## The runtime fix that came with this

Omanative runs on the NativeScript Linux runtime. Building it turned up one runtime
bug, fixed on the `fix/icu-data` branch of `linux-runtime`: V8 was started without
ICU data, so **every `Intl` call and `String.prototype.localeCompare` threw
"Internal error. Icu error"**. That breaks sorting, date and number formatting,
and plenty of npm packages. The fix bundles ICU 77 data (`icudtl` crate, behind a
default `icu` feature), loads it before V8 starts, and sets the default locale
from `LC_ALL`/`LC_MESSAGES`/`LANG`. A new `tests/conformance/web-intl.js` covers
it.

Two `@nativescript/core` Linux issues are patched at build time by the Omanative Vite
plugin until they're fixed upstream:

1. `getAppConfig()` returns the ES-module namespace for `~/package.json`, so the
   window class fell back to "GTK Application".
2. Appearance uses the deprecated `gtk-application-prefer-dark-theme` and can't be
   driven at runtime; it now uses `gtk-interface-color-scheme` when GTK has it.

## Requirements

- Omarchy (developed against 4.x with the Lua Hyprland config and Quickshell)
- Node.js (the installer installs it with `mise` if it's missing)
- The NativeScript CLI with the Linux runtime (`omanative doctor` checks everything)
