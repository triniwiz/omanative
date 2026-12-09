import { useState } from 'react';
import { shell, theme as om, type OmarchyTheme } from '@omanative/core';
import { useOmarchyTheme, useShortcut, useThemes } from '@omanative/core/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Editor } from './Editor';
import { Preview } from './Preview';
import { ThemeList } from './ThemeList';
import { useDraft } from './useDraft';

export function Studio() {
  const { draft, dirty, setDirty, setColor, update, load, previewApp, setPreviewApp } = useDraft();
  const { themes, refresh } = useThemes();
  const desktop = useOmarchyTheme();
  const [busy, setBusy] = useState<string | null>(null);
  const slug = om.slugify(draft.name);
  const desktopSlug = om.current()?.slug ?? null;
  const editingOwn = !!draft.base?.user && draft.base.slug === slug;

  const save = async () => {
    setBusy('Saving');
    const dir = await om.save(draft.name, draft.palette, draft.mode, { backgroundsFrom: draft.base });
    refresh();
    setDirty(false);
    setBusy(null);
    return dir;
  };

  const apply = async () => {
    await save();
    setBusy('Applying');
    const ok = await om.set(slug);
    setBusy(null);
    toast(ok ? `${draft.name} is now your theme` : 'omarchy-theme-set failed');
  };

  const fromWallpaper = async () => {
    const image = om.currentBackground();
    if (!image) return toast('No desktop background to read');
    setBusy('Reading wallpaper');
    const palette = await om.paletteFromImage(image, draft.mode, draft.palette);
    setBusy(null);
    if (!palette) return toast('Could not read the wallpaper (is ImageMagick installed?)');
    update({ palette });
    toast(`Palette from ${image.substring(image.lastIndexOf('/') + 1)}`);
  };

  const remove = async () => {
    if (!draft.base) return;
    const ok = await om.remove(draft.base.slug);
    refresh();
    toast(ok ? `Removed ${draft.base.name}` : `Could not remove ${draft.base.name}`);
    const fallback = om.current();
    if (ok && fallback) load(fallback);
  };

  useShortcut('ctrl+s', () => {
    save().then((dir) => toast(`Saved to ${dir.replace(/^\/home\/[^/]+/, '~')}`));
  });
  useShortcut('ctrl+return', () => {
    apply();
  });
  useShortcut('ctrl+shift+w', () => {
    fromWallpaper();
  });

  const pick = (t: OmarchyTheme) => {
    load(t);
    toast(t.user ? `Editing ${t.name}` : `Starting from ${t.name}`);
  };

  return (
    <div className="flex h-full w-full flex-col bg-background">
      <header className="flex flex-row flex-wrap items-center gap-3 border-b border-border px-4 py-2.5">
        <span className="text-lg text-primary">󰏘</span>
        <Input className="w-56" value={draft.name} onChange={(e) => update({ name: e.target.value })} />
        <ToggleGroup type="single" value={draft.mode} onValueChange={(v: string) => v && update({ mode: v as 'dark' | 'light' })}>
          <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
          <ToggleGroupItem value="light">Light</ToggleGroupItem>
        </ToggleGroup>
        <div className="flex flex-row items-center gap-2">
          <Switch checked={previewApp} onCheckedChange={setPreviewApp} />
          <span className="text-xs text-muted-foreground">Preview here</span>
        </div>
        <span className="flex-1" />
        {busy ? <Badge variant="secondary">{`${busy}…`}</Badge> : dirty ? <Badge variant="outline">unsaved</Badge> : null}
        <Button variant="outline" size="sm" onClick={fromWallpaper}>
          󰸉  From wallpaper
        </Button>
        {editingOwn && (
          <Button variant="ghost" size="sm" className="text-destructive" onClick={remove}>
            Delete
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={() => save().then((dir) => toast(`Saved to ${dir.replace(/^\/home\/[^/]+/, '~')}`))}>
          Save
        </Button>
        <Button size="sm" onClick={apply}>
          Apply to desktop
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-row">
        <scroll className="w-52 border-r border-border">
          <div className="flex flex-col gap-2 p-3">
            <span className="text-xs text-muted-foreground">{`Start from · ${themes.length} themes`}</span>
            <ThemeList themes={themes} desktopSlug={desktopSlug ?? desktop?.slug ?? null} editingSlug={draft.base?.slug ?? null} onPick={pick} />
          </div>
        </scroll>
        <scroll className="min-w-0 flex-1">
          <div className="p-3">
            <Editor draft={draft} setColor={setColor} setPalette={(palette) => update({ palette })} />
          </div>
        </scroll>
        <scroll className="w-96 border-l border-border">
          <div className="p-3">
            <Preview draft={draft} />
          </div>
        </scroll>
      </div>

      <footer className="flex flex-row items-center gap-3 border-t border-border px-4 py-1.5">
        <span className="flex-1 text-xs text-muted-foreground">{`~/.config/omarchy/themes/${slug}`}</span>
        <span className="text-xs text-muted-foreground">Ctrl+S save · Ctrl+Enter apply · Ctrl+Shift+W from wallpaper</span>
        {draft.base && (
          <Button size="sm" variant="ghost" onClick={() => shell.openUrl(om.userThemesDir())}>
            Open themes folder
          </Button>
        )}
      </footer>
    </div>
  );
}
