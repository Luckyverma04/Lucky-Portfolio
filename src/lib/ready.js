// The hero 3D scene calls markHeroReady() after its first frames are drawn.
// The loader waits briefly for it so the hero canvas is ready when revealed.
export function markHeroReady() {
  if (window.__heroReady) return;
  window.__heroReady = true;
  window.dispatchEvent(new Event("hero-ready"));
}
export const heroReady = () => !!window.__heroReady;
