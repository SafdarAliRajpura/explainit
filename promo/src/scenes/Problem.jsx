import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
import { BlurIn, useIsVertical } from '../components';
import { C, FONT } from '../theme';

const JARGON = [
  'Nucleoside-modified mRNA encapsulated in ionizable lipid nanoparticles',
  'undergoes endosomal escape, enabling ribosomal translation of the',
  'prefusion-stabilized spike glycoprotein, which is presented via MHC',
  'class I and II pathways, eliciting humoral and cell-mediated immunity',
  'through germinal-centre B-cell maturation and CD8+ T-cell priming,',
  'while pseudouridine substitution attenuates innate TLR recognition',
  'and enhances translational capacity of the in vitro transcribed RNA.',
];

export const Problem = () => {
  const frame = useCurrentFrame();
  const vertical = useIsVertical();
  const scroll = interpolate(frame, [0, 100], [0, -140]);
  const jargonBlur = interpolate(frame, [20, 70], [0, 7], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const jargonOpacity = interpolate(frame, [0, 10, 20, 75], [0, 0.55, 0.55, 0.18], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const words = 'Some ideas are hard to explain.'.split(' ');

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <AbsoluteFill
        style={{
          justifyContent: 'center',
          padding: vertical ? '0 70px' : '0 160px',
          transform: `translateY(${scroll}px)`,
          filter: `blur(${jargonBlur}px)`,
          opacity: jargonOpacity,
        }}
      >
        {[...JARGON, ...JARGON].map((line, i) => (
          <p key={i} style={{ fontFamily: FONT.sans, fontSize: vertical ? 34 : 38, lineHeight: 1.55, color: C.muted, margin: 0 }}>
            {line}
          </p>
        ))}
      </AbsoluteFill>
      <h1
        style={{
          position: 'relative',
          fontFamily: FONT.serif,
          fontWeight: 500,
          fontSize: vertical ? 104 : 112,
          lineHeight: 1.1,
          color: C.text,
          textAlign: 'center',
          maxWidth: vertical ? 900 : 1500,
          margin: 0,
          textShadow: '0 10px 60px rgba(0,0,0,0.9)',
        }}
      >
        {words.map((w, i) => (
          <BlurIn key={i} delay={14 + i * 5} style={{ marginRight: '0.25em', color: w.startsWith('hard') ? C.accent : C.text, fontStyle: w.startsWith('hard') ? 'italic' : 'normal' }}>
            {w}
          </BlurIn>
        ))}
      </h1>
    </AbsoluteFill>
  );
};
