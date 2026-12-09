import { contrast, contrastRating, readable, type Palette } from '@omanative/core';
import type { Draft } from './useDraft';

type Seg = [text: string, color: string];

/** One monospace cell at text-xs (12px × JetBrains Mono's 0.6em advance). */
const CELL = 7.2;

/**
 * One line of mixed colors, as segments (one text node per color). Text layout
 * trims spaces (non-breaking ones too) at the edges of a text node, so edge
 * spaces become margins of one monospace cell each.
 */
function Line({ segs, size = 'text-xs' }: { segs: Seg[]; size?: string }) {
  return (
    <div className="flex flex-row">
      {segs.map(([text, color], i) => {
        const body = text.trim();
        if (!body) return <div key={i} style={{ width: text.length * CELL }} />;
        const lead = text.length - text.trimStart().length;
        const trail = text.length - text.trimEnd().length;
        return (
          <span key={i} className={size} style={{ color, marginLeft: lead * CELL, marginRight: trail * CELL }}>
            {body}
          </span>
        );
      })}
    </div>
  );
}

function Terminal({ p }: { p: Palette }) {
  const prompt = (cmd: string): Seg[] => [
    ['~/omarchy', p.blue],
    [' ', p.foreground],
    ['main', p.magenta],
    [' ❯ ', p.green],
    [cmd, p.foreground],
  ];
  const ansi = [p.background, p.red, p.green, p.yellow, p.blue, p.magenta, p.cyan, p.foreground];
  const bright = [p.muted, p.bright_red, p.bright_green, p.bright_yellow, p.bright_blue, p.bright_magenta, p.bright_cyan, p.bright_foreground];
  return (
    <div className="flex flex-col overflow-hidden rounded-lg border-2" style={{ borderColor: p.accent, backgroundColor: p.background }}>
      <div className="flex flex-col gap-0.5 p-3">
        <Line segs={prompt('git status')} />
        <Line segs={[['On branch ', p.foreground], ['main', p.cyan]]} />
        <Line segs={[['  modified:  ', p.red], ['colors.toml', p.red]]} />
        <Line segs={[['  new file:  ', p.green], ['backgrounds/dusk.png', p.green]]} />
        <Line segs={prompt('ls')} />
        <Line segs={[['backgrounds/  ', p.blue], ['install.sh*  ', p.green], ['colors.toml  ', p.foreground], ['notes.md', p.dark_foreground]]} />
        <Line segs={[['warning: ', p.yellow], ['3 files changed, ', p.foreground], ['+42 ', p.green], ['-7', p.red]]} />
        <Line segs={[...prompt(''), ['█', p.bright_foreground]]} />
      </div>
      <div className="flex flex-row">
        {ansi.map((c, i) => (
          <div key={`n${i}`} className="h-4 flex-1" style={{ backgroundColor: c }} />
        ))}
      </div>
      <div className="flex flex-row">
        {bright.map((c, i) => (
          <div key={`b${i}`} className="h-4 flex-1" style={{ backgroundColor: c }} />
        ))}
      </div>
    </div>
  );
}

function Code({ p }: { p: Palette }) {
  const k = p.magenta;
  const f = p.blue;
  const t = p.yellow;
  const s = p.green;
  const n = p.orange;
  const c = p.dark_foreground;
  const fg = p.foreground;
  return (
    <div className="flex flex-col gap-0.5 rounded-lg p-3" style={{ backgroundColor: p.dark_background }}>
      <Line segs={[['// Paint a window in the theme', c]]} />
      <Line segs={[['export ', k], ['function ', k], ['paint', f], ['(win: ', fg], ['Window', t], [') {', fg]]} />
      <Line segs={[['  const ', k], ['accent ', fg], ['= ', p.cyan], [`"${p.accent}"`, s], [';', fg]]} />
      <Line segs={[['  if ', k], ['(win.', fg], ['focused', p.cyan], [') ', fg], ['return ', k], ['glow', f], ['(accent, ', fg], ['0.8', n], [');', fg]]} />
      <Line segs={[['  return ', k], ['null', n], [';', fg]]} />
      <Line segs={[['}', fg]]} />
    </div>
  );
}

function Bar({ p }: { p: Palette }) {
  return (
    <div className="flex flex-row items-center gap-3 rounded-lg px-3 py-1.5" style={{ backgroundColor: p.dark_background }}>
      {['1', '2', '3', '4'].map((ws, i) => (
        <span key={ws} className="text-xs" style={{ color: i === 1 ? p.accent : p.dark_foreground }}>
          {i === 1 ? '●' : ws}
        </span>
      ))}
      <span className="flex-1 text-center text-xs" style={{ color: p.foreground }}>
        Tuesday 18:42
      </span>
      <span className="text-xs" style={{ color: p.foreground }}>
        󰖩 󰕾 󰁹
      </span>
    </div>
  );
}

function Ui({ p }: { p: Palette }) {
  const onAccent = readable(p.accent, [p.background, p.darker_background, p.bright_foreground, '#ffffff', '#000000']);
  return (
    <div className="flex flex-col gap-2 rounded-lg border p-3" style={{ backgroundColor: p.lighter_background, borderColor: p.muted }}>
      <span className="text-sm font-semibold" style={{ color: p.bright_foreground }}>
        Night light
      </span>
      <span className="text-xs" style={{ color: p.foreground }}>
        Warm the display after sunset.
      </span>
      <span className="text-xs" style={{ color: p.dark_foreground }}>
        Uses hyprsunset
      </span>
      <div className="flex flex-row items-center gap-2 rounded-md px-2 py-1" style={{ backgroundColor: p.selection }}>
        <span className="flex-1 text-xs" style={{ color: p.foreground }}>
          Selected row
        </span>
        <span className="text-xs" style={{ color: p.light_foreground }}>
          ⏎
        </span>
      </div>
      <div className="flex flex-row gap-2">
        <div className="rounded-md px-3 py-1" style={{ backgroundColor: p.accent }}>
          <span className="text-xs font-medium" style={{ color: onAccent }}>
            Turn on
          </span>
        </div>
        <div className="rounded-md border px-3 py-1" style={{ borderColor: p.muted }}>
          <span className="text-xs" style={{ color: p.foreground }}>
            Later
          </span>
        </div>
        <span className="flex-1" />
        <div className="rounded-md px-3 py-1" style={{ backgroundColor: p.red }}>
          <span className="text-xs font-medium" style={{ color: readable(p.red, [p.background, '#ffffff', '#000000']) }}>
            Delete
          </span>
        </div>
      </div>
    </div>
  );
}

const CHECKS: Array<{ label: string; fg: keyof Palette & string; bg: keyof Palette & string; min: number }> = [
  { label: 'Text', fg: 'foreground', bg: 'background', min: 4.5 },
  { label: 'Secondary text', fg: 'dark_foreground', bg: 'background', min: 3 },
  { label: 'Text on cards', fg: 'foreground', bg: 'lighter_background', min: 4.5 },
  { label: 'Selected text', fg: 'foreground', bg: 'selection', min: 4.5 },
  { label: 'Accent', fg: 'accent', bg: 'background', min: 3 },
  { label: 'Red', fg: 'red', bg: 'background', min: 3 },
  { label: 'Green', fg: 'green', bg: 'background', min: 3 },
  { label: 'Yellow', fg: 'yellow', bg: 'background', min: 3 },
  { label: 'Blue', fg: 'blue', bg: 'background', min: 3 },
  { label: 'Magenta', fg: 'magenta', bg: 'background', min: 3 },
  { label: 'Cyan', fg: 'cyan', bg: 'background', min: 3 },
];

/** WCAG contrast for the pairs people actually read. */
function Contrast({ p }: { p: Palette }) {
  return (
    <div className="flex flex-col gap-1">
      {CHECKS.map(({ label, fg, bg, min }) => {
        const ratio = contrast(p[fg], p[bg]);
        const rating = contrastRating(ratio);
        const ok = ratio >= min;
        return (
          <div key={label} className="flex flex-row items-center gap-2">
            <div className="flex size-6 items-center justify-center rounded-sm" style={{ backgroundColor: p[bg] }}>
              <span className="text-xs font-semibold" style={{ color: p[fg] }}>
                Aa
              </span>
            </div>
            <span className="flex-1 text-xs text-foreground">{label}</span>
            <span className="text-xs text-muted-foreground">{`${ratio.toFixed(1)}:1`}</span>
            <span className={ok ? 'w-16 text-right text-xs text-foreground' : 'w-16 text-right text-xs text-destructive'}>{ok ? rating : `${rating} ✗`}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Preview({ draft }: { draft: Draft }) {
  const p = draft.palette;
  return (
    <div className="flex flex-col gap-3">
      <Bar p={p} />
      <Terminal p={p} />
      <Code p={p} />
      <Ui p={p} />
      <div className="flex flex-col gap-2 pt-1">
        <span className="text-sm font-semibold text-foreground">Contrast</span>
        <Contrast p={p} />
      </div>
    </div>
  );
}
