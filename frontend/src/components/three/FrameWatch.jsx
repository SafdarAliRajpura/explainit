import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';

/**
 * Calls onSlow once if a 3D scene runs below ~28 fps in its first seconds
 * (weak GPU, software rendering), so the page can switch to its 2D version.
 * Goes inside a react-three-fiber <Canvas>.
 */
export default function FrameWatch({ onSlow, disabled = false, minFps = 28 }) {
  const stats = useRef({ frames: 0, start: null, reported: false });
  useFrame((state) => {
    const s = stats.current;
    if (disabled || s.reported) return;
    const t = state.clock.elapsedTime;
    if (t < 0.6) return; // warm-up: textures upload, shaders compile
    if (s.start === null) s.start = t;
    s.frames += 1;
    const span = t - s.start;
    if (span >= 2) {
      s.reported = true;
      if (s.frames / span < minFps) onSlow?.();
    }
  });
  return null;
}
