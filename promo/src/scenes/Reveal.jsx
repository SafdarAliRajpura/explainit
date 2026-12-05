import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { BlurIn, useIsVertical } from '../components';
import { C, FONT } from '../theme';

export const Reveal = () => {
  const frame = useCurrentFrame();
  const vertical = useIsVertical();
  const glow = interpolate(frame, [0, 8, 45], [0, 1, 0.6], { extrapolateRight: 'clamp' });
  const scale = interpolate(frame, [0, 45], [1.12, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 50%, rgba(232,163,61,${0.35 * glow}) 0%, rgba(232,163,61,0) 55%)` }} />
      <div style={{ fontFamily: FONT.serif, fontSize: vertical ? 220 : 260, color: C.text, transform: `scale(${scale})`, letterSpacing: '-0.02em' }}>
        <BlurIn duration={14}>Seconds.</BlurIn>
      </div>
    </AbsoluteFill>
  );
};
