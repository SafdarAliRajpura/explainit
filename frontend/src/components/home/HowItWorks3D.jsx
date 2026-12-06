import { Component, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { motion, useMotionValueEvent, useScroll, useSpring } from 'framer-motion';
import { canUse3D, forced3D } from '../loading3d/capability';
import { HowItWorks } from './HomeSections';
import { STEP_ICONS } from './homeIcons';

const HowItWorksScene = lazy(() => import('./HowItWorksScene'));
const PANELS = [1, 2, 3].map((n) => `/samples/black-holes/panel_${n}.png`);

// Where each step lives on the scroll track (0..1), and where a click jumps to
const STEP_AT = [0.2, 0.52, 0.97];
const stepFor = (p) => (p < 0.34 ? 0 : p < 0.66 ? 1 : 2);

class SceneBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('3D steps unavailable, using 2D:', error?.message);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// Shown while the 3D code loads (or if it fails): the panels of the current step
function FlatPreview({ active }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {PANELS.map((src, i) => (
        <motion.img
          key={src}
          src={src}
          alt=""
          draggable={false}
          className="absolute w-[34%] aspect-square rounded-xl border-2 border-[#1B1B1F] shadow-raised object-cover"
          animate={{
            x: `${(i - 1) * 105}%`,
            rotate: (i - 1) * 6,
            opacity: active === 2 ? 1 : 0.25,
            scale: active === 2 ? 1 : 0.85,
          }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        />
      ))}
    </div>
  );
}

/**
 * "How it works" as a pinned 3D story: the section is a tall scroll track, the
 * picture stays on screen and plays forward as the visitor scrolls. The steps on
 * the side follow along and can be clicked to jump. Devices that cannot run 3D
 * (or prefer reduced motion) get the plain three cards.
 */
export default function HowItWorks3D({ t }) {
  const [use3D, setUse3D] = useState(() => canUse3D());
  const track = useRef(null);
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] });
  const rail = useSpring(scrollYProgress, { stiffness: 140, damping: 26, restDelta: 0.001 });

  useMotionValueEvent(scrollYProgress, 'change', (p) => setActive(stepFor(p)));

  useEffect(() => {
    const el = track.current;
    if (!el || !('IntersectionObserver' in window)) {
      setInView(true);
      return undefined;
    }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: '200px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [use3D]);

  if (!use3D) return <HowItWorks t={t} />;

  const steps = [1, 2, 3].map((n) => ({ title: t(`step${n}Title`), body: t(`step${n}Body`) }));

  const jumpTo = (i) => {
    const el = track.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + travel * STEP_AT[i], behavior: 'smooth' });
  };

  const flat = <FlatPreview active={active} />;

  return (
    <section ref={track} id="how" aria-labelledby="how-title" className="relative w-full h-[300vh] sm:h-[320vh]">
      <div className="sticky top-16 h-[calc(100svh-4rem)] flex flex-col justify-center py-4 sm:py-8">
        <div className="text-center max-w-2xl mx-auto mb-4 sm:mb-8">
          <h2 id="how-title" className="font-fraunces text-3xl sm:text-4xl text-text-primary">{t('howTitle')}</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-4 md:gap-10 items-center min-h-0 flex-1 md:flex-none">
          {/* The picture: on phones it sits above the steps */}
          <div className="relative order-1 md:order-2 w-full h-[38svh] min-h-[220px] md:h-[min(62svh,560px)] rounded-3xl border border-border-dark bg-surface/40 overflow-hidden shadow-card">
            <div
              className="absolute inset-0"
              style={{ background: 'radial-gradient(60% 60% at 50% 45%, rgba(232,163,61,0.16), transparent 70%)' }}
              aria-hidden="true"
            />
            <SceneBoundary fallback={flat}>
              <Suspense fallback={flat}>
                <HowItWorksScene
                  progress={scrollYProgress}
                  images={PANELS}
                  active={inView}
                  onSlow={() => setUse3D(false)}
                  watchFrameRate={!forced3D()}
                />
              </Suspense>
            </SceneBoundary>
            {/* Step counter in the corner */}
            <div className="absolute top-3 start-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-charcoal/70 border border-border-dark text-xs font-semibold text-text-primary backdrop-blur-sm" aria-hidden="true">
              <span className="text-accent-ink">0{active + 1}</span>
              <span className="text-text-muted">/ 03</span>
            </div>
          </div>

          {/* The steps, with a rail that fills as you scroll */}
          <ol className="relative order-2 md:order-1 flex flex-col gap-1 sm:gap-2 ps-8 sm:ps-10">
            <span className="absolute start-[15px] sm:start-[19px] top-3 bottom-3 w-px bg-border-dark" aria-hidden="true" />
            <motion.span
              className="absolute start-[15px] sm:start-[19px] top-3 bottom-3 w-px bg-accent origin-top"
              style={{ scaleY: rail }}
              aria-hidden="true"
            />
            {steps.map((s, i) => {
              const on = i === active;
              const done = i < active;
              return (
                <li key={i} className="relative">
                  <button
                    type="button"
                    onClick={() => jumpTo(i)}
                    aria-current={on ? 'step' : undefined}
                    className={`group w-full text-start rounded-2xl px-3 sm:px-4 py-2 sm:py-3 transition-colors cursor-pointer ${on ? 'bg-surface border border-border-dark shadow-card' : 'border border-transparent hover:bg-surface/50'}`}
                  >
                    {/* Dot on the rail */}
                    <span
                      className={`absolute -start-8 sm:-start-10 top-3 sm:top-4 w-[31px] h-[31px] sm:w-[39px] sm:h-[39px] rounded-full flex items-center justify-center border transition-all duration-500 ${
                        on
                          ? 'bg-accent border-accent text-on-accent scale-100 shadow-glow'
                          : done
                            ? 'bg-surface-raised border-accent/60 text-accent-ink scale-90'
                            : 'bg-surface border-border-dark text-text-muted scale-90'
                      }`}
                      aria-hidden="true"
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className="w-4 h-4 sm:w-5 sm:h-5">{STEP_ICONS[i]}</svg>
                    </span>
                    <span className="flex items-baseline gap-2">
                      <span className={`font-fraunces text-sm transition-colors ${on ? 'text-accent-ink' : 'text-text-muted'}`} aria-hidden="true">0{i + 1}</span>
                      <span className={`text-base sm:text-lg font-semibold transition-colors ${on ? 'text-text-primary' : 'text-text-muted group-hover:text-text-primary'}`}>{s.title}</span>
                    </span>
                    {/* The body opens for the current step */}
                    <span className={`grid transition-[grid-template-rows,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${on ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                      <span className="overflow-hidden">
                        <span className="block pt-1.5 text-sm leading-relaxed text-text-muted">{s.body}</span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </section>
  );
}
