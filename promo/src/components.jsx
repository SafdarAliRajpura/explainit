import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { C } from './theme';

export const useIsVertical = () => {
  const { width, height } = useVideoConfig();
  return height > width;
};

// Dark background with slow drifting glows and a faint dot grid, as in the app
export const Backdrop = ({ intensity = 1 }) => {
  const frame = useCurrentFrame();
  const t = frame / 30;
  const blob = (x, y, size, color, speed, phase) => (
    <div
      style={{
        position: 'absolute',
        left: `${x + Math.sin(t * speed + phase) * 6}%`,
        top: `${y + Math.cos(t * speed * 0.8 + phase) * 5}%`,
        width: size,
        height: size,
        borderRadius: '50%',
        // A soft radial gradient looks like a big blur but costs far less to render
        background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
        opacity: intensity,
        transform: 'translate(-50%, -50%)',
      }}
    />
  );
  return (
    <AbsoluteFill style={{ background: C.charcoal, overflow: 'hidden' }}>
      {blob(22, 22, 1300, 'rgba(232,163,61,0.30)', 0.35, 0)}
      {blob(82, 45, 1000, 'rgba(244,63,94,0.14)', 0.28, 2)}
      {blob(50, 95, 1100, 'rgba(99,102,241,0.16)', 0.22, 4)}
      <AbsoluteFill
        style={{
          backgroundImage: 'radial-gradient(rgba(242,241,237,0.07) 1.5px, transparent 1.5px)',
          backgroundSize: '36px 36px',
          maskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 30%, transparent 75%)',
        }}
      />
    </AbsoluteFill>
  );
};

// Fades a scene in and out at its edges
export const SceneFade = ({ durationInFrames, children, fadeIn = 8, fadeOut = 8 }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, fadeIn, durationInFrames - fadeOut, durationInFrames],
    [fadeIn ? 0 : 1, 1, 1, fadeOut ? 0 : 1],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );
  return <AbsoluteFill style={{ opacity }}>{children}</AbsoluteFill>;
};

// Text that sharpens from a blur
export const BlurIn = ({ delay = 0, duration = 18, children, style }) => {
  const frame = useCurrentFrame();
  const p = interpolate(frame - delay, [0, duration], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const eased = 1 - Math.pow(1 - p, 3);
  return (
    <span
      style={{
        display: 'inline-block',
        opacity: eased,
        filter: `blur(${(1 - eased) * 16}px)`,
        transform: `translateY(${(1 - eased) * 14}px)`,
        ...style,
      }}
    >
      {children}
    </span>
  );
};
