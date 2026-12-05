import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { useIsVertical } from '../components';
import { C, FONT } from '../theme';
import { f, PROGRESS, TOPIC } from '../timeline';

const Check = ({ at }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const s = spring({ frame: frame - at, fps, config: { stiffness: 260, damping: 16 } });
  const draw = interpolate(frame - at, [3, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div
      style={{
        width: 52,
        height: 52,
        borderRadius: '50%',
        background: 'rgba(52,211,153,0.15)',
        boxShadow: 'inset 0 0 0 2px rgba(52,211,153,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transform: `scale(${s})`,
      }}
    >
      <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke={C.green} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - draw} />
      </svg>
    </div>
  );
};

const Active = () => {
  const frame = useCurrentFrame();
  const ring = (frame % 30) / 30;
  return (
    <div style={{ position: 'relative', width: 52, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `2px solid ${C.accent}`, transform: `scale(${0.6 + ring * 0.7})`, opacity: 1 - ring }} />
      <div style={{ width: 20, height: 20, borderRadius: '50%', background: C.accent, boxShadow: '0 0 24px rgba(232,163,61,0.9)' }} />
    </div>
  );
};

const Pending = () => (
  <div style={{ width: 52, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
    <div style={{ width: 16, height: 16, borderRadius: '50%', background: C.border }} />
  </div>
);

const dots = (frame) => '.'.repeat(Math.floor(frame / 8) % 4);

export const Progress = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const vertical = useIsVertical();
  const found = f(PROGRESS.wikipediaFound);
  const scriptDone = f(PROGRESS.scriptDone);
  const panelsAt = PROGRESS.panelDone.map(f);
  const panelsDone = panelsAt.filter((t) => frame >= t).length;
  const enter = spring({ frame, fps, config: { damping: 18 } });
  const seconds = Math.floor(frame / fps) + 3;

  const steps = [
    {
      state: frame >= found ? 'done' : 'active',
      at: found,
      label: frame >= found ? 'Found on Wikipedia' : `Searching Wikipedia${dots(frame)}`,
      detail: frame >= found ? 'Wikipedia — mRNA vaccine' : '',
    },
    {
      state: frame >= scriptDone ? 'done' : frame >= found ? 'active' : 'pending',
      at: scriptDone,
      label: frame >= scriptDone ? 'Script written' : `Writing the 3-step script${frame >= found ? dots(frame) : ''}`,
    },
    {
      state: panelsDone === 3 ? 'done' : frame >= scriptDone ? 'active' : 'pending',
      at: panelsAt[2],
      label: panelsDone === 3 ? 'Panels drawn' : `Drawing the panels${frame >= scriptDone ? dots(frame) : ''}`,
      detail: frame >= scriptDone ? `${panelsDone} of 3 ready` : '',
      panels: frame >= scriptDone,
    },
  ];

  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
      <div
        style={{
          width: vertical ? 940 : 1000,
          borderRadius: 40,
          border: `2px solid ${C.border}`,
          background: 'rgba(21,23,26,0.88)',
          boxShadow: '0 40px 120px rgba(0,0,0,0.6)',
          overflow: 'hidden',
          transform: `translateY(${(1 - enter) * 40}px) scale(${0.96 + enter * 0.04})`,
          opacity: enter,
          position: 'relative',
        }}
      >
        <div style={{ position: 'absolute', top: 0, left: '12%', right: '12%', height: 2, background: 'linear-gradient(90deg, transparent, rgba(232,163,61,0.7), transparent)' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '44px 52px 36px', borderBottom: `2px solid ${C.border}` }}>
          <div>
            <div style={{ fontFamily: FONT.sans, fontWeight: 600, fontSize: 22, letterSpacing: '0.2em', color: C.accent }}>MAKING YOUR EXPLAINER</div>
            <div style={{ fontFamily: FONT.serif, fontSize: 52, color: C.text, marginTop: 10 }}>{TOPIC}</div>
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: 26, color: C.muted, border: `2px solid ${C.border}`, background: C.charcoal, borderRadius: 12, padding: '8px 14px' }}>
            0:{String(seconds).padStart(2, '0')}
          </div>
        </div>
        <div style={{ padding: '36px 52px 48px', display: 'flex', flexDirection: 'column', gap: 30 }}>
          {steps.map((step, i) => (
            <div key={i} style={{ display: 'flex', gap: 30, alignItems: 'flex-start' }}>
              {step.state === 'done' ? <Check at={step.at} /> : step.state === 'active' ? <Active /> : <Pending />}
              <div style={{ flex: 1, paddingTop: 4 }}>
                <div style={{ fontFamily: FONT.sans, fontSize: 38, color: step.state === 'pending' ? 'rgba(139,141,147,0.6)' : C.text }}>{step.label}</div>
                {step.detail && <div style={{ fontFamily: FONT.sans, fontSize: 26, color: C.muted, marginTop: 6 }}>{step.detail}</div>}
                {step.panels && (
                  <div style={{ display: 'flex', gap: 18, marginTop: 20 }}>
                    {panelsAt.map((t, p) => {
                      const done = frame >= t;
                      const sweep = ((frame + p * 9) % 40) / 40;
                      return (
                        <div key={p} style={{ position: 'relative', flex: 1, height: 84, borderRadius: 14, border: `2px solid ${C.border}`, background: C.charcoal, overflow: 'hidden' }}>
                          {done ? (
                            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, rgba(52,211,153,0.3), rgba(232,163,61,0.25))', opacity: interpolate(frame - t, [0, 8], [0, 1], { extrapolateRight: 'clamp' }) }} />
                          ) : (
                            <div style={{ position: 'absolute', inset: 0, background: `linear-gradient(100deg, transparent ${sweep * 140 - 40}%, rgba(232,163,61,0.18) ${sweep * 140 - 10}%, transparent ${sweep * 140 + 20}%)` }} />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
