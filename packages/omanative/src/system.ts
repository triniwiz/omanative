/**
 * Machine state read straight from the kernel (`/proc`, `/sys`) and system services
 * over D-Bus: cheap enough to sample every second from a UI.
 */
import { exists, homeDir, hostname, isLinux, listDir, readText, run } from './native';

const G: any = globalThis;

export interface CpuSample {
  /** Busy percentage across all cores since the previous sample (0-100). */
  usage: number;
  /** Per-core busy percentages. */
  cores: number[];
}

export interface MemoryInfo {
  total: number;
  used: number;
  available: number;
  swapTotal: number;
  swapUsed: number;
  /** used / total, 0-100. */
  percent: number;
}

export interface DiskInfo {
  mount: string;
  total: number;
  used: number;
  free: number;
  percent: number;
}

export interface BatteryInfo {
  present: boolean;
  percent: number;
  status: string;
  charging: boolean;
}

export interface SystemInfo {
  hostname: string;
  kernel: string;
  arch: string;
  os: string;
  cpuModel: string;
  cores: number;
  uptime: number;
  user: string;
}

let previous: number[][] | null = null;

function cpuTimes(): number[][] {
  const text = readText('/proc/stat') ?? '';
  return text
    .split('\n')
    .filter((l) => /^cpu\d* /.test(l))
    .map((l) => l.trim().split(/\s+/).slice(1).map(Number));
}

/** CPU usage since the last call (the first call measures since boot). */
export function cpu(): CpuSample {
  const now = cpuTimes();
  const before = previous ?? now.map((row) => row.map(() => 0));
  previous = now;
  const busy = (a: number[], b: number[]) => {
    const idle = a[3] + (a[4] ?? 0) - (b[3] + (b[4] ?? 0));
    const total = a.reduce((s, v) => s + v, 0) - b.reduce((s, v) => s + v, 0);
    return total > 0 ? Math.max(0, Math.min(100, (100 * (total - idle)) / total)) : 0;
  };
  const all = now.map((row, i) => busy(row, before[i] ?? row));
  return { usage: all[0] ?? 0, cores: all.slice(1) };
}

export function memory(): MemoryInfo {
  const fields: Record<string, number> = {};
  for (const line of (readText('/proc/meminfo') ?? '').split('\n')) {
    const m = /^(\w+):\s+(\d+)/.exec(line);
    if (m) fields[m[1]] = Number(m[2]) * 1024;
  }
  const total = fields.MemTotal ?? 0;
  const available = fields.MemAvailable ?? 0;
  const used = total - available;
  return {
    total,
    used,
    available,
    swapTotal: fields.SwapTotal ?? 0,
    swapUsed: (fields.SwapTotal ?? 0) - (fields.SwapFree ?? 0),
    percent: total ? (100 * used) / total : 0,
  };
}

/** Load averages (1, 5, 15 minutes). */
export function load(): [number, number, number] {
  const parts = (readText('/proc/loadavg') ?? '0 0 0').split(' ').map(Number);
  return [parts[0], parts[1], parts[2]];
}

export function uptime(): number {
  return Number((readText('/proc/uptime') ?? '0').split(' ')[0]);
}

/** Space on a mount point (statvfs, no `df`). */
export function disk(mount = '/'): DiskInfo {
  if (!isLinux) return { mount, total: 0, used: 0, free: 0, percent: 0 };
  const info = G.g_file_query_filesystem_info(G.g_file_new_for_path(mount), 'filesystem::size,filesystem::free', null, null);
  if (!info) return { mount, total: 0, used: 0, free: 0, percent: 0 };
  const total = Number(G.g_file_info_get_attribute_uint64(info, 'filesystem::size'));
  const free = Number(G.g_file_info_get_attribute_uint64(info, 'filesystem::free'));
  const used = total - free;
  return { mount, total, used, free, percent: total ? (100 * used) / total : 0 };
}

export function battery(): BatteryInfo {
  const supply = '/sys/class/power_supply';
  const name = listDir(supply).find((n) => n.startsWith('BAT'));
  if (!name) return { present: false, percent: 0, status: 'none', charging: false };
  const read = (f: string) => (readText(`${supply}/${name}/${f}`) ?? '').trim();
  const status = read('status') || 'Unknown';
  return { present: true, percent: Number(read('capacity')) || 0, status, charging: status === 'Charging' || status === 'Full' };
}

/** CPU temperature in °C from the first thermal zone that reports one. */
export function temperature(): number | null {
  for (const zone of listDir('/sys/class/thermal').filter((z) => z.startsWith('thermal_zone'))) {
    const t = Number((readText(`/sys/class/thermal/${zone}/temp`) ?? '').trim());
    if (t > 0) return t / 1000;
  }
  return null;
}

export interface NetSample {
  rx: number;
  tx: number;
  /** Bytes per second since the previous sample. */
  rxRate: number;
  txRate: number;
}

let previousNet: { at: number; rx: number; tx: number } | null = null;

/** Throughput across non-loopback interfaces. */
export function network(): NetSample {
  let rx = 0;
  let tx = 0;
  for (const line of (readText('/proc/net/dev') ?? '').split('\n').slice(2)) {
    const [name, rest] = line.split(':');
    if (!rest || name.trim() === 'lo') continue;
    const cols = rest.trim().split(/\s+/).map(Number);
    rx += cols[0];
    tx += cols[8];
  }
  const at = Date.now();
  const dt = previousNet ? (at - previousNet.at) / 1000 : 0;
  const sample = {
    rx,
    tx,
    rxRate: previousNet && dt > 0 ? (rx - previousNet.rx) / dt : 0,
    txRate: previousNet && dt > 0 ? (tx - previousNet.tx) / dt : 0,
  };
  previousNet = { at, rx, tx };
  return sample;
}

export function info(): SystemInfo {
  const osRelease = readText('/etc/os-release') ?? '';
  const pretty = /PRETTY_NAME="?([^"\n]+)"?/.exec(osRelease)?.[1] ?? 'Linux';
  const cpuinfo = readText('/proc/cpuinfo') ?? '';
  const model =
    /model name\s*:\s*(.+)/.exec(cpuinfo)?.[1] ??
    /Hardware\s*:\s*(.+)/.exec(cpuinfo)?.[1] ??
    (readText('/sys/firmware/devicetree/base/model') ?? '').replace(/\0/g, '').trim() ??
    'CPU';
  return {
    hostname: hostname(),
    kernel: (readText('/proc/sys/kernel/osrelease') ?? '').trim(),
    arch: (readText('/proc/sys/kernel/arch') ?? '').trim() || (isLinux ? 'linux' : ''),
    os: pretty,
    cpuModel: model.trim() || `${cpuTimes().length - 1}-core CPU`,
    cores: Math.max(1, cpuTimes().length - 1),
    uptime: uptime(),
    user: homeDir().split('/').pop() ?? '',
  };
}

export interface ProcessInfo {
  pid: number;
  name: string;
  /** Resident memory in bytes. */
  rss: number;
}

/** Top processes by resident memory. */
export function topProcesses(limit = 8): ProcessInfo[] {
  const out: ProcessInfo[] = [];
  for (const entry of listDir('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    const status = readText(`/proc/${entry}/status`);
    if (!status) continue;
    const name = /^Name:\s+(.+)$/m.exec(status)?.[1] ?? entry;
    const rss = Number(/^VmRSS:\s+(\d+)/m.exec(status)?.[1] ?? 0) * 1024;
    if (rss) out.push({ pid: Number(entry), name, rss });
  }
  return out.sort((a, b) => b.rss - a.rss).slice(0, limit);
}

/** Active Wi-Fi/ethernet connection names (NetworkManager or iwd). */
export async function connections(): Promise<string[]> {
  const nm = await run(['nmcli', '-t', '-f', 'NAME,TYPE', 'connection', 'show', '--active']);
  if (nm.ok) return nm.stdout.split('\n').filter(Boolean).map((l) => l.split(':')[0]).filter((n) => n !== 'lo');
  const iw = await run(['iwctl', 'station', 'list']);
  return iw.ok ? [...iw.stdout.matchAll(/^\s+(\w+)\s+connected/gm)].map((m) => m[1]) : [];
}

export function formatBytes(bytes: number, digits = 1): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : digits)} ${units[i]}`;
}

export function formatDuration(seconds: number): string {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return [d && `${d}d`, (d || h) && `${h}h`, `${m}m`].filter(Boolean).join(' ');
}

/** Whether a systemd user unit is active. */
export async function userUnitActive(unit: string): Promise<boolean> {
  return (await run(['systemctl', '--user', 'is-active', '--quiet', unit])).ok;
}

export const hasBattery = () => listDir('/sys/class/power_supply').some((n) => n.startsWith('BAT')) || exists('/sys/class/power_supply/BAT0');
