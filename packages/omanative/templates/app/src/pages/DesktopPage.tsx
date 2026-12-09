import { hypr } from '@omanative/core';
import { useHyprClients, useHyprWorkspaces } from '@omanative/core/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * Live Hyprland state over its IPC sockets: this re-renders on Hyprland's own
 * events (no polling) as you open, move and close windows.
 */
export function DesktopPage() {
  const workspaces = useHyprWorkspaces();
  const clients = useHyprClients();

  return (
    <>
      <div className="flex flex-row flex-wrap gap-2">
        {workspaces.map((ws) => (
          <Button key={ws.id} variant="outline" size="sm" onClick={() => hypr.focusWorkspace(ws.id)}>
            {`${ws.name}  ·  ${ws.windows}`}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Windows</CardTitle>
          <CardDescription>{`${clients.length} open, updated live from Hyprland`}</CardDescription>
        </CardHeader>
        <CardContent className="gap-2">
          {clients.map((c) => (
            <div key={c.address} className="flex flex-row items-center gap-3 rounded-lg border border-border px-3 py-2">
              <Badge variant="secondary">{c.workspace.name}</Badge>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-medium text-foreground">{c.title || c.class}</span>
                <span className="text-xs text-muted-foreground">{c.class}</span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => hypr.focusWindow(c.address)}>
                Focus
              </Button>
              <Button size="sm" variant="ghost" onClick={() => hypr.closeWindow(c.address)}>
                Close
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </>
  );
}
