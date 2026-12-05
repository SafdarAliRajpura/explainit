import { AbsoluteFill, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { useIsVertical } from '../components';
import { C, FONT } from '../theme';
import { COMIC, f } from '../timeline';

const PANELS = ['panels/mrna-1.png', 'panels/mrna-2.png', 'panels/mrna-3.png'];

const Frame = ({ src, size, style }) => (
  <div
    style={{
      position: 'absolute',
      width: size,
      height: size,
      borderRadius: 28,
      overflow: 'hidden',
      boxShadow: '0 40px 120px rgba(0,0,0,0.65), 0 0 0 2px rgba(242,241,237,0.08)',
      ...style,
    }}
  >
    <Img src={staticFile(src)} style={{ width: '100%', height: '100%' }} />
  </div>
);

export const Comic = () => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const vertical = useIsVertical();
  const every = f(COMIC.panelEvery);
  const gridAt = f(COMIC.gridAt);
  const big = vertical ? 900 : 780;
  const small = vertical ? 500 : 540;
  const gap = 40;

  const gridIn = spring({ frame: frame - gridAt, fps, config: { damping: 18 } });
  const singleOpacity = interpolate(frame, [gridAt - 6, gridAt + 4], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  const label = (
    <div
      style={{
        position: 'absolute',
        top: vertical ? 170 : 70,
        width: '100%',
        textAlign: 'center',
        fontFamily: FONT.sans,
        fontWeight: 600,
        fontSize: 26,
        letterSpacing: '0.2em',
        color: C.accent,
        opacity: interpolate(frame, [0, 10], [0, 1], { extrapolateRight: 'clamp' }),
      }}
    >
      HOW MRNA VACCINES WORK · IN 3 PANELS
    </div>
  );

  return (
    <AbsoluteFill>
      {label}
      {/* One panel at a time, each sliding in from the right */}
      <AbsoluteFill style={{ opacity: singleOpacity }}>
        {PANELS.map((src, i) => {
          const start = i * every;
          const enter = spring({ frame: frame - start, fps, config: { damping: 17, mass: 0.9 } });
          const leave = i < PANELS.length - 1 ? spring({ frame: frame - start - every, fps, config: { damping: 17 } }) : 0;
          if (frame < start - 2) return null;
          const x = (1 - enter) * width * 0.75 - leave * width * 0.75;
          const zoom = 1 + interpolate(frame - start, [0, every + 20], [0, 0.04], { extrapolateRight: 'clamp' });
          return (
            <Frame
              key={src}
              src={src}
              size={big}
              style={{
                left: (width - big) / 2,
                top: (height - big) / 2 + (vertical ? 40 : 30),
                transform: `translateX(${x}px) rotate(${(1 - enter) * 6 - leave * 6}deg) scale(${zoom})`,
                opacity: 1 - leave,
              }}
            />
          );
        })}
      </AbsoluteFill>
      {/* Then all three together */}
      {frame >= gridAt - 2 &&
        PANELS.map((src, i) => {
          const s = spring({ frame: frame - gridAt - i * 4, fps, config: { damping: 16 } });
          const left = vertical ? (width - small) / 2 : (width - (3 * small + 2 * gap)) / 2 + i * (small + gap);
          const top = vertical ? (height - (3 * small + 2 * gap)) / 2 + 60 + i * (small + gap) : (height - small) / 2 + 40;
          return (
            <Frame
              key={`grid-${src}`}
              src={src}
              size={small}
              style={{ left, top, opacity: gridIn, transform: `translateY(${(1 - s) * 80}px) scale(${0.9 + s * 0.1})` }}
            />
          );
        })}
    </AbsoluteFill>
  );
};
