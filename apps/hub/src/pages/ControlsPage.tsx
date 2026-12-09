import { useEffect, useState } from 'react';
import { omarchy, shell, type PowerProfile, type ToggleName } from '@omanative/core';
import { useToggle } from '@omanative/core/react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from '@/components/ui/sonner';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

function ToggleRow({ name, label, glyph, description }: { name: ToggleName; label: string; glyph: string; description: string }) {
  const [on, flip, busy] = useToggle(name);
  return (
    <div className="flex flex-row items-center gap-3 py-2">
      <span className="w-6 text-center text-lg text-om-accent">{glyph}</span>
      <div className="flex flex-1 flex-col">
        <span className="text-sm font-medium text-foreground">{label}</span>
        <span className="text-xs text-muted-foreground">{description}</span>
      </div>
      <Switch checked={!!on} onCheckedChange={() => flip()} disabled={on === null || busy} />
    </div>
  );
}

function PowerProfiles() {
  const [profiles, setProfiles] = useState<{ current: PowerProfile | null; available: PowerProfile[] }>({ current: null, available: [] });
  useEffect(() => {
    shell.powerProfiles().then(setProfiles);
  }, []);
  if (!profiles.available.length) return <span className="text-sm text-muted-foreground">power-profiles-daemon isn't available here</span>;
  return (
    <ToggleGroup
      type="single"
      value={profiles.current ?? ''}
      onValueChange={async (v: string) => {
        if (!v) return;
        await shell.setPowerProfile(v as PowerProfile);
        setProfiles(await shell.powerProfiles());
        omarchy.osd({ icon: 'power', message: v });
      }}
    >
      {profiles.available.map((p) => (
        <ToggleGroupItem key={p} value={p}>
          {p}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const ACTIONS: Array<{ label: string; glyph: string; run: () => unknown }> = [
  { label: 'Screenshot', glyph: '󰹑', run: () => shell.screenshot() },
  {
    label: 'Pick a color',
    glyph: '󰈊',
    run: async () => {
      const color = await shell.colorPick();
      if (color) toast(`${color} copied`);
    },
  },
  { label: 'Omarchy menu', glyph: '󰀻', run: () => shell.openMenu('root') },
  { label: 'Appearance', glyph: '󰏘', run: () => shell.openMenu('appearance') },
  { label: 'Lock screen', glyph: '󰌾', run: () => shell.lock() },
];

export function ControlsPage() {
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Toggles</CardTitle>
          <CardDescription>The same switches as Omarchy's toggle menu, read live from Omarchy's state</CardDescription>
        </CardHeader>
        <CardContent className="gap-0">
          {shell.TOGGLES.filter((t) => t.name !== 'bar').map((t) => (
            <ToggleRow key={t.name} {...t} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Power profile</CardTitle>
          <CardDescription>powerprofilesctl, with Omarchy's OSD as feedback</CardDescription>
        </CardHeader>
        <CardContent>
          <PowerProfiles />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Desktop</CardTitle>
          <CardDescription>Omarchy's own commands, from TypeScript</CardDescription>
        </CardHeader>
        <CardContent className="flex-row flex-wrap gap-2">
          {ACTIONS.map((a) => (
            <Button key={a.label} variant="outline" onClick={() => a.run()}>
              {`${a.glyph}  ${a.label}`}
            </Button>
          ))}
          <Button
            onClick={() =>
              omarchy.notify('Omarchy Hub', 'A notification with an action button', {
                glyph: '󰕮',
                urgency: 'normal',
                actions: [{ label: 'Open Hub', run: ['omanative', 'open', 'dev.omanative.hub'] }],
              })
            }
          >
            󰂚  Send notification
          </Button>
          <Button variant="secondary" onClick={() => omarchy.osd({ icon: 'brightness', message: 'Hello from NativeScript', progress: 64 })}>
            󰃠  Show OSD
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
