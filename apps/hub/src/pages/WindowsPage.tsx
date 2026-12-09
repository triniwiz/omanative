import { hypr, native, type HyprClient } from '@omanative/core';
import { useActiveWindow, useHyprClients, useHyprWorkspaces } from '@omanative/core/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/components/ui/sonner';
import { cn } from '@/lib/utils';

const TARGETS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function WindowRow({ client, active }: { client: HyprClient; active: boolean }) {
  const self = client.pid === native.pid();
  return (
    <div className={cn('flex flex-row items-center gap-2 rounded-lg border px-3 py-2', active ? 'border-primary' : 'border-border')}>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium text-foreground">{client.title || client.class}</span>
        <span className="text-xs text-muted-foreground">{`${client.class} · ${client.size[0]}×${client.size[1]}${client.floating ? ' · floating' : ''}${client.pinned ? ' · pinned' : ''}`}</span>
      </div>
      {self && <Badge variant="secondary">this app</Badge>}
      <Button size="sm" variant="ghost" onClick={() => hypr.focusWindow(client.address)}>
        Focus
      </Button>
      <Button size="sm" variant="ghost" onClick={() => hypr.setFloating(client.address)}>
        {client.floating ? 'Tile' : 'Float'}
      </Button>
      <Select
        value=""
        onValueChange={(ws) => {
          hypr.moveWindowToWorkspace(client.address, ws);
          toast(`Moved to workspace ${ws}`);
        }}
      >
        <SelectTrigger className="w-24">
          <SelectValue placeholder="Move" />
        </SelectTrigger>
        <SelectContent>
          {TARGETS.map((t) => (
            <SelectItem key={t} value={t}>{`Workspace ${t}`}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!self && (
        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => hypr.closeWindow(client.address)}>
          Close
        </Button>
      )}
    </div>
  );
}

/** Every workspace and window, mirrored live from Hyprland's event socket. */
export function WindowsPage() {
  const workspaces = useHyprWorkspaces();
  const clients = useHyprClients();
  const active = useActiveWindow();

  return (
    <>
      <div className="flex flex-row flex-wrap items-center gap-2">
        {workspaces.map((ws) => (
          <Button key={ws.id} variant="outline" size="sm" onClick={() => hypr.focusWorkspace(ws.id)}>
            {`󰖯 ${ws.name} · ${ws.windows}`}
          </Button>
        ))}
        <Button variant="ghost" size="sm" onClick={() => hypr.toggleSpecial('scratchpad')}>
          Scratchpad
        </Button>
      </div>
      {workspaces
        .filter((ws) => ws.windows > 0)
        .map((ws) => {
          const windows = clients.filter((c) => c.workspace.id === ws.id);
          return (
            <Card key={ws.id}>
              <CardHeader>
                <CardTitle>{`Workspace ${ws.name}`}</CardTitle>
                <CardDescription>{`${windows.length} window${windows.length === 1 ? '' : 's'} on ${ws.monitor}`}</CardDescription>
              </CardHeader>
              <CardContent className="gap-2">
                {windows.map((c) => (
                  <WindowRow key={c.address} client={c} active={c.address === active?.address} />
                ))}
              </CardContent>
            </Card>
          );
        })}
    </>
  );
}
