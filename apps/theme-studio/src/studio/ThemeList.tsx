import { type OmarchyTheme } from '@omanative/core';
import { cn } from '@/lib/utils';

/** Every installed theme, each drawn in its own colors. */
export function ThemeList({
  themes,
  desktopSlug,
  editingSlug,
  onPick,
}: {
  themes: OmarchyTheme[];
  desktopSlug: string | null;
  editingSlug: string | null;
  onPick: (theme: OmarchyTheme) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {themes.map((t) => {
        const p = t.palette;
        return (
          <div
            key={t.slug}
            onClick={() => onPick(t)}
            className={cn('flex flex-col gap-1.5 rounded-md border-2 px-2.5 py-2', editingSlug === t.slug ? 'border-primary' : 'border-transparent')}
            style={{ backgroundColor: p.background }}
          >
            <div className="flex flex-row items-center gap-1.5">
              <span className="flex-1 text-xs font-medium" style={{ color: p.foreground }}>
                {t.name}
              </span>
              {t.slug === desktopSlug && (
                <span className="text-xs" style={{ color: p.accent }}>
                  ●
                </span>
              )}
              {t.user && (
                <span className="text-xs" style={{ color: p.dark_foreground }}>
                  yours
                </span>
              )}
            </div>
            <div className="flex flex-row gap-1">
              {[p.accent, p.red, p.yellow, p.green, p.blue, p.magenta].map((c, i) => (
                <div key={i} className="h-1.5 flex-1 rounded-full" style={{ backgroundColor: c }} />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
