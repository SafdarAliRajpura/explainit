import { useEffect, useState, lazy, Suspense, Component } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { T } from '../config/motion';
import { useLanguage } from '../hooks/useLanguage';
import { canUse3D, forced3D } from './loading3d/capability';
import LoadingPanels2D from './loading3d/LoadingPanels2D';

// three.js only downloads when the 3D scene is actually shown
const LoadingScene = lazy(() => import('./loading3d/LoadingScene'));

// If WebGL fails to start, fall back to the 2D version instead of breaking the screen
class SceneBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('3D loading scene unavailable, using 2D:', error?.message);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function LoadingVisual({ progress, finishing }) {
  const [use3D, setUse3D] = useState(canUse3D);
  const flat = <LoadingPanels2D progress={progress} finishing={finishing} />;
  return (
    <div className="relative w-full max-w-xl mx-auto aspect-[4/3]">
      {/* Soft light behind the panels (a gradient, not a blur: cheaper on weak GPUs) */}
      <div
        className="absolute inset-0 rounded-[40%]"
        style={{ background: 'radial-gradient(closest-side, rgba(232,163,61,0.16), transparent)' }}
        aria-hidden="true"
      />
      {use3D ? (
        <SceneBoundary fallback={flat}>
          <Suspense fallback={flat}>
            <motion.div className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={T.slow}>
              <LoadingScene
                progress={progress}
                finishing={finishing}
                onSlow={() => setUse3D(false)}
                watchFrameRate={!forced3D()}
              />
            </motion.div>
          </Suspense>
        </SceneBoundary>
      ) : (
        flat
      )}
    </div>
  );
}

const VERIFIED = new Set(['local_document', 'wikipedia']);

const CHECKING_KEYS = {
  notes: 'progressCheckingNotes',
  wikipedia: 'progressCheckingWikipedia',
  summary: 'progressCheckingSummary',
};

const SOURCE_KEYS = {
  local_document: 'progressSourceNotes',
  wikipedia: 'progressSourceWikipedia',
  scientific_synthesis: 'progressSourceSummary',
};

function useElapsedSeconds() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(id);
  }, []);
  return seconds;
}

function StepIcon({ state, reduceMotion }) {
  if (state === 'done') {
    return (
      <motion.span
        initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={T.pop}
        className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-400/40"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="h-3.5 w-3.5" aria-hidden="true">
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={reduceMotion ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ ...T.base, delay: 0.1 }}
          />
        </svg>
      </motion.span>
    );
  }
  if (state === 'warn') {
    return (
      <motion.span
        initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/15 text-accent-ink ring-1 ring-accent/40 text-xs font-bold"
        aria-hidden="true"
      >
        !
      </motion.span>
    );
  }
  if (state === 'active') {
    return (
      <span className="relative flex h-6 w-6 items-center justify-center" aria-hidden="true">
        {!reduceMotion && <span className="absolute inset-0 rounded-full border border-accent/50 animate-ping" />}
        <span className="h-2.5 w-2.5 rounded-full bg-accent shadow-[0_0_12px_rgba(232,163,61,0.9)]" />
      </span>
    );
  }
  return (
    <span className="flex h-6 w-6 items-center justify-center" aria-hidden="true">
      <span className="h-2 w-2 rounded-full bg-border-dark" />
    </span>
  );
}

export default function GenerationProgress({ progress, topic, onOpenTour, finishing = false }) {
  const { t } = useLanguage();
  const reduceMotion = useReducedMotion();
  const seconds = useElapsedSeconds();
  const { stage, checking, sourceType, sourceLabel, panelsDone, panelsTotal } = progress;

  const sourceDone = sourceType !== null;
  const scriptDone = stage === 'drawing';
  const panelsFinished = panelsDone >= panelsTotal;

  const steps = [
    {
      id: 'source',
      state: sourceDone ? (VERIFIED.has(sourceType) ? 'done' : 'warn') : 'active',
      label: sourceDone
        ? t(SOURCE_KEYS[sourceType] || 'progressSourceNone')
        : t(CHECKING_KEYS[checking] || 'progressFindingSources'),
      detail: sourceDone && sourceType === 'wikipedia' ? sourceLabel : '',
    },
    {
      id: 'script',
      state: scriptDone ? 'done' : stage === 'script' ? 'active' : 'pending',
      label: t(scriptDone ? 'progressScriptDone' : 'progressWritingScript'),
    },
    {
      id: 'panels',
      state: panelsFinished ? 'done' : stage === 'drawing' ? 'active' : 'pending',
      label: t(panelsFinished ? 'progressPanelsDone' : 'progressDrawing'),
      detail: stage === 'drawing' ? t('progressPanelsCount', { done: panelsDone, total: panelsTotal }) : '',
      panels: true,
    },
  ];

  const activeStep = steps.find((s) => s.state === 'active');
  const elapsed = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  return (
    <motion.div
      key="loading"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={T.slow}
      className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-12 items-center"
    >
      <LoadingVisual progress={progress} finishing={finishing} />

      <div className="w-full max-w-lg mx-auto lg:mx-0">
      <div className="relative overflow-hidden rounded-2xl border border-border-dark bg-surface/80 backdrop-blur-md shadow-2xl">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent" />

        {/* Header: what is being made, and for how long */}
        <div className="flex items-start justify-between gap-4 border-b border-border-dark px-6 py-5">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.2em] text-accent-ink font-semibold">{t('progressHeading')}</p>
            <p className="mt-1 truncate font-fraunces text-xl text-text-primary">{topic}</p>
          </div>
          <span className="shrink-0 rounded-md border border-border-dark bg-charcoal px-2 py-1 font-mono text-xs tabular-nums text-text-muted" aria-hidden="true">
            {elapsed}
          </span>
        </div>

        {/* Steps */}
        <ol className="px-6 py-5 space-y-1">
          {steps.map((step, idx) => (
            <li key={step.id} className="relative flex gap-4 py-2.5">
              {idx < steps.length - 1 && (
                <span className="absolute start-3 top-10 bottom-[-6px] w-px -translate-x-1/2 rtl:translate-x-1/2 bg-border-dark overflow-hidden" aria-hidden="true">
                  <motion.span
                    className="block w-full bg-gradient-to-b from-emerald-400/70 to-accent/70"
                    initial={false}
                    animate={{ height: step.state === 'done' || step.state === 'warn' ? '100%' : '0%' }}
                    transition={{ duration: reduceMotion ? 0 : 0.6, ease: 'easeOut' }}
                  />
                </span>
              )}
              <StepIcon state={step.state} reduceMotion={reduceMotion} />
              <div className="min-w-0 flex-1 pt-0.5">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.p
                    key={step.label}
                    initial={reduceMotion ? false : { opacity: 0, y: 6, filter: 'blur(3px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={reduceMotion ? undefined : { opacity: 0, y: -6, filter: 'blur(3px)' }}
                    transition={T.base}
                    className={`text-sm md:text-base ${
                      step.state === 'pending' ? 'text-text-muted/60' : step.state === 'warn' ? 'text-accent-ink' : 'text-text-primary'
                    }`}
                  >
                    {step.label}
                    {step.state === 'active' && !reduceMotion && <span className="loading-dots" aria-hidden="true" />}
                  </motion.p>
                </AnimatePresence>
                {step.detail && <p className="mt-0.5 truncate text-xs text-text-muted">{step.detail}</p>}
                {step.panels && stage === 'drawing' && (
                  <div className="mt-2.5 flex gap-2" aria-hidden="true">
                    {Array.from({ length: panelsTotal }, (_, i) => (
                      <div key={i} className="relative h-10 flex-1 overflow-hidden rounded-md border border-border-dark bg-charcoal">
                        {i < panelsDone ? (
                          <motion.div
                            initial={reduceMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="absolute inset-0 bg-gradient-to-br from-emerald-400/25 to-accent/20"
                          />
                        ) : (
                          !reduceMotion && <div className="absolute inset-0 shimmer" />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </div>

      {/* Something to watch during the wait */}
      {onOpenTour && (
        <motion.button
          type="button"
          onClick={onOpenTour}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...T.base, delay: 1.2 }}
          className="group mt-4 flex w-full items-center gap-4 rounded-2xl border border-border-dark bg-surface/60 hover:bg-surface hover:border-accent/50 p-2 pe-4 text-start transition-colors cursor-pointer"
        >
          <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded-lg border border-border-dark">
            <img src="/tour/poster.jpg" alt="" className="h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/30">
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-accent-ink rtl:-scale-x-100" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
            </span>
          </span>
          <span className="text-sm text-text-muted group-hover:text-text-primary transition-colors">{t('tourWhileWaiting')}</span>
        </motion.button>
      )}

      </div>

      {/* One polite announcement per step change, for screen readers */}
      <p className="sr-only" role="status" aria-live="polite">
        {activeStep ? activeStep.label : t('progressPanelsDone')}
      </p>
    </motion.div>
  );
}
