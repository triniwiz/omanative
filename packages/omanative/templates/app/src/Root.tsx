import { OverlayProvider } from '@/components/ui/overlay';
import { Toaster } from '@/components/ui/sonner';
import { AppShell } from './components/AppShell';

export default function Root() {
  return (
    <OverlayProvider>
      <AppShell />
      <Toaster />
    </OverlayProvider>
  );
}
