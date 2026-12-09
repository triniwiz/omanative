// The DOM React renders into, and MasonKit's elements. Must load first.
import './dom';
import { Application } from '@nativescript/core';
import { startReactApp } from '@nativescript-community/react';
import { omarchy } from '@omanative/core';
import { OverlayProvider } from '@/components/ui/overlay';
import { Toaster } from '@/components/ui/sonner';
import { AppShell } from './components/AppShell';

omarchy.init({ name: 'Omarchy Hub' });

function App() {
  return (
    <OverlayProvider>
      <AppShell />
      <Toaster />
    </OverlayProvider>
  );
}

startReactApp({ Application, root: App });
