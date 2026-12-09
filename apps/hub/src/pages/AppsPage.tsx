import { useEffect, useState } from 'react';
import { native, shell } from '@omanative/core';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Kbd } from '@/components/ui/kbd';

interface Entry {
  id: string;
  name: string;
  kind: 'app' | 'utility' | 'helper';
  glyph?: string;
  description?: string;
  bind?: string | null;
  dir: string;
  unit?: string;
  dev?: boolean;
}

const REGISTRY = '~/.local/share/omanative/registry.json';

function readRegistry(): Entry[] {
  try {
    return Object.values(JSON.parse(native.readText(REGISTRY) ?? '{"apps":{}}').apps as Record<string, Entry>);
  } catch {
    return [];
  }
}

/** Apps, utilities and helpers installed with `omanative install`, live from its registry. */
export function AppsPage() {
  const [apps, setApps] = useState(readRegistry);
  const [running, setRunning] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const w = native.watch(REGISTRY, () => setApps(readRegistry()));
    return () => w.dispose();
  }, []);

  useEffect(() => {
    let live = true;
    Promise.all(apps.filter((a) => a.unit).map(async (a) => [a.id, (await native.run(['systemctl', '--user', 'is-active', '--quiet', a.unit!])).ok] as const)).then(
      (pairs) => live && setRunning(Object.fromEntries(pairs)),
    );
    return () => {
      live = false;
    };
  }, [apps]);

  return (
    <>
      <div className="flex flex-row flex-wrap items-center gap-2">
        <div className="flex flex-1 flex-col gap-1">
          <span className="text-xl font-bold text-foreground">Built with Omanative</span>
          <span className="text-sm text-muted-foreground">NativeScript apps, utilities and helpers on this machine</span>
        </div>
        <Button onClick={() => shell.terminal('cd ~/Projects 2>/dev/null || cd; omanative new')}>󰐕  New app</Button>
        <Button variant="outline" onClick={() => shell.terminal('omanative doctor; read -n 1')}>
          Doctor
        </Button>
      </div>
      {apps.length === 0 && <span className="text-sm text-muted-foreground">Nothing installed yet.</span>}
      {apps.map((a) => (
        <Card key={a.id}>
          <CardHeader>
            <div className="flex flex-row items-center gap-2">
              <span className="text-lg text-om-accent">{a.glyph ?? '󰣇'}</span>
              <CardTitle className="flex-1">{a.name}</CardTitle>
              <Badge variant="secondary">{a.kind}</Badge>
              {a.dev && <Badge variant="outline">dev</Badge>}
              {a.unit && <Badge variant={running[a.id] ? 'default' : 'destructive'}>{running[a.id] ? 'running' : 'stopped'}</Badge>}
            </div>
            <CardDescription>{a.description ?? a.id}</CardDescription>
          </CardHeader>
          <CardContent className="flex-row flex-wrap items-center gap-2">
            {a.kind !== 'helper' && !a.dev && (
              <Button size="sm" onClick={() => native.launch([`${a.dir}/launch`])}>
                Open
              </Button>
            )}
            {a.unit && (
              <Button size="sm" variant="outline" onClick={() => shell.terminal(`omanative logs ${a.id}`)}>
                Logs
              </Button>
            )}
            {a.bind &&
              a.bind.split(' + ').map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            <span className="flex-1" />
            <span className="text-xs text-muted-foreground">{a.id}</span>
          </CardContent>
        </Card>
      ))}
    </>
  );
}
