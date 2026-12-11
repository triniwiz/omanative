// The browser globals (window, document, fetch, ...) game engines expect. Must load first.
import '@nativescript/canvas-polyfill';
// The DOM React renders into, MasonKit's elements and <canvas>.
import './dom';
import './canvas';
import { omarchy } from '@omanative/core';
import { startApp } from '@omanative/core/react';
import Root from './Root';

// The live Omarchy theme and font, the window (no titlebar, the app id as its
// Hyprland class) and Ctrl+Q / Ctrl+W. The game takes its colors from the theme too.
omarchy.init({ name: '__APP_NAME__' });

startApp(Root, { rootModule: '/src/Root' });
