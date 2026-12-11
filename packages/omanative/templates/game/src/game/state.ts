import { useSyncExternalStore } from 'react';
import { ApplicationSettings } from '@nativescript/core';

export type Phase = 'ready' | 'playing' | 'paused' | 'over';

export interface GameState {
  phase: Phase;
  score: number;
  best: number;
}

let state: GameState = { phase: 'ready', score: 0, best: ApplicationSettings.getNumber('best', 0) };
const listeners = new Set<() => void>();

/** The game's state, shared by the world (which plays) and the HUD (which shows it). */
export const game = {
  get: () => state,
  set(patch: Partial<GameState>) {
    state = { ...state, ...patch };
    if (state.score > state.best) {
      state.best = state.score;
      ApplicationSettings.setNumber('best', state.best);
    }
    for (const l of [...listeners]) l();
  },
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  start: () => game.set({ phase: 'playing', score: 0 }),
  togglePause() {
    if (state.phase === 'playing') game.set({ phase: 'paused' });
    else if (state.phase === 'paused') game.set({ phase: 'playing' });
  },
};

export function useGame(): GameState {
  return useSyncExternalStore(game.subscribe, game.get);
}
