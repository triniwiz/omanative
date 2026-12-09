/**
 * React hooks over the Omanative APIs. Everything is push-based where Omarchy or
 * Hyprland can push (theme, windows, workspaces), and sampled where only the
 * kernel knows (CPU, memory).
 */
import { Application } from '@nativescript/core';
import { render } from '@nativescript-community/react';
import { document as doc } from 'dominative';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react';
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

/**
 * Runs the app with `Root` as its root component. Under Vite HMR, `rootModule`
 * (Root's module in the project, like '/src/Root') is imported again after each
 * edit and the app remounts with it, without restarting.
 */
export function startApp(Root: ComponentType, options: { rootModule?: string } = {}) {
  let dispose: (() => void) | undefined;
  const mount = (component: ComponentType) => {
    if (dispose) {
      try {
        dispose();
      } catch (e) {
        console.error('[omanative] unmount failed:', e);
      }
      while (doc.body?.firstChild) doc.body.removeChild(doc.body.firstChild);
    }
    dispose = render(component, doc.body);
  };
  Application.run({
    create: () => {
      mount(Root);
      return doc;
    },
  });
  if (options.rootModule) remountOnHotUpdate(options.rootModule, mount);
}

function hmrOrigin(): string | null {
  const G = globalThis as any;
  const own = /^https?:\/\/[^/]+/.exec(String(import.meta.url))?.[0];
  if (own) return own;
  if (typeof G.__NS_HTTP_ORIGIN__ === 'string') return G.__NS_HTTP_ORIGIN__;
  const ws = typeof G.__NS_HMR_WS_URL__ === 'string' && /^wss?:\/\/([^/]+)/.exec(G.__NS_HMR_WS_URL__)?.[1];
  return ws ? `http://${ws}` : null;
}

// @nativescript/vite has no React Fast Refresh: after an update it re-imports the changed
// modules and leaves the remount to the app. Their importers up to Root still hold the old
// ones, so those are evicted too and Root is imported again.
function remountOnHotUpdate(rootModule: string, mount: (component: ComponentType) => void) {
  const G = globalThis as any;
  const origin = hmrOrigin();
  let dev: any = {};
  try {
    dev = G.require?.('ns:module') ?? {};
  } catch {}
  if (!origin || !G.__NS_HMR_WS_URL__ || typeof dev.invalidateModules !== 'function') return;
  const key = (id: string) => id.split('?')[0].replace(/^\/?/, '/').replace(/\.[cm]?[jt]sx?$/, '');
  const prefix = `${origin}/ns/m`;
  const once = /^\/src\/(app|main|dom|react-dom)$/;
  const root = key(rootModule);
  // Module -> its importers, from the dev server's module graph.
  const importers = new Map<string, Set<string>>();
  let known = false;
  const record = (modules: any[]) => {
    for (const m of modules ?? []) {
      if (!m?.id) continue;
      const id = key(m.id);
      for (const dep of m.deps ?? []) {
        const d = key(String(dep));
        if (!importers.has(d)) importers.set(d, new Set());
        importers.get(d)!.add(id);
      }
    }
  };
  const pending = new Set<string>();
  // Re-importing a module makes the dev server announce it again: not an edit.
  let reloaded = new Set<string>();
  let reloadedAt = 0;
  const remount = async () => {
    const affected = new Set<string>();
    const walk = (id: string) => {
      if (affected.has(id)) return;
      affected.add(id);
      importers.get(id)?.forEach(walk);
    };
    pending.forEach(walk);
    pending.clear();
    try {
      const loaded: string[] = dev.getLoadedModuleUrls?.() ?? [];
      const evict = loaded.filter((url) => {
        if (!url.startsWith(`${prefix}/src/`)) return false;
        const id = key(url.slice(prefix.length));
        return !once.test(id) && (!known || affected.has(id));
      });
      dev.invalidateModules(evict);
      reloaded = new Set(evict.map((url) => key(url.slice(prefix.length))));
      reloadedAt = Date.now();
      const mod = await import(/* @vite-ignore */ prefix + root);
      if (mod?.default) mount(mod.default);
    } catch (e) {
      console.error('[omanative] hot update failed:', e);
    }
  };
  // One save arrives as several deltas (the .tsx, its .js twin, importers): remount once.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onUpdate = (payload: any) => {
    if (payload?.type === 'full-graph') {
      importers.clear();
      record(payload.raw?.modules);
      known = importers.size > 0;
      return;
    }
    if (payload?.type !== 'delta') return;
    record(payload.raw?.changed);
    const recent = Date.now() - reloadedAt < 1000;
    for (const id of payload.changedIds ?? []) {
      if (typeof id !== 'string' || /(^|\/)node_modules\//.test(id)) continue;
      const k = key(id);
      if (!(recent && reloaded.has(k) && /\.js(\?|$)/.test(id))) pending.add(k);
    }
    if (!pending.size) return;
    clearTimeout(timer);
    timer = setTimeout(remount, 40);
  };
  const registry: Map<string, (p: unknown) => void> | undefined = G.__NS_HMR_ON_UPDATE_REGISTRY__;
  if (registry) registry.set('omanative', onUpdate);
  else {
    const previous = G.__NS_HMR_ON_UPDATE__;
    G.__NS_HMR_ON_UPDATE__ = (p: unknown) => {
      if (typeof previous === 'function') previous(p);
      onUpdate(p);
    };
  }
}
