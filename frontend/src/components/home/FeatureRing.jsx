import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useTransform } from 'framer-motion';
import { useLanguage } from '../../hooks/useLanguage';
import { SectionHeading, TourButton } from './HomeSections';
import { FEATURE_ICONS } from './homeIcons';

/*
 * "Everything you need" as a 3D ring of six cards that turns in space.
 * Drag or swipe it, use the arrows, the dots or the arrow keys, or click a side
 * card to bring it round. It turns by itself every few seconds unless the
 * visitor is using it. The card at the front plays a tiny demo of its feature.
 * Plain DOM with CSS 3D, so every word stays sharp and translated.
 */

const ITEMS = [
  ['narration', 'featNarrationTitle', 'featNarrationBody'],
  ['lang', 'featLangTitle', 'featLangBody'],
  ['tutor', 'featTutorTitle', 'featTutorBody'],
  ['quiz', 'featQuizTitle', 'featQuizBody'],
  ['share', 'featShareTitle', 'featShareBody'],
  ['notes', 'featNotesTitle', 'featNotesBody'],
];
const N = ITEMS.length;
const STEP = 360 / N;
const AUTO_MS = 4200;
const mod = (n, m) => ((n % m) + m) % m;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// ── Mini demos (decorative) ─────────────────────────────────────────────────
const loop = (on, duration, extra = {}) => (on ? { duration, repeat: Infinity, ease: 'easeInOut', ...extra } : { duration: 0.3 });

function NarrationDemo({ on }) {
  const bars = [0.5, 0.8, 0.35, 1, 0.6, 0.9, 0.4, 0.75, 0.55, 0.95, 0.45, 0.7];
  return (
    <div className="flex items-center gap-3">
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-on-accent shadow-glow">
        <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 ms-0.5 rtl:-scale-x-100"><path d="M8 5.5v13l11-6.5z" /></svg>
      </span>
      <div className="flex h-10 items-center gap-[3px]">
        {bars.map((h, i) => (
          <motion.span
            key={i}
            className="w-[4px] rounded-full bg-accent/80"
            style={{ height: 40, originY: 0.5 }}
            animate={on ? { scaleY: [h * 0.3, h, h * 0.45, h * 0.85] } : { scaleY: h * 0.5 }}
            transition={loop(on, 1.1 + (i % 4) * 0.18, { repeatType: 'mirror', delay: i * 0.05 })}
          />
        ))}
      </div>
      <span className="rounded-md border border-border-dark px-1.5 py-0.5 text-[10px] font-semibold text-text-muted">1x</span>
    </div>
  );
}

const HELLOS = ['Hello', 'Hola', 'नमस्ते', 'مرحبا', 'Bonjour', '你好', 'Olá', 'こんにちは'];
function LangDemo({ on }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on) return undefined;
    const id = setInterval(() => setI((n) => (n + 1) % HELLOS.length), 1100);
    return () => clearInterval(id);
  }, [on]);
  return (
    <div className="relative flex items-center gap-3">
      <span className="rounded-xl border border-border-dark bg-surface px-2 py-1 text-[10px] font-bold text-text-muted">A → 文</span>
      <div className="relative h-10 w-32 overflow-hidden rounded-xl border border-accent/40 bg-accent/10">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={i}
            className="absolute inset-0 flex items-center justify-center font-fraunces text-lg text-text-primary"
            initial={{ y: 30, opacity: 0, rotateX: -70 }}
            animate={{ y: 0, opacity: 1, rotateX: 0 }}
            exit={{ y: -30, opacity: 0, rotateX: 70 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          >
            {HELLOS[i]}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}

function TutorDemo({ on }) {
  return (
    <div className="flex w-44 flex-col gap-1.5">
      <motion.span
        className="self-end rounded-2xl rounded-ee-sm bg-accent px-3 py-1.5 text-[11px] font-semibold text-on-accent"
        animate={on ? { opacity: [0, 1, 1, 1, 0], y: [8, 0, 0, 0, 0] } : { opacity: 1, y: 0 }}
        transition={loop(on, 4.2, { times: [0, 0.1, 0.5, 0.9, 1] })}
      >
        Why?
      </motion.span>
      <motion.span
        className="flex w-fit items-center gap-1 self-start rounded-2xl rounded-es-sm border border-border-dark bg-surface px-3 py-2"
        animate={on ? { opacity: [0, 0, 1, 1, 0] } : { opacity: 1 }}
        transition={loop(on, 4.2, { times: [0, 0.15, 0.25, 0.9, 1] })}
      >
        {[0, 1, 2].map((d) => (
          <motion.span
            key={d}
            className="h-1.5 w-1.5 rounded-full bg-text-muted"
            animate={on ? { y: [0, -3, 0] } : { y: 0 }}
            transition={loop(on, 0.8, { delay: d * 0.15 })}
          />
        ))}
      </motion.span>
      <motion.span
        className="flex flex-col gap-1 self-start rounded-2xl rounded-es-sm border border-border-dark bg-surface px-3 py-2"
        animate={on ? { opacity: [0, 0, 1, 1, 0], width: [40, 40, 150, 150, 150] } : { opacity: 1, width: 150 }}
        transition={loop(on, 4.2, { times: [0, 0.45, 0.55, 0.9, 1] })}
      >
        <span className="h-1.5 w-full rounded-full bg-text-muted/50" />
        <span className="h-1.5 w-3/4 rounded-full bg-text-muted/50" />
      </motion.span>
    </div>
  );
}

function QuizDemo({ on }) {
  return (
    <div className="flex w-44 flex-col gap-1.5">
      {[0, 1, 2].map((k) => {
        const right = k === 1;
        return (
          <motion.span
            key={k}
            className="flex h-7 items-center justify-between rounded-lg border px-2.5"
            animate={
              on && right
                ? { borderColor: ['rgba(120,120,120,0.35)', 'rgba(120,120,120,0.35)', 'rgba(70,167,88,0.9)', 'rgba(70,167,88,0.9)'], backgroundColor: ['rgba(70,167,88,0)', 'rgba(70,167,88,0)', 'rgba(70,167,88,0.18)', 'rgba(70,167,88,0.18)'] }
                : { borderColor: right ? 'rgba(70,167,88,0.9)' : 'rgba(120,120,120,0.35)', backgroundColor: right ? 'rgba(70,167,88,0.18)' : 'rgba(70,167,88,0)' }
            }
            transition={loop(on && right, 2.8, { times: [0, 0.4, 0.5, 1] })}
          >
            <span className={`h-1.5 rounded-full bg-text-muted/60 ${k === 0 ? 'w-16' : k === 1 ? 'w-20' : 'w-12'}`} />
            {right && (
              <motion.svg
                viewBox="0 0 24 24"
                className="h-4 w-4 text-green-500"
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
                animate={on ? { scale: [0, 0, 1.3, 1], opacity: [0, 0, 1, 1] } : { scale: 1, opacity: 1 }}
                transition={loop(on, 2.8, { times: [0, 0.45, 0.55, 0.65] })}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 12.5l4.5 4.5L19 7" />
              </motion.svg>
            )}
          </motion.span>
        );
      })}
    </div>
  );
}

function ShareDemo({ on }) {
  return (
    <div className="relative h-20 w-40">
      {[-1, 0, 1].map((k) => (
        <motion.span
          key={k}
          className="absolute left-1/2 top-1 h-[72px] w-14 -ms-7 rounded-lg border-2 border-[#1B1B1F] bg-[#FBF3E1] shadow-raised"
          style={{ originY: 1, zIndex: k === 0 ? 2 : 1 }}
          animate={on ? { rotate: [0, k * 16, k * 16, 0], x: [0, k * 34, k * 34, 0] } : { rotate: k * 16, x: k * 34 }}
          transition={loop(on, 3.2, { times: [0, 0.3, 0.75, 1] })}
        >
          <span className="absolute inset-1.5 bottom-4 rounded-sm" style={{ background: ['#7CCB7E', '#E8A33D', '#8AB4F8'][k + 1] }} />
          <span className="absolute bottom-1.5 left-1.5 right-3 h-1 rounded-full bg-[#1B1B1F]/40" />
        </motion.span>
      ))}
    </div>
  );
}

function NotesDemo({ on }) {
  return (
    <div className="flex w-44 flex-col items-center gap-2">
      <motion.span
        className="relative flex h-11 w-9 items-start justify-end rounded-md border border-border-dark bg-surface"
        animate={on ? { y: [-26, 0, 0, 0], opacity: [0, 1, 1, 0], rotate: [-12, 0, 0, 0] } : { y: 0, opacity: 1 }}
        transition={loop(on, 3, { times: [0, 0.25, 0.8, 1], ease: 'easeOut' })}
      >
        <span className="h-3 w-3 rounded-bl-md border-b border-s border-border-dark bg-surface-raised" />
        <span className="absolute bottom-2 left-1.5 right-1.5 flex flex-col gap-1">
          <span className="h-0.5 rounded bg-text-muted/60" />
          <span className="h-0.5 w-2/3 rounded bg-text-muted/60" />
        </span>
      </motion.span>
      <span className="h-1.5 w-full overflow-hidden rounded-full bg-border-dark">
        <motion.span
          className="block h-full rounded-full bg-accent"
          style={{ originX: 0 }}
          animate={on ? { scaleX: [0, 0, 1, 1] } : { scaleX: 1 }}
          transition={loop(on, 3, { times: [0, 0.25, 0.8, 1] })}
        />
      </span>
    </div>
  );
}

const DEMOS = { narration: NarrationDemo, lang: LangDemo, tutor: TutorDemo, quiz: QuizDemo, share: ShareDemo, notes: NotesDemo };

// ── One card on the ring ─────────────────────────────────────────────────────
function RingCard({ index, angle, rotation, radius, front, item, t, onPick }) {
  const [key, titleKey, bodyKey] = item;
  const Demo = DEMOS[key];
  // how far this card is turned away from the viewer (0 = facing, 1 = behind)
  const away = useTransform(rotation, (r) => {
    const a = mod(angle + r + 180, 360) - 180;
    return Math.abs(a) / 180;
  });
  const opacity = useTransform(away, [0, 0.4, 0.75, 1], [1, 0.62, 0.18, 0.06]);
  const filter = useTransform(away, [0, 0.4, 1], ['saturate(1) blur(0px)', 'saturate(0.6) blur(0.5px)', 'saturate(0.3) blur(2px)']);

  return (
    <div
      className="absolute left-1/2 top-1/2"
      style={{
        width: 'var(--card-w)',
        height: 'var(--card-h)',
        marginLeft: 'calc(var(--card-w) / -2)',
        marginTop: 'calc(var(--card-h) / -2)',
        transform: `rotateY(${angle}deg) translateZ(${radius}px)`,
        backfaceVisibility: 'hidden',
      }}
    >
      <motion.div
        style={{ opacity, filter }}
        onClick={() => !front && onPick(index)}
        className={`relative h-full w-full overflow-hidden rounded-3xl border bg-surface text-start transition-[border-color,box-shadow] duration-500 ${
          front ? 'border-accent/60 shadow-[0_30px_80px_-20px_rgba(232,163,61,0.35)]' : 'border-border-dark shadow-card cursor-pointer hover:border-accent/40'
        }`}
      >
        {/* Demo stage */}
        <div className="relative flex h-[44%] items-center justify-center overflow-hidden border-b border-border-dark bg-surface-raised" aria-hidden="true">
          <div
            className="absolute inset-0 opacity-60"
            style={{ backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)', backgroundSize: '14px 14px', color: 'var(--color-border-dark)' }}
          />
          <div
            className={`absolute inset-0 transition-opacity duration-700 ${front ? 'opacity-100' : 'opacity-0'}`}
            style={{ background: 'radial-gradient(60% 70% at 50% 55%, rgba(232,163,61,0.22), transparent 70%)' }}
          />
          <div className="relative scale-90 sm:scale-100">
            <Demo on={front} />
          </div>
        </div>
        {/* Words */}
        <div className="p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors duration-500 ${front ? 'border-accent/50 bg-accent/15 text-accent-ink' : 'border-border-dark bg-surface-raised text-text-muted'}`}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className="h-5 w-5" aria-hidden="true">{FEATURE_ICONS[key]}</svg>
            </span>
            <span className="font-fraunces text-sm text-text-muted" aria-hidden="true">0{index + 1} / 0{N}</span>
          </div>
          <h3 className="font-semibold text-text-primary text-base sm:text-lg leading-snug">{t(titleKey)}</h3>
          <p className="mt-1.5 text-[13px] sm:text-sm leading-relaxed text-text-muted line-clamp-4">{t(bodyKey)}</p>
        </div>
      </motion.div>
    </div>
  );
}

// ── The ring ─────────────────────────────────────────────────────────────────
function useRingSize() {
  const get = () => {
    const w = window.innerWidth;
    if (w < 480) return { cardW: 228, cardH: 316, radius: 250 };
    if (w < 1024) return { cardW: 260, cardH: 340, radius: 310 };
    return { cardW: 288, cardH: 360, radius: 380 };
  };
  const [size, setSize] = useState(get);
  useEffect(() => {
    const onResize = () => setSize(get());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return size;
}

export default function FeatureRing({ t, onOpenTour }) {
  const { activeLang } = useLanguage();
  const rtl = ['ar', 'ur'].includes(activeLang?.code);
  const dir = rtl ? -1 : 1;
  const { cardW, cardH, radius } = useRingSize();
  const rotation = useMotionValue(0);
  const [front, setFront] = useState(0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(false);
  const stageRef = useRef(null);
  const drag = useRef({ start: 0, moved: false });
  const anim = useRef(null);

  useMotionValueEvent(rotation, 'change', (r) => setFront(mod(Math.round((-r * dir) / STEP), N)));

  const turnTo = useCallback((target) => {
    anim.current?.stop();
    anim.current = reducedMotion()
      ? (rotation.set(target), null)
      : animate(rotation, target, { type: 'spring', stiffness: 70, damping: 18, mass: 1.1 });
  }, [rotation]);

  // nearest rotation that puts card i in front
  const goTo = useCallback((i) => {
    const r = rotation.get();
    const base = -i * STEP * dir;
    const k = Math.round((r - base) / 360);
    turnTo(base + k * 360);
  }, [rotation, dir, turnTo]);

  const step = useCallback((by) => {
    const r = rotation.get();
    const snapped = Math.round(r / STEP) * STEP;
    turnTo(snapped - by * STEP * dir);
  }, [rotation, dir, turnTo]);

  // turn by itself while visible and nobody is using it
  useEffect(() => {
    if (paused || !inView || reducedMotion()) return undefined;
    const id = setInterval(() => step(1), AUTO_MS);
    return () => clearInterval(id);
  }, [paused, inView, step]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el || !('IntersectionObserver' in window)) {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // when the language direction flips, put the current card back in front
  useEffect(() => {
    rotation.set(-front * STEP * dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dir]);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(rtl ? -1 : 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(rtl ? 1 : -1); }
    else if (e.key === 'Home') { e.preventDefault(); goTo(0); }
    else if (e.key === 'End') { e.preventDefault(); goTo(N - 1); }
  };

  const arrow = (d) => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={`h-5 w-5 ${rtl ? '-scale-x-100' : ''}`} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d={d < 0 ? 'M15.75 19.5 8.25 12l7.5-7.5' : 'm8.25 4.5 7.5 7.5-7.5 7.5'} />
    </svg>
  );

  return (
    <section aria-labelledby="features-title" id="features" className="w-full scroll-mt-24">
      <SectionHeading id="features-title" title={t('featuresTitle')} />

      <div
        role="region"
        aria-roledescription="carousel"
        aria-labelledby="features-title"
        onKeyDown={onKeyDown}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setPaused(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setPaused(false)}
        className="relative"
      >
        {/* Stage */}
        <motion.div
          ref={stageRef}
          className="relative h-[400px] sm:h-[440px] lg:h-[480px] overflow-hidden select-none touch-pan-y cursor-grab active:cursor-grabbing"
          style={{
            perspective: 1300,
            maskImage: 'linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)',
            WebkitMaskImage: 'linear-gradient(to right, transparent, #000 12%, #000 88%, transparent)',
            '--card-w': `${cardW}px`,
            '--card-h': `${cardH}px`,
          }}
          onPanStart={() => {
            anim.current?.stop();
            drag.current = { start: rotation.get(), moved: false };
            setPaused(true);
          }}
          onPan={(_, info) => {
            drag.current.moved = true;
            rotation.set(drag.current.start + info.offset.x * 0.3);
          }}
          onPanEnd={(_, info) => {
            const projected = rotation.get() + info.velocity.x * 0.12;
            turnTo(Math.round(projected / STEP) * STEP);
            setTimeout(() => setPaused(false), 2500);
          }}
        >
          {/* Floor glow and reflection line */}
          <div className="pointer-events-none absolute left-1/2 bottom-16 h-10 w-[min(620px,80%)] -translate-x-1/2 rounded-[100%] bg-accent/15 blur-2xl" aria-hidden="true" />
          <div className="pointer-events-none absolute left-1/2 bottom-10 h-px w-[min(640px,80vw)] -translate-x-1/2 bg-gradient-to-r from-transparent via-accent/40 to-transparent" aria-hidden="true" />

          <div className="absolute inset-0" style={{ transformStyle: 'preserve-3d', transform: 'translateY(-8px) rotateX(-4deg)' }}>
            <motion.div
              className="absolute inset-0"
              style={{ transformStyle: 'preserve-3d', rotateY: rotation, z: -radius }}
            >
              {ITEMS.map((item, i) => (
                <RingCard
                  key={item[0]}
                  index={i}
                  angle={i * STEP * dir}
                  rotation={rotation}
                  radius={radius}
                  front={i === front}
                  item={item}
                  t={t}
                  onPick={(k) => !drag.current.moved && goTo(k)}
                />
              ))}
            </motion.div>
          </div>

        </motion.div>

        {/* Controls */}
        <div className="mt-2 flex items-center justify-center gap-3 sm:gap-4">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label={t('previousSlide')}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border-dark bg-surface text-text-primary hover:border-accent/60 hover:text-accent-ink transition-colors cursor-pointer"
          >
            {arrow(-1)}
          </button>
          <div className="flex items-center gap-1.5">
            {ITEMS.map(([key, titleKey], i) => (
              <button
                key={key}
                type="button"
                onClick={() => goTo(i)}
                aria-label={t(titleKey)}
                aria-current={i === front ? 'true' : undefined}
                className="group flex h-8 items-center justify-center px-0.5 cursor-pointer"
              >
                <span className={`block h-2 rounded-full transition-all duration-500 ${i === front ? 'w-7 bg-accent' : 'w-2 bg-border-dark group-hover:bg-text-muted'}`} />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label={t('nextSlide')}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-border-dark bg-surface text-text-primary hover:border-accent/60 hover:text-accent-ink transition-colors cursor-pointer"
          >
            {arrow(1)}
          </button>
        </div>
        <p className="sr-only" aria-live="polite">{t(ITEMS[front][1])}</p>
      </div>

      <TourButton t={t} onOpenTour={onOpenTour} />
    </section>
  );
}
