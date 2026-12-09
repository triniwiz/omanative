import * as React from 'react';
import { useState } from 'react';
import { system } from '@omanative/core';
import { useActiveWindow, useShortcut, useTick } from '@omanative/core/react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Kbd } from '@/components/ui/kbd';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from '@/components/ui/sidebar';
import { useTheme } from '@/lib/theme';
import { OverviewPage } from '@/pages/OverviewPage';
import { WindowsPage } from '@/pages/WindowsPage';
import { ThemesPage } from '@/pages/ThemesPage';
import { ControlsPage } from '@/pages/ControlsPage';
import { KeysPage } from '@/pages/KeysPage';
import { AppsPage } from '@/pages/AppsPage';

const pages = {
  overview: { title: 'Overview', glyph: '󰍛', Page: OverviewPage },
  windows: { title: 'Windows', glyph: '󰖯', Page: WindowsPage },
  themes: { title: 'Themes', glyph: '󰏘', Page: ThemesPage },
  controls: { title: 'Controls', glyph: '󰒓', Page: ControlsPage },
  keys: { title: 'Keybindings', glyph: '󰌌', Page: KeysPage },
  apps: { title: 'Omanative apps', glyph: '󰣇', Page: AppsPage },
};

type PageKey = keyof typeof pages;
const keys = Object.keys(pages) as PageKey[];

class PageErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Alert variant="destructive">
        <AlertTitle>This page failed to render</AlertTitle>
        <AlertDescription>{String(this.state.error.message ?? this.state.error)}</AlertDescription>
      </Alert>
    );
  }
}

const pad = (n: number) => String(n).padStart(2, '0');

function Clock() {
  const now = new Date(useTick(1000));
  return <span className="text-sm text-muted-foreground">{`${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`}</span>;
}

function ActiveWindow() {
  const active = useActiveWindow();
  return <span className="min-w-0 flex-1 text-xs text-muted-foreground">{active ? `Focused: ${active.title || active.class}` : ''}</span>;
}

export function AppShell() {
  const [page, setPage] = useState<PageKey>('overview');
  const { theme } = useTheme();
  const { title, Page } = pages[page];
  const host = React.useMemo(() => system.info().hostname, []);
  keys.forEach((key, i) => useShortcut(`ctrl+${i + 1}`, () => setPage(key)));

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex flex-row items-center gap-2 px-2 py-1">
            <div className="flex size-9 items-center justify-center rounded-lg bg-sidebar-primary">
              <span className="text-lg text-sidebar-primary-foreground">󰕮</span>
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-sidebar-foreground">Omarchy Hub</span>
              <span className="text-xs text-muted-foreground">{host}</span>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>System</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {keys.map((key, i) => (
                  <SidebarMenuItem key={key}>
                    <SidebarMenuButton isActive={key === page} onClick={() => setPage(key)}>
                      <span className="w-5 text-center text-sm text-sidebar-foreground">{pages[key].glyph}</span>
                      <span className="flex-1 text-sm text-sidebar-foreground">{pages[key].title}</span>
                      <span className="text-xs text-muted-foreground">{`^${i + 1}`}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <div className="flex flex-col gap-1 px-2">
            <span className="text-xs text-muted-foreground">{theme ? `${theme.name} · ${theme.mode}` : 'No Omarchy theme'}</span>
            <div className="flex flex-row items-center gap-1">
              <Kbd>Super</Kbd>
              <Kbd>Alt</Kbd>
              <Kbd>H</Kbd>
            </div>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="flex flex-row items-center gap-3 border-b border-border px-5 py-3">
          <span className="text-base font-semibold text-foreground">{title}</span>
          <ActiveWindow />
          <Clock />
        </header>
        <scroll key={page} className="min-h-0 flex-1">
          <main className="flex w-full flex-col gap-5 p-5">
            <PageErrorBoundary key={page}>
              <Page />
            </PageErrorBoundary>
          </main>
        </scroll>
      </SidebarInset>
    </SidebarProvider>
  );
}
