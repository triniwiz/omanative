// The DOM React renders into, and MasonKit's elements. Must load first.
import './dom';
import { Application } from '@nativescript/core';
import { startReactApp } from '@nativescript-community/react';
import { omarchy } from '@omanative/core';
import { OverlayProvider } from '@/components/ui/overlay';
import { Toaster } from '@/components/ui/sonner';
import { Studio } from './studio/Studio';

// Theme Studio: design an Omarchy theme against a live preview (this window
// repaints with the draft as you edit), then apply it to the whole desktop.
omarchy.init({ name: 'Theme Studio' });

function App() {
  return (
    <OverlayProvider>
      <Studio />
      <Toaster />
    </OverlayProvider>
  );
}

startReactApp({ Application, root: App });
