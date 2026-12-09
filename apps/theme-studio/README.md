# Theme Studio

An Omarchy theme editor, built with Omanative.

- Start from any installed theme. Your own themes are edited in place.
- Edit every `colors.toml` color with HSL sliders, a hex field, or Omarchy's color picker. Derive recomputes the background and text shades from three base colors.
- Build a palette from the current wallpaper (Ctrl+Shift+W).
- The preview shows a terminal, code, the bar and UI controls in the draft colors. A contrast report flags pairs that fail WCAG.
- Save (Ctrl+S) writes the theme to `~/.config/omarchy/themes`. Apply to desktop (Ctrl+Enter) also runs `omarchy-theme-set`.

## Run it

```bash
cd apps/theme-studio
npm install
omanative dev        # run from the checkout
omanative install    # add to the menu and dock, bound to SUPER + ALT + T
```
