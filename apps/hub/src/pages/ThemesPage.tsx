import { useState } from 'react';
import { theme as omarchyTheme, type OmarchyTheme } from '@omanative/core';
import { useOmarchyTheme, useThemes } from '@omanative/core/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/sonner';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const SWATCHES = ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'] as const;

/** A theme drawn in its own colors, whatever the app's current theme is. */
function ThemeCard({ theme, active, onPick }: { theme: OmarchyTheme; active: boolean; onPick: () => void }) {
  const p = theme.palette;
  return (
    <div
      onClick={onPick}
      className="flex flex-col gap-3 rounded-xl border-2 p-4"
      style={{ backgroundColor: p.background, borderColor: active ? p.accent : p.selection }}
    >
      <div className="flex flex-row items-center gap-2">
        <span className="flex-1 text-base font-semibold" style={{ color: p.foreground }}>
          {theme.name}
        </span>
        {active && (
          <span className="rounded-md px-2 py-0.5 text-xs" style={{ backgroundColor: p.accent, color: p.background }}>
            active
          </span>
        )}
      </div>
      <div className="flex flex-row gap-1">
        {SWATCHES.map((key) => (
          <div key={key} className="h-6 flex-1 rounded-sm" style={{ backgroundColor: p[key] }} />
        ))}
      </div>
      <div className="flex flex-row items-center gap-2">
        <div className="h-2 flex-1 rounded-full" style={{ backgroundColor: p.accent }} />
        <span className="text-xs" style={{ color: p.dark_foreground }}>
          {`${theme.mode}${theme.user ? ' · yours' : ''}`}
        </span>
      </div>
    </div>
  );
}

/** Every installed Omarchy theme; picking one re-skins the whole desktop, this app included. */
export function ThemesPage() {
  const current = useOmarchyTheme();
  const { themes } = useThemes();
  const [filter, setFilter] = useState('all');
  const [pending, setPending] = useState<string | null>(null);
  const shown = themes.filter((t) => filter === 'all' || t.mode === filter);

  const pick = async (t: OmarchyTheme) => {
    if (t.slug === current?.slug || pending) return;
    setPending(t.slug);
    toast(`Switching to ${t.name}…`);
    await omarchyTheme.set(t.slug);
    setPending(null);
  };

  return (
    <>
      <div className="flex flex-row flex-wrap items-center gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <span className="text-xl font-bold text-foreground">{current?.name ?? 'Themes'}</span>
          <span className="text-sm text-muted-foreground">{`${themes.length} installed · switching runs omarchy-theme-set, so everything follows`}</span>
        </div>
        {pending && <Badge variant="secondary">{`applying ${pending}`}</Badge>}
        <ToggleGroup type="single" value={filter} onValueChange={(v: string) => setFilter(v || 'all')}>
          <ToggleGroupItem value="all">All</ToggleGroupItem>
          <ToggleGroupItem value="dark">Dark</ToggleGroupItem>
          <ToggleGroupItem value="light">Light</ToggleGroupItem>
        </ToggleGroup>
        <Button variant="outline" size="sm" onClick={() => omarchyTheme.nextBackground()}>
          Next background
        </Button>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(230,1fr))] gap-4">
        {shown.map((t) => (
          <ThemeCard key={t.slug} theme={t} active={t.slug === current?.slug} onPick={() => pick(t)} />
        ))}
      </div>
    </>
  );
}
