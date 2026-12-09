import { useEffect, useMemo, useRef, useState } from 'react';
import { hypr, omarchy, type HyprClient } from '@omanative/core';
import { useHyprClients, useShortcut } from '@omanative/core/react';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { cn } from '@/lib/utils';

/** Subsequence match score: higher is better, -1 is no match. */
function score(query: string, text: string): number {
  if (!query) return 0;
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (t.includes(q)) return 100 - t.indexOf(q);
  let i = 0;
  for (const ch of t) if (ch === q[i]) i++;
  return i === q.length ? 10 : -1;
}

/**
 * __APP_NAME__: a fuzzy window switcher. Type to filter, ↑/↓ to move, Enter to
 * focus, Ctrl+Backspace closes the selected window. Live: Hyprland pushes
 * every window change, nothing polls.
 */
export function Switcher() {
  const clients = useHyprClients();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(0);
  const input = useRef<any>(null);
  const self = omarchy.native.pid();

  const matches = useMemo(
    () =>
      clients
        .filter((c) => c.pid !== self)
        .map((c) => ({ c, s: Math.max(score(query, c.title), score(query, c.class)) }))
        .filter((m) => m.s >= 0)
        .sort((a, b) => b.s - a.s || a.c.focusHistoryID - b.c.focusHistoryID)
        .map((m) => m.c),
    [clients, query, self],
  );

  useEffect(() => setSelected(0), [query]);
  useEffect(() => {
    // Type straight away.
    setTimeout(() => input.current?.focus?.(), 50);
  }, []);

  const pick = (client?: HyprClient) => {
    if (!client) return;
    hypr.focusWindow(client.address);
    omarchy.quit();
  };

  useShortcut('down', () => setSelected((i) => Math.min(i + 1, matches.length - 1)));
  useShortcut('up', () => setSelected((i) => Math.max(i - 1, 0)));
  useShortcut('return', () => pick(matches[selected]));
  useShortcut('ctrl+backspace', () => {
    const c = matches[selected];
    if (c) hypr.closeWindow(c.address);
  });

  return (
    <div className="flex h-full w-full flex-col gap-3 bg-background p-4">
      <Input ref={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a window…" className="h-11 text-lg" />
      <scroll className="min-h-0 flex-1">
        <div className="flex flex-col gap-1">
          {matches.map((c, i) => (
            <div
              key={c.address}
              onClick={() => pick(c)}
              className={cn('flex flex-row items-center gap-3 rounded-lg px-3 py-2', i === selected ? 'bg-primary' : 'hover:bg-accent')}
            >
              <span className={cn('w-6 text-center text-sm', i === selected ? 'text-primary-foreground' : 'text-om-accent')}>{c.workspace.name}</span>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className={cn('text-sm font-medium', i === selected ? 'text-primary-foreground' : 'text-foreground')}>{c.title || c.class}</span>
                <span className={cn('text-xs', i === selected ? 'text-primary-foreground' : 'text-muted-foreground')}>{c.class}</span>
              </div>
              {c.floating && <span className={cn('text-xs', i === selected ? 'text-primary-foreground' : 'text-muted-foreground')}>floating</span>}
            </div>
          ))}
          {matches.length === 0 && <span className="px-3 py-6 text-center text-sm text-muted-foreground">No windows match</span>}
        </div>
      </scroll>
      <div className="flex flex-row items-center gap-2">
        <Kbd>↵</Kbd>
        <span className="text-xs text-muted-foreground">focus</span>
        <Kbd>Ctrl ⌫</Kbd>
        <span className="text-xs text-muted-foreground">close window</span>
        <span className="flex-1" />
        <Kbd>Esc</Kbd>
        <span className="text-xs text-muted-foreground">dismiss</span>
      </div>
    </div>
  );
}
