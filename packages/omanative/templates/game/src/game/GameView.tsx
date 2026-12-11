import { useEffect, useRef, useState } from 'react';
import type { Canvas } from '@nativescript/canvas';
import { theme as omarchyTheme } from '@omanative/core';
import { useOmarchyTheme } from '@omanative/core/react';
import { onButton, type Button } from './input';
import { runWorld, type World } from './loop';
import { game } from './state';
import { createWorld } from './world';
import { Hud } from './Hud';

/** The game's canvas filling the window, with the HUD over it. */
export function GameView() {
  const palette = (useOmarchyTheme() ?? omarchyTheme.desktopTheme()).palette;
  const world = useRef<World | null>(null);
  const stop = useRef<(() => void) | null>(null);
  const latestPalette = useRef(palette);
  latestPalette.current = palette;
  const [error, setError] = useState<string | null>(null);

  // A new Omarchy theme recolors the game as it plays.
  useEffect(() => world.current?.setPalette(palette), [palette]);

  useEffect(() => onButton(press), []);

  useEffect(
    () => () => {
      stop.current?.();
      stop.current = null;
    },
    [],
  );

  function press(button: Button) {
    const { phase } = game.get();
    if (button === 'start' && (phase === 'ready' || phase === 'over')) {
      world.current?.reset();
      game.start();
    } else if (button === 'pause' || (button === 'start' && phase === 'paused')) {
      game.togglePause();
    }
  }

  function onLoaded(event: { object: Canvas }) {
    if (stop.current) return;
    stop.current = runWorld(
      event.object,
      createWorld,
      latestPalette.current,
      (created) => (world.current = created),
      (e: any) => setError(String(e?.message ?? e)),
    );
  }

  return (
    <div className="relative h-full w-full bg-background">
      <div className="absolute inset-0">
        <canvas style={{ width: '100%', height: '100%' }} onLoaded={onLoaded} />
      </div>
      <Hud onPress={press} />
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background p-6">
          <span className="text-sm font-semibold text-destructive">The game couldn't start</span>
          <p className="text-center text-xs text-muted-foreground">{error}</p>
        </div>
      )}
    </div>
  );
}
