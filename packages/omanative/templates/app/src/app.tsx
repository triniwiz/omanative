// The DOM React renders into, and MasonKit's elements. Must load first.
import './dom';
import { Application } from '@nativescript/core';
import { startReactApp } from '@nativescript-community/react';
import { omarchy } from '@omanative/core';
import { OverlayProvider } from '@/components/ui/overlay';
import { Toaster } from '@/components/ui/sonner';
import { AppShell } from './components/AppShell';

// One call wires the app into Omarchy: the live theme and font, the window
// (no titlebar, the app id as its Hyprland class) and Ctrl+Q / Ctrl+W.
omarchy.init({ name: '__APP_NAME__' });

function App() {
  return (
    <OverlayProvider>
      <AppShell />
      <Toaster />
    </OverlayProvider>
  );
}

startReactApp({ Application, root: App });
