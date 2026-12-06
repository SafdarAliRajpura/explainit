import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import Reveal from '../ui/Reveal';
import { T } from '../../config/motion';
import { STEP_ICONS } from './homeIcons';

export function SectionHeading({ id, title, sub }) {
  return (
    <Reveal className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
      <h2 id={id} className="font-fraunces text-3xl sm:text-4xl text-text-primary">{title}</h2>
      {sub && <p className="mt-3 text-base sm:text-lg text-text-muted">{sub}</p>}
    </Reveal>
  );
}

// A card that tilts in 3D towards the pointer
function TiltCard({ children, className = '', ...rest }) {
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const rotateY = useSpring(useTransform(px, [0, 1], [-9, 9]), { stiffness: 220, damping: 20 });
  const rotateX = useSpring(useTransform(py, [0, 1], [7, -7]), { stiffness: 220, damping: 20 });
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.currentTarget.getBoundingClientRect();
    px.set((e.clientX - r.left) / r.width);
    py.set((e.clientY - r.top) / r.height);
  };
  const reset = () => {
    px.set(0.5);
    py.set(0.5);
  };
  return (
    <motion.button
      type="button"
      onPointerMove={onMove}
      onPointerLeave={reset}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      whileTap={{ scale: 0.98 }}
      className={className}
      {...rest}
    >
      {children}
    </motion.button>
  );
}

export function ExampleGallery({ samples, onOpen, t }) {
  return (
    <section aria-labelledby="examples-title" id="examples" className="w-full scroll-mt-24">
      <SectionHeading id="examples-title" title={t('examplesTitle')} sub={t('examplesSub')} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
        {samples.map((s, i) => (
          <Reveal key={s.slug} delay={i * 0.08}>
            <TiltCard
              onClick={() => onOpen(i)}
              aria-label={`${t('openExample')}: ${s.topic}`}
              className="group w-full h-full text-start rounded-2xl border border-border-dark bg-surface hover:border-accent/50 shadow-card hover:shadow-raised transition-[border-color,box-shadow] duration-300 p-2 sm:p-3 cursor-pointer"
            >
              {/* Panel stack: the back panels fan out on hover */}
              <div className="relative aspect-square mb-3 sm:mb-4">
                {[2, 1, 0].map((n) => (
                  <img
                    key={n}
                    src={s.panels[n].static_image_url}
                    alt=""
                    loading="lazy"
                    draggable={false}
                    className={`absolute inset-0 w-full h-full object-cover rounded-xl border-2 border-[#1B1B1F] transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      n === 0
                        ? 'z-10'
                        : n === 1
                          ? 'scale-[0.94] -rotate-3 translate-y-1 group-hover:-rotate-[8deg] group-hover:-translate-x-[6%] opacity-90'
                          : 'scale-[0.9] rotate-3 translate-y-2 group-hover:rotate-[9deg] group-hover:translate-x-[6%] opacity-80'
                    }`}
                  />
                ))}
                <span className="absolute z-20 top-2 end-2 px-2 py-0.5 rounded-full bg-charcoal/85 text-xs font-semibold text-text-primary border border-border-dark">
                  {t('sampleBadge')}
                </span>
              </div>
              <div className="px-1 pb-1">
                <h3 className="font-semibold text-text-primary text-sm sm:text-base leading-snug">{s.topic}</h3>
                <p className="mt-1 text-xs text-text-muted truncate">{s.source_citation?.citation_label}</p>
                <span className="mt-2 sm:mt-3 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-accent-ink">
                  {t('openExample')}
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4 transition-transform group-hover:translate-x-1 rtl:-scale-x-100 rtl:group-hover:-translate-x-1" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                </span>
              </div>
            </TiltCard>
          </Reveal>
        ))}
      </div>
    </section>
  );
}


export function HowItWorks({ t }) {
  const steps = [1, 2, 3].map((n) => ({ title: t(`step${n}Title`), body: t(`step${n}Body`) }));
  return (
    <section aria-labelledby="how-title" id="how" className="w-full scroll-mt-24">
      <SectionHeading id="how-title" title={t('howTitle')} />
      <ol className="relative grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
        {/* Connecting line behind the steps (desktop) */}
        <span className="hidden md:block absolute top-11 inset-x-[16%] h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" aria-hidden="true" />
        {steps.map((s, i) => (
          <Reveal as="li" key={i} delay={i * 0.12} className="relative rounded-2xl border border-border-dark bg-surface p-6 shadow-card">
            <div className="flex items-center gap-3 mb-4">
              <motion.span
                className="relative w-11 h-11 rounded-xl bg-accent/12 border border-accent/40 text-accent-ink flex items-center justify-center"
                whileInView={{ rotateY: [90, 0] }}
                viewport={{ once: true }}
                transition={{ ...T.slow, delay: 0.2 + i * 0.12 }}
                style={{ transformPerspective: 400 }}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className="w-5 h-5" aria-hidden="true">{STEP_ICONS[i]}</svg>
              </motion.span>
              <span className="font-fraunces text-3xl text-border-dark select-none" aria-hidden="true">0{i + 1}</span>
            </div>
            <h3 className="text-lg font-semibold text-text-primary">{s.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-text-muted">{s.body}</p>
          </Reveal>
        ))}
      </ol>
    </section>
  );
}


export function TourButton({ t, onOpenTour }) {
  return (
    <Reveal className="mt-8 flex justify-center">
      <button
        type="button"
        onClick={onOpenTour}
        className="group flex items-center gap-4 rounded-2xl border border-border-dark bg-surface/70 hover:bg-surface hover:border-accent/50 p-2 pe-5 text-start transition-colors cursor-pointer"
      >
        <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl border border-border-dark">
          <img src="/tour/poster.jpg" alt="" className="h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-on-accent group-hover:scale-110 transition-transform">
              <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5 ms-0.5 rtl:-scale-x-100" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
            </span>
          </span>
        </span>
        <span>
          <span className="block text-sm font-medium text-text-primary group-hover:text-accent-ink transition-colors">{t('tourButton')}</span>
          <span className="block text-xs text-text-muted">{t('tourButtonSub')}</span>
        </span>
      </button>
    </Reveal>
  );
}

export function ClosingCta({ t, onStart }) {
  return (
    <Reveal className="w-full">
      <div className="relative overflow-hidden rounded-3xl border border-border-dark bg-surface px-6 py-12 sm:py-14 text-center shadow-card">
        <div className="absolute inset-0" style={{ background: 'radial-gradient(60% 80% at 50% 0%, rgba(232,163,61,0.14), transparent)' }} aria-hidden="true" />
        <h2 className="relative font-fraunces text-3xl sm:text-4xl text-text-primary">{t('ctaTitle')}</h2>
        <motion.button
          type="button"
          onClick={onStart}
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          className="relative mt-7 inline-flex items-center gap-2 h-12 px-7 rounded-xl bg-accent text-on-accent font-semibold cursor-pointer"
        >
          {t('ctaButton')}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4 rtl:-scale-x-100" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
          </svg>
        </motion.button>
      </div>
    </Reveal>
  );
}

export function SiteFooter({ t }) {
  return (
    <footer className="relative z-10 w-full border-t border-border-dark mt-8">
      <div className="max-w-7xl mx-auto px-4 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-text-muted">
        <div className="flex flex-col items-center sm:items-start gap-1">
          <span className="font-fraunces text-lg text-text-primary">ExplainIT</span>
          <span>{t('footerTagline')}</span>
        </div>
        <div className="flex items-center gap-5">
          <a href="https://github.com/SafdarAliRajpura/explainit" target="_blank" rel="noopener noreferrer" className="hover:text-text-primary transition-colors">
            GitHub
          </a>
          <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className="hover:text-text-primary transition-colors cursor-pointer">
            {t('backToTop')} ↑
          </button>
        </div>
      </div>
    </footer>
  );
}
