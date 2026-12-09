// DOMiNATIVE ships no typings.
declare module 'dominative' {
  export const document: any;
  export const scope: Record<string, any>;
  export function makeView(base: any, options?: any): any;
  export function registerElement(tag: string, ctor: any): void;
  export function aliasTagName(nameHandler: (tag: string) => string): void;
  const dominative: any;
  export default dominative;
}
