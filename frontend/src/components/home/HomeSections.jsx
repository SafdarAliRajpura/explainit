import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import Reveal from '../ui/Reveal';
import { T } from '../../config/motion';

function SectionHeading({ id, title, sub }) {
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

const STEP_ICONS = [
  <path key="a" strokeLinecap="round" strokeLinejoin="round" d="M7.5 8.25h9m-9 3H12m-9.75 1.51c0 1.6 1.123 2.994 2.707 3.227 1.129.166 2.27.293 3.423.379.35.026.67.21.865.501L12 21l2.755-4.133a1.14 1.14 0 01.865-.501 48.172 48.172 0 003.423-.379c1.584-.233 2.707-1.626 2.707-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />,
  <path key="b" strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" />,
  <path key="c" strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />,
];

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

const FEATURE_ICONS = {
  narration: <path strokeLinecap="round" strokeLinejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z" />,
  lang: <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 21l5.25-11.25L21 21m-9-3h7.5M3 5.621a48.474 48.474 0 016-.371m0 0c1.12 0 2.233.038 3.334.114M9 5.25V3m3.334 2.364C11.176 10.658 7.69 15.08 3 17.502m9.334-12.138c.896.061 1.785.147 2.666.257m-4.589 8.495a18.023 18.023 0 01-3.827-5.802" />,
  tutor: <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" />,
  quiz: <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
  share: <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />,
  notes: <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m6.75 12l-3-3m0 0l-3 3m3-3v6m-1.5-15H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />,
};

export function FeatureGrid({ t, onOpenTour }) {
  const items = [
    ['narration', 'featNarrationTitle', 'featNarrationBody'],
    ['lang', 'featLangTitle', 'featLangBody'],
    ['tutor', 'featTutorTitle', 'featTutorBody'],
    ['quiz', 'featQuizTitle', 'featQuizBody'],
    ['share', 'featShareTitle', 'featShareBody'],
    ['notes', 'featNotesTitle', 'featNotesBody'],
  ];
  return (
    <section aria-labelledby="features-title" id="features" className="w-full scroll-mt-24">
      <SectionHeading id="features-title" title={t('featuresTitle')} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
        {items.map(([icon, title, body], i) => (
          <Reveal key={icon} delay={(i % 3) * 0.08} className="group rounded-2xl border border-border-dark bg-surface/70 hover:bg-surface hover:border-accent/40 p-5 transition-colors">
            <span className="w-10 h-10 mb-4 rounded-xl bg-surface-raised border border-border-dark text-accent-ink flex items-center justify-center transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:rotate-[-6deg]">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className="w-5 h-5" aria-hidden="true">{FEATURE_ICONS[icon]}</svg>
            </span>
            <h3 className="font-semibold text-text-primary">{t(title)}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-text-muted">{t(body)}</p>
          </Reveal>
        ))}
      </div>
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
    </section>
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
