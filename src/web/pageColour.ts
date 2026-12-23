/**
 * The colour of the page behind the app, on the web. Phone browsers paint
 * their own bars with it (the strip behind the clock, the address bar), so
 * it should match the screen that's showing. Elsewhere this does nothing.
 */
export function setPageColour(colour: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
  }
  meta.content = colour;
  document.documentElement.style.backgroundColor = colour;
  document.body.style.backgroundColor = colour;
}
