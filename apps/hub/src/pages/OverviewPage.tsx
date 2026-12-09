import { useEffect, useMemo, useState } from 'react';
import { shell, system } from '@omanative/core';
import { useSystemStats } from '@omanative/core/react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AreaChart, ChartContainer, ChartLegend, type ChartConfig } from '@/components/ui/chart';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

const { formatBytes, formatDuration } = system;

const chartConfig = {
  cpu: { label: 'CPU %', color: 'var(--chart-1)' },
  memory: { label: 'Memory %', color: 'var(--chart-2)' },
} satisfies ChartConfig;

function Stat({ label, value, detail, percent, glyph }: { label: string; value: string; detail: string; percent?: number; glyph: string }) {
  return (
    <Card className="min-w-0 flex-1 basis-[200]">
      <CardContent className="gap-2 pt-5">
        <div className="flex flex-row items-center gap-2">
          <span className="text-base text-om-accent">{glyph}</span>
          <span className="text-sm text-muted-foreground">{label}</span>
        </div>
        <span className="text-2xl font-bold text-foreground">{value}</span>
        {percent != null && <Progress value={percent} />}
        <span className="text-xs text-muted-foreground">{detail}</span>
      </CardContent>
    </Card>
  );
}

export function OverviewPage() {
  const stats = useSystemStats(1000, 40);
  const info = useMemo(() => system.info(), []);
  const version = useMemo(() => shell.omarchyVersion(), []);
  const [processes, setProcesses] = useState(() => system.topProcesses(6));

  useEffect(() => {
    const id = setInterval(() => setProcesses(system.topProcesses(6)), 3000);
    return () => clearInterval(id);
  }, []);

  const history = stats.history.cpu.map((cpu, i) => ({ t: String(i), cpu: Math.round(cpu), memory: Math.round(stats.history.memory[i] ?? 0) }));

  return (
    <>
      <div className="flex flex-row flex-wrap items-end gap-3">
        <div className="flex flex-1 flex-col gap-1">
          <span className="text-2xl font-bold text-foreground">{`${info.user}@${info.hostname}`}</span>
          <span className="text-sm text-muted-foreground">{`${info.os}${version ? ` ${version}` : ''} · Linux ${info.kernel} · ${info.arch}`}</span>
        </div>
        <Badge variant="secondary">{`up ${formatDuration(stats.uptime)}`}</Badge>
        <Badge variant="outline">{`${info.cores} cores`}</Badge>
      </div>

      <div className="flex flex-row flex-wrap gap-4">
        <Stat glyph="󰻠" label="CPU" value={`${stats.cpu.usage.toFixed(0)}%`} percent={stats.cpu.usage} detail={`load ${stats.load.map((l) => l.toFixed(2)).join(' ')}`} />
        <Stat
          glyph="󰍛"
          label="Memory"
          value={formatBytes(stats.memory.used)}
          percent={stats.memory.percent}
          detail={`of ${formatBytes(stats.memory.total)}${stats.memory.swapTotal ? ` · swap ${formatBytes(stats.memory.swapUsed)}` : ''}`}
        />
        <Stat glyph="󰋊" label="Disk /" value={`${stats.disk.percent.toFixed(0)}%`} percent={stats.disk.percent} detail={`${formatBytes(stats.disk.free)} free of ${formatBytes(stats.disk.total)}`} />
        {stats.battery.present ? (
          <Stat glyph="󰁹" label="Battery" value={`${stats.battery.percent}%`} percent={stats.battery.percent} detail={stats.battery.status} />
        ) : (
          <Stat
            glyph="󰛳"
            label="Network"
            value={`${formatBytes(stats.net.rxRate)}/s`}
            detail={`↓ ${formatBytes(stats.net.rx)} · ↑ ${formatBytes(stats.net.tx)}${stats.temperature ? ` · ${stats.temperature.toFixed(0)}°C` : ''}`}
          />
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Activity</CardTitle>
          <CardDescription>{`Sampled every second from /proc · ${info.cpuModel}`}</CardDescription>
        </CardHeader>
        <CardContent className="gap-3">
          {history.length > 1 ? (
            <ChartContainer config={chartConfig} className="h-48">
              <AreaChart data={history} xKey="t" valueFormatter={(v) => `${v}%`} />
            </ChartContainer>
          ) : (
            <div className="h-48 items-center justify-center">
              <span className="text-sm text-muted-foreground">Collecting samples…</span>
            </div>
          )}
          <ChartLegend config={chartConfig} />
          <div className="flex flex-row flex-wrap gap-1">
            {stats.cpu.cores.map((core, i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <div className="h-10 w-3 justify-end overflow-hidden rounded-sm bg-muted">
                  <div className="w-3 bg-om-green" style={{ height: Math.max(2, (core / 100) * 40) }} />
                </div>
                <span className="text-xs text-muted-foreground">{i}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Top processes</CardTitle>
          <CardDescription>By resident memory</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Process</TableHead>
                <TableHead>PID</TableHead>
                <TableHead className="text-right">Memory</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {processes.map((p) => (
                <TableRow key={p.pid}>
                  <TableCell>{p.name}</TableCell>
                  <TableCell>{String(p.pid)}</TableCell>
                  <TableCell className="text-right">{formatBytes(p.rss)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
