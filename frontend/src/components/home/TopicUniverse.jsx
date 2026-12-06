import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { canUse3D, forced3D } from '../loading3d/capability';
import { T } from '../../config/motion';
import Reveal from '../ui/Reveal';
import { SectionHeading } from './HomeSections';
import { WORLDS } from './universeData';

const TopicUniverseScene = lazy(() => import('./TopicUniverseScene'));

class SceneBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('3D universe unavailable, using 2D:', error?.message);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function useNarrow() {
  const query = '(max-width: 767px)';
  const [narrow, setNarrow] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return undefined;
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

const Arrow = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={`${className} rtl:-scale-x-100`} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
  </svg>
);

// The open world: its topics, each one starts a comic
function WorldPanel({ world, t, onPick, onClose, onFocusTopic, narrow }) {
  const first = useRef(null);
  useEffect(() => {
    first.current?.focus({ preventScroll: true });
  }, [world.id]);
  return (
    <motion.div
      key={world.id}
      role="dialog"
      aria-label={t(world.key)}
      initial={narrow ? { opacity: 0, y: 40 } : { opacity: 0, x: -30 }}
      animate={narrow ? { opacity: 1, y: 0 } : { opacity: 1, x: 0 }}
      exit={narrow ? { opacity: 0, y: 30, transition: T.exit } : { opacity: 0, x: -20, transition: T.exit }}
      transition={{ ...T.slow, delay: 0.15 }}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      className={`absolute z-20 ${
        narrow ? 'inset-x-3 bottom-3' : 'start-6 inset-y-0 my-auto h-fit w-[340px]'
      } rounded-3xl border border-white/10 bg-[#0D0F15]/80 backdrop-blur-xl p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)]`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: world.color, boxShadow: `0 0 14px ${world.color}` }} aria-hidden="true" />
          <h3 className="font-fraunces text-2xl text-text-primary truncate">{t(world.key)}</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('universeClose')}
          title={t('universeClose')}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 text-text-muted hover:text-text-primary hover:border-white/30 transition-colors cursor-pointer"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-4 w-4" aria-hidden="true"><path strokeLinecap="round" d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <p className="mt-1 mb-4 text-sm text-text-muted">{t('universePick')}</p>
      <ul className="flex flex-col gap-2">
        {world.topics.map((topic, k) => (
          <li key={topic}>
            <button
              ref={k === 0 ? first : undefined}
              type="button"
              onClick={() => onPick(topic)}
              onPointerEnter={() => onFocusTopic(k)}
              onPointerLeave={() => onFocusTopic(null)}
              onFocus={() => onFocusTopic(k)}
              onBlur={() => onFocusTopic(null)}
              className="group w-full flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.07] px-3.5 py-3 text-start transition-colors cursor-pointer"
              style={{ '--world': world.color }}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold" style={{ borderColor: `${world.color}66`, color: world.color, background: `${world.color}14` }} aria-hidden="true">
                0{k + 1}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-semibold text-text-primary truncate">{topic}</span>
                <span className="block text-xs text-text-muted group-hover:text-[var(--world)] transition-colors">{t('universeMake')}</span>
              </span>
              <span className="text-text-muted group-hover:text-[var(--world)] group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5 transition-all">
                <Arrow />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

// Without 3D: the same worlds as glowing cards around a core
function FlatUniverse({ t, onPick }) {
  return (
    <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4 sm:p-6">
      {WORLDS.map((w) => (
        <div key={w.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="mb-3 flex items-center gap-2.5">
            <span className="h-7 w-7 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #fff8, ${w.color} 45%, #0008)`, boxShadow: `0 0 18px ${w.color}66` }} aria-hidden="true" />
            <h3 className="font-semibold text-text-primary">{t(w.key)}</h3>
          </div>
          <ul className="flex flex-col gap-1.5">
            {w.topics.map((topic) => (
              <li key={topic}>
                <button type="button" onClick={() => onPick(topic)} className="group w-full flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-start text-sm text-text-muted hover:text-text-primary hover:bg-white/[0.06] transition-colors cursor-pointer">
                  <span className="truncate">{topic}</span>
                  <Arrow className="h-3.5 w-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

/**
 * "A universe of topics": an interactive 3D solar system of subjects. Spin it,
 * open a world, and pick one of its topics to start a comic straight away.
 * The stage is always dark (deep space), in both themes.
 */
export default function TopicUniverse({ t, onPick }) {
  const [use3D, setUse3D] = useState(false);
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [focusTopic, setFocusTopic] = useState(null);
  const [inView, setInView] = useState(false);
  const [touched, setTouched] = useState(false);
  const stageRef = useRef(null);
  const labelRefs = useRef([]);
  const narrow = useNarrow();

  // decide after first paint; the 3D code only downloads near the section
  useEffect(() => {
    const id = setTimeout(() => setUse3D(canUse3D()), 200);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !('IntersectionObserver' in window)) {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: '300px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const open = useCallback((i) => {
    setTouched(true);
    setFocusTopic(null);
    setSelected(i);
  }, []);
  const close = useCallback(() => setSelected(null), []);

  useEffect(() => {
    document.body.style.cursor = hovered !== null && selected === null ? 'pointer' : '';
    return () => { document.body.style.cursor = ''; };
  }, [hovered, selected]);

  const world = selected !== null ? WORLDS[selected] : null;
  const flat = <FlatUniverse t={t} onPick={onPick} />;

  return (
    <section aria-labelledby="explore-title" id="explore" className="w-full scroll-mt-24">
      <SectionHeading id="explore-title" title={t('universeTitle')} sub={t('universeSub')} />

      <Reveal>
        <div
          data-theme="dark"
          ref={stageRef}
          className={`relative w-full overflow-hidden rounded-[2rem] border border-white/10 shadow-[0_40px_120px_-40px_rgba(232,163,61,0.35)] ${
            use3D ? 'h-[560px] sm:h-[620px] lg:h-[660px]' : ''
          }`}
          style={{ background: 'radial-gradient(120% 90% at 50% 40%, #151827 0%, #0A0B12 55%, #050609 100%)' }}
          onPointerDown={() => setTouched(true)}
        >
          {/* nebula wash */}
          <div
            className="pointer-events-none absolute inset-0 opacity-70"
            style={{ background: 'radial-gradient(40% 35% at 25% 30%, rgba(139,92,246,0.18), transparent 70%), radial-gradient(45% 40% at 78% 70%, rgba(56,189,248,0.12), transparent 70%)' }}
            aria-hidden="true"
          />

          {use3D ? (
            <SceneBoundary fallback={flat}>
              <Suspense fallback={<div className="absolute inset-0 flex items-center justify-center"><span className="h-24 w-24 rounded-full bg-accent/30 blur-2xl animate-pulse" /></div>}>
                <motion.div className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}>
                  <TopicUniverseScene
                    active={inView}
                    selected={selected}
                    hovered={hovered}
                    focusTopic={focusTopic}
                    onHover={setHovered}
                    onPick={open}
                    onBackground={close}
                    labelRefs={labelRefs}
                    layout={narrow ? 'bottom' : document.documentElement.dir === 'rtl' ? 'side-rtl' : 'side'}
                    onSlow={() => setUse3D(false)}
                    watch={!forced3D()}
                  />
                </motion.div>
              </Suspense>

              {/* planet labels, moved by the scene every frame */}
              <div className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${selected !== null ? 'opacity-0' : 'opacity-100'}`}>
                {WORLDS.map((w, i) => (
                  <button
                    key={w.id}
                    ref={(el) => { labelRefs.current[i] = el; }}
                    type="button"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={() => open(i)}
                    onPointerEnter={() => setHovered(i)}
                    onPointerLeave={() => setHovered(null)}
                    className={`absolute left-0 top-0 mb-1 flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] sm:text-xs font-semibold backdrop-blur-md transition-[background-color,border-color,color] duration-300 cursor-pointer ${
                      selected === null ? 'pointer-events-auto' : ''
                    } ${hovered === i ? 'bg-white/15 border-white/30 text-white' : 'bg-black/35 border-white/10 text-white/80'}`}
                    style={{ visibility: 'hidden' }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ background: w.color, boxShadow: `0 0 8px ${w.color}` }} />
                    {t(w.key)}
                  </button>
                ))}
              </div>

              <AnimatePresence>
                {world && <WorldPanel world={world} t={t} onPick={onPick} onClose={close} onFocusTopic={setFocusTopic} narrow={narrow} />}
              </AnimatePresence>

              {/* hint */}
              <AnimatePresence>
                {!touched && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: 1.2, ...T.slow } }}
                    exit={{ opacity: 0, transition: T.exit }}
                    className="pointer-events-none absolute bottom-5 inset-x-0 mx-auto w-fit flex items-center gap-2 rounded-full border border-white/10 bg-black/40 px-4 py-2 text-xs font-medium text-white/80 backdrop-blur-md"
                  >
                    <motion.svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className="h-4 w-4" animate={{ x: [-4, 4, -4] }} transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }} aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10.05 4.575a1.575 1.575 0 10-3.15 0v3m3.15-3v-1.5a1.575 1.575 0 013.15 0v1.5m-3.15 0l.075 5.925m3.075.75V4.575m0 0a1.575 1.575 0 013.15 0V15M6.9 7.575a1.575 1.575 0 10-3.15 0v8.175a6.75 6.75 0 006.75 6.75h2.018a5.25 5.25 0 003.712-1.538l1.732-1.732a5.25 5.25 0 001.538-3.712l.003-2.024a.668.668 0 01.198-.471 1.575 1.575 0 10-2.228-2.228 3.818 3.818 0 00-1.12 2.687M6.9 7.575V12m6.27 4.318A4.49 4.49 0 0116.35 15m.002 0h-.002" />
                    </motion.svg>
                    {t('universeHint')}
                  </motion.div>
                )}
              </AnimatePresence>
            </SceneBoundary>
          ) : (
            flat
          )}
        </div>
      </Reveal>

      {/* subjects as buttons: quick access, and the keyboard way in */}
      {use3D && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2" role="group" aria-label={t('universeSubjects')}>
          {WORLDS.map((w, i) => (
            <button
              key={w.id}
              type="button"
              onClick={() => (selected === i ? close() : open(i))}
              onPointerEnter={() => setHovered(i)}
              onPointerLeave={() => setHovered(null)}
              aria-pressed={selected === i}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                selected === i ? 'border-accent/70 bg-accent/10 text-text-primary' : 'border-border-dark bg-surface/70 text-text-muted hover:text-text-primary hover:border-text-muted'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: w.color, boxShadow: `0 0 8px ${w.color}` }} aria-hidden="true" />
              {t(w.key)}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
