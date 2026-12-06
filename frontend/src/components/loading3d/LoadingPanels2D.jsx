import { motion } from 'framer-motion';
import { T } from '../../config/motion';

// The 2D version of the loading scene, for devices without (fast) WebGL or with
// reduced motion. Same story: sources are checked, lines are written, panels
// flip to their finished side as they are drawn.

const FACES = [
  'linear-gradient(180deg, #4FA8F0 0 62%, #7CCB7E 62% 100%)',
  'radial-gradient(circle at 50% 65%, rgba(140,255,190,0.5), transparent 55%), #33255E',
  'linear-gradient(180deg, #F6E7C8 0 74%, #F2A33A 74% 100%)',
];
const SOURCES = [
  { key: 'notes', type: 'local_document' },
  { key: 'wikipedia', type: 'wikipedia' },
  { key: 'summary', type: 'scientific_synthesis' },
];
const LINE_WIDTHS = ['78%', '60%', '70%'];

function SourceGlyph({ k }) {
  if (k === 'wikipedia') return <span className="font-fraunces text-lg font-semibold leading-none">W</span>;
  if (k === 'summary') {
    return (
      <svg viewBox="0 0 24 24" className="w-5 h-5 text-accent-ink" fill="currentColor" aria-hidden="true">
        <path d="M10 3c.4 4.2 2.8 6.6 7 7-4.2.4-6.6 2.8-7 7-.4-4.2-2.8-6.6-7-7 4.2-.4 6.6-2.8 7-7zM18 2c.2 1.6 1 2.4 2.6 2.6-1.6.2-2.4 1-2.6 2.6-.2-1.6-1-2.4-2.6-2.6C17 4.4 17.8 3.6 18 2z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
      <rect x="6" y="3.5" width="12" height="17" rx="2" />
      <path d="M9 8.5h6M9 12h6M9 15.5h4" strokeLinecap="round" />
    </svg>
  );
}

export default function LoadingPanels2D({ progress, finishing = false }) {
  const { stage, checking, sourceType, panelsDone } = progress;
  const found = sourceType !== null;
  const chosenType = sourceType === 'fallback' ? 'scientific_synthesis' : sourceType;
  const writing = stage !== 'grounding';

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-4" aria-hidden="true">
      {/* Sources */}
      <div className="flex items-center gap-3 h-12">
        {SOURCES.map((s) => {
          const isChosen = found && chosenType === s.type;
          const isChecking = !found && checking === s.key;
          return (
            <motion.span
              key={s.key}
              animate={{
                opacity: found ? (isChosen ? 1 : 0) : isChecking ? 1 : 0.45,
                scale: isChosen || isChecking ? 1.15 : 1,
                width: found && !isChosen ? 0 : 44,
              }}
              transition={T.base}
              className="h-11 flex items-center justify-center rounded-xl bg-surface-raised border border-accent/60 text-text-primary overflow-hidden"
            >
              <SourceGlyph k={s.key} />
            </motion.span>
          );
        })}
      </div>

      {/* Panels */}
      <motion.div
        className="flex items-center gap-3 sm:gap-4 w-full max-w-md"
        animate={finishing ? { scale: 1.08, opacity: 0.9 } : { scale: 1, opacity: 1 }}
        transition={T.slow}
      >
        {[0, 1, 2].map((i) => {
          const done = finishing || i < panelsDone;
          const drawingNow = stage === 'drawing' && i === panelsDone && !finishing;
          return (
            <div key={i} className="flex-1 aspect-square" style={{ perspective: 800 }}>
              <motion.div
                className="relative w-full h-full"
                style={{ transformStyle: 'preserve-3d' }}
                animate={{ rotateY: done ? 180 : 0, y: drawingNow ? -6 : 0 }}
                transition={{ duration: 0.7, ease: [0.645, 0.045, 0.355, 1] }}
              >
                {/* Blank side, being written */}
                <div
                  className={`absolute inset-0 rounded-lg comic-paper border-2 border-dashed border-[#2A2A30]/60 p-[12%] flex flex-col justify-center gap-[10%] ${drawingNow ? 'ring-2 ring-accent shadow-glow' : ''}`}
                  style={{ backfaceVisibility: 'hidden' }}
                >
                  {LINE_WIDTHS.map((w, j) => (
                    <motion.span
                      key={j}
                      className="block h-[6%] min-h-1 rounded-full bg-[#2A2A30] origin-left rtl:origin-right"
                      style={{ width: w }}
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: writing ? 1 : 0 }}
                      transition={{ ...T.slow, delay: writing ? (i * 3 + j) * 0.18 : 0 }}
                    />
                  ))}
                </div>
                {/* Finished side */}
                <div
                  className="absolute inset-0 rounded-lg border-[3px] border-[#1B1B1F]"
                  style={{ background: FACES[i], transform: 'rotateY(180deg)', backfaceVisibility: 'hidden' }}
                >
                  <span className="absolute top-[8%] start-[8%] w-[45%] h-[14%] bg-[#FFD84D] border-2 border-[#1B1B1F]" />
                  <span className="absolute bottom-[18%] left-1/2 -ml-[17%] w-[34%] h-[40%] rounded-[50%] bg-[#6FD08C] border-2 border-[#1B1B1F]" />
                </div>
              </motion.div>
            </div>
          );
        })}
      </motion.div>
    </div>
  );
}
