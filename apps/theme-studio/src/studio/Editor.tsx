import { useEffect, useState } from 'react';
import { fromHsl, shell, theme as om, toHsl, type ColorGroup, type HSL, type Palette } from '@omanative/core';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { toast } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';
import type { Draft } from './useDraft';

const GROUPS: Array<{ group: ColorGroup; title: string; description: string }> = [
  { group: 'core', title: 'Core', description: 'What makes the theme recognizable' },
  { group: 'surfaces', title: 'Surfaces', description: 'Backgrounds, from deepest to raised' },
  { group: 'text', title: 'Text', description: 'Foregrounds, from quiet to loud' },
  { group: 'colors', title: 'Colors', description: 'The terminal palette and syntax highlighting' },
  { group: 'bright', title: 'Bright colors', description: 'Bold and highlighted terminal text' },
  { group: 'splash', title: 'Boot splash', description: 'The logo and text while Omarchy starts' },
];

const HEX = /^#?([0-9a-f]{6})$/i;

/** Hue, saturation and lightness sliders, a hex field and Omarchy's color picker. */
function ColorControls({ value, original, onChange }: { value: string; original?: string; onChange: (hex: string) => void }) {
  const [hsl, setHsl] = useState<HSL>(() => toHsl(value));
  const [text, setText] = useState(value);
  // Follow outside changes (pick, revert, wallpaper) without fighting the sliders:
  // gray has no hue, so a round trip through hex would snap the hue slider to 0.
  useEffect(() => {
    if (fromHsl(hsl) !== value) setHsl(toHsl(value));
    setText(value);
  }, [value]);

  const set = (index: 0 | 1 | 2, v: number) => {
    const next = [...hsl] as HSL;
    next[index] = v;
    setHsl(next);
    onChange(fromHsl(next));
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
      {(
        [
          ['Hue', 0, 360],
          ['Saturation', 1, 100],
          ['Lightness', 2, 100],
        ] as const
      ).map(([label, index, max]) => (
        <div key={label} className="flex flex-row items-center gap-3">
          <span className="w-20 text-xs text-muted-foreground">{label}</span>
          <Slider className="flex-1" min={0} max={max} step={1} value={[Math.round(hsl[index])]} onValueChange={([v]) => set(index, v)} />
          <span className="w-9 text-right text-xs text-muted-foreground">{String(Math.round(hsl[index]))}</span>
        </div>
      ))}
      <div className="flex flex-row items-center gap-2">
        <Input
          className="w-28"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const m = HEX.exec(e.target.value.trim());
            if (m) onChange(`#${m[1].toLowerCase()}`);
          }}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={async () => {
            const picked = await shell.colorPick();
            if (HEX.test(picked)) onChange(picked.toLowerCase().startsWith('#') ? picked.toLowerCase() : `#${picked.toLowerCase()}`);
            else toast('No color picked');
          }}
        >
          󰈊  Pick from screen
        </Button>
        <span className="flex-1" />
        {original && original !== value && (
          <Button size="sm" variant="ghost" onClick={() => onChange(original)}>
            Revert
          </Button>
        )}
      </div>
    </div>
  );
}

function ColorRow({
  label,
  hint,
  value,
  selected,
  onSelect,
}: {
  label: string;
  hint: string;
  value: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <div onClick={onSelect} className={cn('flex flex-row items-center gap-3 rounded-md px-2 py-1.5', selected ? 'bg-accent' : 'hover:bg-accent/50')}>
      <div className="size-7 rounded-md border border-border" style={{ backgroundColor: value }} />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      <span className="text-xs text-muted-foreground">{value}</span>
    </div>
  );
}

export function Editor({
  draft,
  setColor,
  setPalette,
}: {
  draft: Draft;
  setColor: (key: string, value: string) => void;
  setPalette: (palette: Palette) => void;
}) {
  const [selected, setSelected] = useState<string>('accent');
  const p = draft.palette;

  return (
    <div className="flex flex-col gap-5">
      {GROUPS.map(({ group, title, description }) => (
        <div key={group} className="flex flex-col gap-1">
          <div className="flex flex-row items-end gap-2 px-2 pb-1">
            <div className="flex flex-1 flex-col">
              <span className="text-sm font-semibold text-foreground">{title}</span>
              <span className="text-xs text-muted-foreground">{description}</span>
            </div>
            {(group === 'surfaces' || group === 'text') && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setPalette(om.deriveShades(p, draft.mode));
                  toast('Shades derived from background, foreground and accent');
                }}
              >
                Derive
              </Button>
            )}
          </div>
          {om.COLOR_KEYS.filter((c) => c.group === group).map((c) => (
            <div key={c.key} className="flex flex-col gap-2">
              <ColorRow label={c.label} hint={c.hint} value={p[c.key] ?? '#000000'} selected={selected === c.key} onSelect={() => setSelected(c.key)} />
              {selected === c.key && (
                <ColorControls value={p[c.key] ?? '#000000'} original={draft.base?.palette[c.key]} onChange={(hex) => setColor(c.key, hex)} />
              )}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
