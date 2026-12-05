import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useIsVertical } from '../components';
import { C, FONT } from '../theme';
import { f, FEATURES } from '../timeline';

const Wave = () => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', height: 70 }}>
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} style={{ width: 9, borderRadius: 9, background: C.accent, height: 16 + Math.abs(Math.sin(frame / 5 + i * 0.9)) * 52 }} />
      ))}
    </div>
  );
};

const Bubble = () => (
  <div style={{ fontFamily: FONT.sans, fontSize: 24, color: C.text, background: C.charcoal, border: `2px solid ${C.border}`, borderRadius: 18, padding: '14px 20px' }}>
    “Why does this happen?”
  </div>
);

const Quiz = ({ at }) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: 'flex', gap: 16 }}>
      {[0, 1, 2].map((i) => {
        const on = frame >= at + 10 + i * 7;
        return (
          <div key={i} style={{ width: 54, height: 54, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 28, fontFamily: FONT.sans, fontWeight: 600, color: on ? C.green : C.muted, background: on ? 'rgba(52,211,153,0.15)' : C.charcoal, border: `2px solid ${on ? 'rgba(52,211,153,0.5)' : C.border}` }}>
            {on ? '✓' : i + 1}
          </div>
        );
      })}
    </div>
  );
};

const Slides = () => (
  <div style={{ display: 'flex', gap: 10 }}>
    {[0, 1, 2, 3, 4].map((i) => (
      <div key={i} style={{ width: 40, height: 50, borderRadius: 8, background: i === 0 ? C.accent : C.charcoal, border: `2px solid ${i === 0 ? C.accent : C.border}` }} />
    ))}
  </div>
);

const CARDS = [
  { icon: '🎙️', title: 'Voice in 10 languages', sub: 'Native accents', visual: () => <Wave /> },
  { icon: '💬', title: 'Ask the panel', sub: 'An AI tutor on every step', visual: () => <Bubble /> },
  { icon: '🧠', title: '3-question quiz', sub: 'Check what stuck', visual: (at) => <Quiz at={at} /> },
  { icon: '💼', title: 'LinkedIn carousel', sub: 'Share in one click', visual: () => <Slides /> },
];

export const Features = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useIsVertical();
  const cardW = vertical ? 450 : 400;
  const cardH = vertical ? 470 : 440;

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ display: 'grid', gridTemplateColumns: vertical ? `repeat(2, ${cardW}px)` : `repeat(4, ${cardW}px)`, gap: 36 }}>
        {CARDS.map((card, i) => {
          const at = f(FEATURES.cardAt[i]);
          const s = spring({ frame: frame - at, fps, config: { stiffness: 180, damping: 15 } });
          return (
            <div
              key={card.title}
              style={{
                width: cardW,
                height: cardH,
                borderRadius: 36,
                border: `2px solid ${C.border}`,
                background: 'rgba(21,23,26,0.9)',
                boxShadow: '0 30px 90px rgba(0,0,0,0.55)',
                padding: 40,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                opacity: s,
                transform: `translateY(${(1 - s) * 60}px) scale(${0.85 + s * 0.15})`,
              }}
            >
              <div style={{ fontSize: 64 }}>{card.icon}</div>
              <div style={{ minHeight: 80, display: 'flex', alignItems: 'center' }}>{card.visual(at)}</div>
              <div>
                <div style={{ fontFamily: FONT.serif, fontSize: 42, color: C.text, lineHeight: 1.15 }}>{card.title}</div>
                <div style={{ fontFamily: FONT.sans, fontSize: 26, color: C.muted, marginTop: 10 }}>{card.sub}</div>
              </div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
