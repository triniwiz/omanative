/**
 * React hooks over the Omanative APIs. Everything is push-based where Omarchy or
 * Hyprland can push (theme, windows, workspaces), and sampled where only the
 * kernel knows (CPU, memory).
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { activeTheme, onThemeApplied, shortcut } from './app';
import * as hypr from './hyprland';
import type { HyprClient, HyprEvent, HyprEventName, HyprMonitor, HyprWorkspace } from './hyprland';
import { run, type RunResult } from './native';
import { toggle as flip, toggleState, type ToggleName } from './shell';
import * as system from './system';
import * as theme from './theme';
import type { OmarchyTheme } from './theme';

// ------------------------------------------------------------------ theme

const subscribeTheme = (cb: () => void) => {
  const d = onThemeApplied(cb);
  return () => d.dispose();
};

/**
 * The active Omarchy theme (name, mode, palette), re-rendering when the user
 * switches themes anywhere on the desktop.
 */
export function useOmarchyTheme(): OmarchyTheme | null {
  return useSyncExternalStore(subscribeTheme, activeTheme);
}

/** Every installed theme; `refresh()` re-reads them. */
export function useThemes() {
  const [themes, setThemes] = useState<OmarchyTheme[]>(() => theme.list());
  const refresh = useCallback(() => setThemes(theme.list()), []);
  return { themes, refresh };
}

// ------------------------------------------------------------------ hyprland

/** Subscribes to Hyprland events for the component's lifetime. */
export function useHyprEvent(name: HyprEventName | '*' | HyprEventName[], handler: (e: HyprEvent) => void) {
  const ref = useRef(handler);
  ref.current = handler;
  const key = Array.isArray(name) ? name.join(',') : name;
  useEffect(() => {
    const d = hypr.on(name, (e) => ref.current(e));
    return () => d.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** A value read from Hyprland, re-read (coalesced per frame) when layout events arrive. */
export function useHyprQuery<T>(read: () => T, events: HyprEventName[] = hypr.LAYOUT_EVENTS): T {
  const [value, setValue] = useState<T>(read);
  const readRef = useRef(read);
  readRef.current = read;
  const queued = useRef(false);
  useHyprEvent(events, () => {
    if (queued.current) return;
    queued.current = true;
    setTimeout(() => {
      queued.current = false;
      setValue(readRef.current());
    }, 16);
  });
  return value;
}

export const useHyprClients = (): HyprClient[] => useHyprQuery(hypr.clients);
export const useHyprWorkspaces = (): HyprWorkspace[] => useHyprQuery(hypr.workspaces);
export const useHyprMonitors = (): HyprMonitor[] => useHyprQuery(hypr.monitors, ['monitoradded', 'monitorremoved', 'workspacev2', 'focusedmon']);
export const useActiveWindow = (): HyprClient | null => useHyprQuery(hypr.activeWindow, ['activewindowv2', 'windowtitlev2', 'closewindow']);

// ------------------------------------------------------------------ system

export interface SystemStats {
  cpu: system.CpuSample;
  memory: system.MemoryInfo;
  disk: system.DiskInfo;
  battery: system.BatteryInfo;
  load: [number, number, number];
  net: system.NetSample;
  temperature: number | null;
  uptime: number;
}

function sample(): SystemStats {
  return {
    cpu: system.cpu(),
    memory: system.memory(),
    disk: system.disk('/'),
    battery: system.battery(),
    load: system.load(),
    net: system.network(),
    temperature: system.temperature(),
    uptime: system.uptime(),
  };
}

/** Live machine stats sampled every `intervalMs`, with a short history for sparklines. */
export function useSystemStats(intervalMs = 1000, historyLength = 60) {
  const [stats, setStats] = useState<SystemStats>(sample);
  const [history, setHistory] = useState<{ cpu: number[]; memory: number[] }>({ cpu: [], memory: [] });
  useEffect(() => {
    const id = setInterval(() => {
      const next = sample();
      setStats(next);
      setHistory((h) => ({
        cpu: [...h.cpu, next.cpu.usage].slice(-historyLength),
        memory: [...h.memory, next.memory.percent].slice(-historyLength),
      }));
    }, intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, historyLength]);
  return { ...stats, history };
}

// ------------------------------------------------------------------ toggles & commands

/** An Omarchy toggle's state, and a setter that flips it and re-reads. */
export function useToggle(name: ToggleName): [boolean | null, () => Promise<void>, boolean] {
  const [state, setState] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    toggleState(name).then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [name]);
  const change = useCallback(async () => {
    setBusy(true);
    setState((s) => (s == null ? s : !s));
    await flip(name);
    setState(await toggleState(name));
    setBusy(false);
  }, [name]);
  return [state, change, busy];
}

/** Runs a command on demand: `const [exec, { running, result }] = useCommand();`. */
export function useCommand() {
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);
  const exec = useCallback(async (argv: string[]) => {
    setRunning(true);
    const r = await run(argv);
    setResult(r);
    setRunning(false);
    return r;
  }, []);
  return [exec, { running, result }] as const;
}

/** A keyboard shortcut active while the component is mounted. */
export function useShortcut(combo: string, handler: () => void | boolean) {
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => {
    const d = shortcut(combo, () => ref.current());
    return () => d.dispose();
  }, [combo]);
}

/** Re-renders every `ms` (clocks, relative times). */
export function useTick(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}
