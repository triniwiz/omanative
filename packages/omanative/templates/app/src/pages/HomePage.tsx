import { omarchy, theme as omarchyTheme } from '@omanative/core';
import { useThemes } from '@omanative/core/react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { toast } from '@/components/ui/sonner';
import { useTheme } from '@/lib/theme';

const SWATCHES = ['accent', 'red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'magenta'] as const;

/**
 * Starter page: the live Omarchy theme, and a few of the desktop's verbs.
 * Run `omarchy-theme-set nord` in a terminal and watch this re-skin.
 */
export function HomePage() {
  const { theme, palette } = useTheme();
  const { themes } = useThemes();

  return (
    <>
      <div className="flex flex-col gap-1">
        <span className="text-2xl font-bold text-foreground">Hello from __APP_NAME__</span>
        <span className="text-sm text-muted-foreground">A NativeScript app that is part of your Omarchy desktop.</span>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-row items-center gap-2">
            <CardTitle>{theme?.name ?? 'No Omarchy theme found'}</CardTitle>
            {theme && <Badge variant="secondary">{theme.mode}</Badge>}
          </div>
          <CardDescription>The app is painted with your Omarchy theme and follows it live.</CardDescription>
        </CardHeader>
        <CardContent className="gap-4">
          <div className="flex flex-row flex-wrap gap-2">
            {SWATCHES.map((key) => (
              <div key={key} className="flex flex-col items-center gap-1">
                <div className="size-10 rounded-lg border border-border" style={{ backgroundColor: palette?.[key] ?? '#888' }} />
                <span className="text-xs text-muted-foreground">{key}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-row flex-wrap gap-2">
            {themes.slice(0, 8).map((t) => (
              <Button key={t.slug} size="sm" variant={t.slug === theme?.slug ? 'default' : 'outline'} onClick={() => omarchyTheme.set(t.slug)}>
                {t.name}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Desktop verbs</CardTitle>
          <CardDescription>Each goes through Omarchy itself, so it looks like the rest of the desktop.</CardDescription>
        </CardHeader>
        <CardContent className="flex-row flex-wrap gap-2">
          <Button onClick={() => omarchy.notify('Hello from __APP_NAME__', 'Sent with omarchy.notify()', { glyph: '󰣇' })}>Notify</Button>
          <Button variant="secondary" onClick={() => omarchy.osd({ icon: 'brightness', message: '__APP_NAME__', progress: 72 })}>
            Show OSD
          </Button>
          <Button variant="outline" onClick={() => omarchy.menu('appearance')}>
            Appearance menu
          </Button>
          <Button variant="outline" onClick={() => omarchy.theme.nextBackground()}>
            Next background
          </Button>
          <Button variant="ghost" onClick={() => toast('In-app toasts still work too')}>
            In-app toast
          </Button>
        </CardContent>
      </Card>
    </>
  );
}
