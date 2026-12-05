// Decides whether the 3D loading scene should run, and preloads its code.
//
// 2D is used when: reduced motion is on, the device reports 4 GB of memory or
// less, data saver is on, or WebGL is missing. If 3D starts but runs slowly,
// the scene itself asks to switch to 2D (see FrameWatch in LoadingScene).
// For testing, ?scene=3d or ?scene=2d in the URL forces one or the other.

function sceneOverride() {
  try {
    return new URLSearchParams(window.location.search).get('scene');
  } catch {
    return null;
  }
}

export const forced3D = () => typeof window !== 'undefined' && sceneOverride() === '3d';

let cached = null;
export function canUse3D() {
  if (typeof window === 'undefined') return false;
  const override = sceneOverride();
  if (override === '2d') return false;
  if (override === '3d') return true;
  if (cached !== null) return cached;

  cached = (() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
    if (navigator.deviceMemory && navigator.deviceMemory <= 4) return false;
    if (navigator.connection?.saveData) return false;
    try {
      const c = document.createElement('canvas');
      return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
    } catch {
      return false;
    }
  })();
  return cached;
}

// Start downloading the 3D code before it is needed (e.g. when the prompt gets focus)
let preloaded = false;
export function preloadLoadingScene() {
  if (preloaded || !canUse3D()) return;
  preloaded = true;
  import('./LoadingScene').catch(() => {
    preloaded = false;
  });
}
