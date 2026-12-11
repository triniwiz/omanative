import 'react';

declare module 'react' {
  interface CanvasHTMLAttributes<T> {
    /** NativeScript `loaded`: the canvas is in the window and its context can be made. */
    onLoaded?: (event: any) => void;
  }
}
