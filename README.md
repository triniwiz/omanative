# Omanative

Build NativeScript apps for [Omarchy](https://omarchy.org) with TypeScript, React and shadcn/ui. Apps are GTK 4 windows that use the active Omarchy theme, and `omanative install` adds them to the Omarchy menu, the launcher, a keybinding and the dock.

## Create an app

```bash
npx @omanative/core new my-app
cd my-app
npm run dev           # build and open the app; saving a file rebuilds it
npm run install-app   # menu entry, launcher, window rules, keybinding, dock
```

## Install the CLI

For `omanative` on your PATH and Omarchy menu → NativeScript → New app…:

```bash
curl -fsSL https://raw.githubusercontent.com/triniwiz/omanative/main/install.sh | bash
```

The installer puts the kit in `~/.local/share/omanative/kit` and `omanative` in `~/.local/bin`, and installs Node 24 with `mise` if Node is missing. From a checkout, run `./install.sh`. With it installed, `omanative new "Disk Glance" --kind utility --bind "SUPER + ALT + D"` works from anywhere, and `omanative dev` / `omanative install` replace the npm scripts.

There are four kinds of project:

| Kind | What it is | What `omanative install` sets up |
| --- | --- | --- |
| `app` | A tiled window with a sidebar layout | Launcher, menu entry, optional keybinding and dock pin |
| `utility` | A small floating window: centered, one instance, closes on Escape | The same, plus float, center and size window rules |
| `helper` | No window; reacts to Hyprland and Omarchy events | A systemd user service; follow its output with `omanative logs` |
| `game` | A game on a GPU canvas with a React HUD, keyboard and gamepad input. `--engine three` (3D) or `--engine pixi` (2D) | Like `utility`, in a 1280×720 window |

In a game, the game itself is `src/game/world.ts`: replace the sample (a Three.js runner or a PixiJS arena) with your own. Its colors follow the Omarchy theme.

`omanative uninstall` removes everything `install` added. Run `omanative help` to see every command.

<!-- TODO: omanative live -->

## In this repo

- [`packages/omanative`](packages/omanative): `@omanative/core`, which includes the library, React hooks, Vite plugin, templates and the `omanative` CLI. Its README documents the API.
- [`apps/hub`](apps/hub): Omarchy Hub, a control center for system stats, windows, themes and toggles.
- [`apps/theme-studio`](apps/theme-studio): Theme Studio, an app for making Omarchy themes.

## Requirements

- Omarchy 4.x. Other Linux desktops also work: apps follow the desktop's light/dark setting and accent color, and Hyprland queries return empty lists.
- Node.js
- The NativeScript CLI with the Linux runtime

`omanative doctor` checks all of these.
