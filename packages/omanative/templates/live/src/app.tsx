// The DOM React renders into, and MasonKit's elements. Must load first.
import './dom';
import { Application, ContentView, Label, type View } from '@nativescript/core';
import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as nsReact from '@nativescript-community/react';
import * as dominative from 'dominative';
import * as masonkit from '@triniwiz/nativescript-masonkit';
import * as masonkitElements from '@triniwiz/nativescript-masonkit/elements';
import * as masonkitWeb from '@triniwiz/nativescript-masonkit/web';
import * as canvas from '@nativescript/canvas';
import * as canvasSvg from '@nativescript/canvas-svg';
import * as omanative from '@omanative/core';
import * as omanativeReact from '@omanative/core/react';
import { EdgeClient } from '@nativescript/edge-shell/host';

omanative.omarchy.init({ id: '__APP_ID__', name: '__APP_NAME__' });

// The host's lowercase JSX aliases (src/react-dom.ts) live in DOMiNATIVE's scope too. Renderers that
// register the DOM globally (Solid's) get only the class names, as on phones, so `document` stays the document.
const linkedDominative = {
  ...dominative,
  globalRegister(target: any = globalThis) {
    if (!target.window) target.window = target;
    if (!target.document) target.document = dominative.document;
    for (const [name, value] of Object.entries(dominative.scope)) if (/^[A-Z]/.test(name)) target[name] = value;
  },
};

const container = new ContentView();
let rendered = false;

function message(text: string) {
  const label = new Label();
  label.text = text;
  label.textWrap = true;
  label.className = 'p-6 text-muted-foreground';
  container.content = label as unknown as View;
}

const client = new EdgeClient({
  shellKind: 'omarchy',
  storageKey: 'omanative.live',
  // One instance of each, shared with project code: React, the DOM, MasonKit, the theme.
  linked: {
    react: React,
    'react/jsx-runtime': jsxRuntime,
    '@nativescript-community/react': nsReact,
    dominative: linkedDominative,
    '@triniwiz/nativescript-masonkit': masonkit,
    '@triniwiz/nativescript-masonkit/elements': masonkitElements,
    '@triniwiz/nativescript-masonkit/web': masonkitWeb,
    '@nativescript/canvas': canvas,
    '@nativescript/canvas-svg': canvasSvg,
    '@omanative/core': omanative,
    '@omanative/core/react': omanativeReact,
  },
  host: {
    mount(view) {
      rendered = true;
      container.content = view;
    },
    status(status, detail) {
      if (!rendered) message(status === 'connecting' ? `Connecting to ${detail ?? 'the project'}…` : status);
    },
    error(text) {
      if (rendered) console.error(text);
      else message(text);
    },
  },
});

Application.on(Application.launchEvent, () => {
  const link = (globalThis as any).g_getenv('OMANATIVE_LIVE_LINK') || client.lastLink;
  if (link) client.connect(link);
  else message('Start this with `omanative live`.');
});

Application.run({ create: () => container });
