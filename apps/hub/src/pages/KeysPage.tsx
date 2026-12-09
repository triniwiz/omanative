import { useMemo, useState } from 'react';
import { hypr } from '@omanative/core';
import { useHyprQuery } from '@omanative/core/react';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';

/** Every described Hyprland binding, searchable. Re-read when the config reloads. */
export function KeysPage() {
  const binds = useHyprQuery(hypr.binds, ['configreloaded']);
  const [query, setQuery] = useState('');
  const rows = useMemo(() => {
    const q = query.toLowerCase();
    const seen = new Set<string>();
    return binds
      .filter((b) => b.has_description && b.description)
      .map((b) => ({ combo: hypr.formatBind(b), description: b.description }))
      .filter((b) => {
        const key = `${b.combo}|${b.description}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return !q || b.description.toLowerCase().includes(q) || b.combo.toLowerCase().includes(q);
      })
      .sort((a, b) => (a.description.toLowerCase() < b.description.toLowerCase() ? -1 : 1));
  }, [binds, query]);

  return (
    <>
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${binds.length} bindings…`} />
      <div className="flex flex-col">
        {rows.map((b) => (
          <div key={`${b.combo}|${b.description}`} className="flex flex-row items-center gap-3 border-b border-border py-2">
            <span className="flex-1 text-sm text-foreground">{b.description}</span>
            <div className="flex flex-row gap-1">
              {b.combo.split(' + ').map((k, i) => (
                <Kbd key={i}>{k}</Kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
