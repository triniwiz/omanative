// The DOM React renders into, and MasonKit's elements. Must load first.
import './dom';
import { Application } from '@nativescript/core';
import { startReactApp } from '@nativescript-community/react';
import { omarchy } from '@omanative/core';
import { OverlayProvider } from '@/components/ui/overlay';
import { Toaster } from '@/components/ui/sonner';
import { Switcher } from './Switcher';

// A utility behaves like Omarchy's own popups: Escape closes it, and so does
// clicking away. `omanative install --bind "SUPER + ALT + W"` puts it on a key.
omarchy.init({ name: '__APP_NAME__', closeOnEscape: true, closeOnBlur: true });

function App() {
  return (
    <OverlayProvider>
      <Switcher />
      <Toaster />
    </OverlayProvider>
  );
}

startReactApp({ Application, root: App });
