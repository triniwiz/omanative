import { makeView, registerElement, scope } from 'dominative';
import { Canvas } from '@nativescript/canvas';

// <canvas> (WebGL, WebGL2, WebGPU, 2D) is a regular view: it sits in MasonKit layouts and takes Tailwind classes.
delete (scope as any).canvas;
registerElement('canvas', makeView(Canvas, {}));
