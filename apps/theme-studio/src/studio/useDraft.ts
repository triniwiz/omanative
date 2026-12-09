import { useCallback, useEffect, useMemo, useState } from 'react';
import { previewTheme, theme as om, type Mode, type OmarchyTheme, type Palette } from '@omanative/core';

/** The theme being edited. `base` is the theme it started from (for Revert and backgrounds). */
export interface Draft {
  name: string;
  mode: Mode;
  palette: Palette;
  base: OmarchyTheme | null;
}

function draftFrom(source: OmarchyTheme | null): Draft {
  if (!source) return { name: 'My Theme', mode: 'dark', palette: om.completePalette({}), base: null };
  // Your own themes are edited in place; a packaged one starts a copy.
  return { name: source.user ? source.name : `My ${source.name}`, mode: source.mode, palette: { ...source.palette }, base: source };
}

/**
 * Draft state for the studio. While `previewApp` is on, the studio itself is painted
 * with the draft (coalesced by the library), so every edit shows on real UI at once.
 */
export function useDraft() {
  const [draft, setDraft] = useState<Draft>(() => draftFrom(om.current()));
  const [previewApp, setPreviewApp] = useState(true);
  const [dirty, setDirty] = useState(false);

  const asTheme = useMemo<OmarchyTheme>(
    () => ({ slug: om.slugify(draft.name), name: draft.name, mode: draft.mode, palette: draft.palette, dir: '', user: true }),
    [draft],
  );

  useEffect(() => {
    previewTheme(previewApp ? asTheme : null);
  }, [asTheme, previewApp]);
  useEffect(() => () => previewTheme(null), []);

  const setColor = useCallback((key: string, value: string) => {
    setDraft((d) => ({ ...d, palette: { ...d.palette, [key]: value } }));
    setDirty(true);
  }, []);

  const update = useCallback((patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  }, []);

  const load = useCallback((source: OmarchyTheme) => {
    setDraft(draftFrom(source));
    setDirty(false);
  }, []);

  return { draft, asTheme, dirty, setDirty, setColor, update, load, previewApp, setPreviewApp };
}
