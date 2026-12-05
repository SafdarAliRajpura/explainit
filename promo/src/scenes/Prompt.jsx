import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { BlurIn, useIsVertical } from '../components';
import { C, FONT } from '../theme';
import { f, PROMPT, TOPIC } from '../timeline';

const PILLS = ['⚛️ Quantum Computing', '🧬 How mRNA Vaccines Work', '🧠 Transformer Attention', '🌿 CRISPR Gene Editing'];

export const typedLength = (frame, fps) =>
  Math.max(0, Math.min(TOPIC.length, Math.floor(((frame - f(PROMPT.typeFrom)) / fps) * PROMPT.charsPerSecond)));

export const Prompt = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useIsVertical();
  const typed = TOPIC.slice(0, typedLength(frame, fps));
  const press = f(PROMPT.pressAt);
  const pressed = interpolate(frame, [press - 2, press + 2, press + 8], [1, 0.93, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const flash = interpolate(frame, [press, press + 4, press + 16], [0, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const caretOn = Math.floor(frame / 15) % 2 === 0 || typed.length < TOPIC.length;
  const enter = spring({ frame, fps, config: { damping: 18 } });
  const angle = (frame * 4) % 360;
  const boxWidth = vertical ? 920 : 1180;

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', gap: 56, flexDirection: 'column' }}>
      <div style={{ fontFamily: FONT.serif, fontSize: vertical ? 84 : 92, color: C.text, textAlign: 'center', lineHeight: 1.1, maxWidth: vertical ? 900 : 1400 }}>
        <BlurIn delay={0}>What should we&nbsp;</BlurIn>
        <BlurIn delay={6} style={{ color: C.accent, fontStyle: 'italic' }}>explain?</BlurIn>
      </div>

      {/* Prompt box, with a light travelling round its border like the app */}
      <div
        style={{
          position: 'relative',
          width: boxWidth,
          borderRadius: 32,
          padding: 2,
          overflow: 'hidden',
          transform: `scale(${0.94 + enter * 0.06})`,
          opacity: enter,
          boxShadow: `0 0 ${80 + flash * 120}px rgba(232,163,61,${0.18 + flash * 0.35})`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: '-150%',
            background: `conic-gradient(from ${angle}deg, transparent 0deg, rgba(232,163,61,0.95) 60deg, transparent 140deg, transparent 360deg)`,
          }}
        />
        <div
          style={{
            position: 'relative',
            display: 'flex',
            flexDirection: vertical ? 'column' : 'row',
            gap: 14,
            alignItems: 'stretch',
            background: 'rgba(21,23,26,0.97)',
            borderRadius: 30,
            padding: 16,
          }}
        >
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', padding: '22px 26px', fontFamily: FONT.sans, fontSize: 46, color: typed ? C.text : C.muted }}>
            {typed || 'Type any topic…'}
            {caretOn && <span style={{ display: 'inline-block', width: 4, height: 52, marginLeft: 4, background: C.accent }} />}
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 14,
              background: C.accent,
              color: C.charcoal,
              fontFamily: FONT.sans,
              fontWeight: 500,
              fontSize: 42,
              padding: '26px 44px',
              borderRadius: 22,
              transform: `scale(${pressed})`,
              filter: `brightness(${1 + flash * 0.25})`,
            }}
          >
            Explain It →
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 16, maxWidth: vertical ? 900 : 1300 }}>
        {PILLS.map((pill, i) => {
          const s = spring({ frame: frame - 10 - i * 4, fps, config: { damping: 16 } });
          return (
            <div
              key={pill}
              style={{
                opacity: s,
                transform: `translateY(${(1 - s) * 16}px)`,
                fontFamily: FONT.sans,
                fontSize: 26,
                color: C.muted,
                border: `1px solid ${C.border}`,
                background: 'rgba(21,23,26,0.8)',
                borderRadius: 999,
                padding: '12px 24px',
              }}
            >
              {pill}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
