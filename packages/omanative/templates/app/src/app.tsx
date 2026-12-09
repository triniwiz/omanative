// The DOM React renders into, and MasonKit's elements. Must load first.
import './dom';
import { omarchy } from '@omanative/core';
import { startApp } from '@omanative/core/react';
import Root from './Root';

// One call wires the app into Omarchy: the live theme and font, the window
// (no titlebar, the app id as its Hyprland class) and Ctrl+Q / Ctrl+W.
omarchy.init({ name: '__APP_NAME__' });

startApp(Root, { rootModule: '/src/Root' });
