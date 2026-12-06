import { motion } from 'framer-motion';
import { T } from '../../config/motion';

const Chevron = ({ flip }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={`w-5 h-5 ${flip ? 'rotate-180' : ''} rtl:-scale-x-100`} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
  </svg>
);

const arrowClass = (disabled) =>
  `shrink-0 h-11 w-11 flex items-center justify-center rounded-full border transition-colors ${
    disabled
      ? 'border-border-dark/50 text-border-dark cursor-not-allowed'
      : 'border-border-dark text-text-muted hover:text-text-primary hover:border-text-muted hover:bg-surface cursor-pointer'
  }`;

/**
 * Previous / thumbnails / next. On the last panel "next" becomes "Finish".
 */
export default function PanelFilmstrip({ panels, currentIndex, finished, onGoTo, onPrev, onNext, onFinish, t }) {
  const isLast = currentIndex === panels.length - 1;

  return (
    <nav className="flex items-center gap-3" aria-label={t('panelOf', { current: currentIndex + 1, total: panels.length })}>
      <button onClick={onPrev} disabled={currentIndex === 0 && !finished} aria-label={t('previousPanel')} className={arrowClass(currentIndex === 0 && !finished)}>
        <Chevron />
      </button>

      <ol className="flex flex-1 items-center justify-center gap-2 sm:gap-3 min-w-0">
        {panels.map((p, idx) => {
          const active = idx === currentIndex && !finished;
          const read = idx < currentIndex || finished;
          return (
            <li key={idx} className="min-w-0 flex-1 max-w-28 lg:max-w-32">
              <motion.button
                onClick={() => onGoTo(idx)}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.96 }}
                transition={T.fast}
                aria-label={t('goToPanel', { num: idx + 1 })}
                aria-current={active ? 'step' : undefined}
                className={`relative block w-full aspect-square rounded-xl overflow-hidden border-2 cursor-pointer transition-[border-color,box-shadow,opacity] duration-200 ${
                  active ? 'border-accent shadow-glow' : read ? 'border-border-dark opacity-90 hover:border-text-muted' : 'border-border-dark opacity-60 hover:opacity-100 hover:border-text-muted'
                }`}
              >
                {(p.static_image_url || p.image_url) ? (
                  <img src={p.static_image_url || p.image_url} alt="" loading="lazy" draggable={false} className="w-full h-full object-cover" />
                ) : (
                  <span className="absolute inset-0 bg-surface" />
                )}
                <span
                  className={`absolute bottom-1 start-1 min-w-5 h-5 px-1 rounded-md text-xs font-semibold flex items-center justify-center ${
                    active ? 'bg-accent text-on-accent' : 'bg-charcoal/85 text-text-primary'
                  }`}
                >
                  {idx + 1}
                </span>
              </motion.button>
            </li>
          );
        })}
      </ol>

      {isLast && !finished ? (
        <button
          onClick={onFinish}
          className="shrink-0 h-11 px-4 flex items-center gap-1.5 rounded-full border border-accent/60 bg-accent/10 text-accent-ink hover:bg-accent hover:text-on-accent text-sm font-semibold transition-colors cursor-pointer"
        >
          <span>{t('finish')}</span>
          <Chevron flip />
        </button>
      ) : (
        <button onClick={onNext} disabled={finished} aria-label={t('nextPanel')} className={arrowClass(finished)}>
          <Chevron flip />
        </button>
      )}
    </nav>
  );
}
