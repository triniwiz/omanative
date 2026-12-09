# Omarchy Hub

A control center for Omarchy, built with Omanative. It is also the reference app for the library.

- Overview: CPU and memory charts, per-core usage, disk, battery, network and top processes
- Windows: every workspace and window, updated live from Hyprland. You can focus, float or tile, move and close windows.
- Themes: installed Omarchy themes, each shown in its own colors. Selecting one applies it to the desktop.
- Controls: Omarchy's toggles, power profiles, screenshot, color picker, notifications and the on-screen display
- Keybindings: every Hyprland bind that has a description, searchable
- Omanative apps: apps installed with `omanative install`, with service status and logs for helpers

## Run it

```bash
cd apps/hub
npm install
omanative dev        # run from the checkout
omanative install    # add to the menu and dock, bound to SUPER + ALT + H
```
