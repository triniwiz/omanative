import * as React from 'react';
import { useState } from 'react';
import { useShortcut } from '@omanative/core/react';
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
import { HomePage } from '@/pages/HomePage';
import { DesktopPage } from '@/pages/DesktopPage';

const pages = {
  home: { title: 'Home', glyph: '󰋜', Page: HomePage },
  desktop: { title: 'Desktop', glyph: '󰖯', Page: DesktopPage },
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

/** Sidebar + page. Ctrl+1..9 switch pages. */
export function AppShell() {
  const [page, setPage] = useState<PageKey>('home');
  const { theme } = useTheme();
  const { title, Page } = pages[page];
  keys.forEach((key, i) => useShortcut(`ctrl+${i + 1}`, () => setPage(key)));

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex flex-row items-center gap-2 px-2 py-1">
            <div className="flex size-8 items-center justify-center rounded-lg bg-sidebar-primary">
              <span className="text-sm font-bold text-sidebar-primary-foreground">󰣇</span>
            </div>
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-sidebar-foreground">__APP_NAME__</span>
              <span className="text-xs text-muted-foreground">{theme ? theme.name : 'Omarchy'}</span>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>App</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {keys.map((key) => (
                  <SidebarMenuItem key={key}>
                    <SidebarMenuButton isActive={key === page} onClick={() => setPage(key)}>
                      <span className="w-5 text-center text-sm text-sidebar-foreground">{pages[key].glyph}</span>
                      {pages[key].title}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <div className="flex flex-row items-center gap-1 px-2">
            <Kbd>Ctrl</Kbd>
            <Kbd>Q</Kbd>
            <span className="text-xs text-muted-foreground">quit</span>
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="flex flex-row items-center gap-2 border-b border-border px-5 py-3">
          <span className="flex-1 text-base font-semibold text-foreground">{title}</span>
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
