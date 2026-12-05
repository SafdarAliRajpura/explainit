import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BlurIn, useIsVertical } from '../components';
import { C, FONT } from '../theme';

export const End = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useIsVertical();
  const pill = spring({ frame: frame - 40, fps, config: { damping: 16 } });
  const glow = interpolate(frame, [0, 30], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', flexDirection: 'column', gap: 36 }}>
      <AbsoluteFill style={{ background: `radial-gradient(circle at 50% 45%, rgba(232,163,61,${0.22 * glow}) 0%, transparent 50%)` }} />
      <div style={{ fontFamily: FONT.serif, fontWeight: 500, fontSize: vertical ? 170 : 190, color: C.text, letterSpacing: '0.01em' }}>
        {'ExplainIT'.split('').map((ch, i) => (
          <BlurIn key={i} delay={i * 2} duration={16} style={{ color: i >= 7 ? C.accent : C.text }}>
            {ch}
          </BlurIn>
        ))}
      </div>
      <div style={{ fontFamily: FONT.serif, fontStyle: 'italic', fontSize: vertical ? 64 : 64, color: C.muted }}>
        <BlurIn delay={22}>Any idea. Three panels.</BlurIn>
      </div>
      <div
        style={{
          marginTop: 20,
          fontFamily: FONT.sans,
          fontSize: 30,
          color: C.text,
          border: `2px solid ${C.border}`,
          background: 'rgba(21,23,26,0.9)',
          borderRadius: 999,
          padding: '16px 34px',
          opacity: pill,
          transform: `translateY(${(1 - pill) * 20}px)`,
        }}
      >
        github.com/SafdarAliRajpura/explainit
      </div>
      <div style={{ position: 'absolute', bottom: vertical ? 90 : 46, fontFamily: FONT.sans, fontSize: 20, color: 'rgba(139,141,147,0.75)', opacity: pill, textAlign: 'center', padding: '0 40px' }}>
        Music: “Inspired” by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0
      </div>
    </AbsoluteFill>
  );
};
