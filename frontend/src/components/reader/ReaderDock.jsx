import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { T } from '../../config/motion';

const LinkedInIcon = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z" />
  </svg>
);

const icons = {
  ask: (
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zM2.25 12.76c0 1.6 1.123 2.994 2.707 3.227 1.087.16 2.185.283 3.293.369V21l4.184-4.183a1.14 1.14 0 01.778-.332 48.294 48.294 0 005.83-.498c1.585-.233 2.708-1.626 2.708-3.228V6.741c0-1.602-1.123-2.995-2.707-3.228A48.394 48.394 0 0012 3c-2.392 0-4.744.175-7.043.513C3.373 3.746 2.25 5.14 2.25 6.741v6.018z" />
  ),
  quiz: <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
  share: (
    <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
  ),
  studio: <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 016 3.75h2.25A2.25 2.25 0 0110.5 6v2.25a2.25 2.25 0 01-2.25 2.25H6a2.25 2.25 0 01-2.25-2.25V6zM3.75 15.75A2.25 2.25 0 016 13.5h2.25a2.25 2.25 0 012.25 2.25V18a2.25 2.25 0 01-2.25 2.25H6A2.25 2.25 0 013.75 18v-2.25zM13.5 6a2.25 2.25 0 012.25-2.25H18A2.25 2.25 0 0120.25 6v2.25A2.25 2.25 0 0118 10.5h-2.25a2.25 2.25 0 01-2.25-2.25V6zM13.5 15.75a2.25 2.25 0 012.25-2.25H18a2.25 2.25 0 012.25 2.25V18A2.25 2.25 0 0118 20.25h-2.25A2.25 2.25 0 0113.5 18v-2.25z" />,
};

const Icon = ({ name, className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className={className} aria-hidden="true">
    {icons[name]}
  </svg>
);

function DockButton({ icon, label, onClick, primary = false, ...rest }) {
  return (
    <motion.button
      onClick={onClick}
      whileTap={{ scale: 0.95 }}
      transition={T.fast}
      className={`flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 min-w-0 flex-1 sm:flex-none h-12 sm:h-11 px-1.5 sm:px-4 rounded-xl text-xs sm:text-sm font-medium cursor-pointer transition-colors whitespace-nowrap ${
        primary
          ? 'bg-accent text-on-accent hover:brightness-110 font-semibold'
          : 'text-text-primary hover:bg-surface-raised hover:text-accent-ink'
      }`}
      {...rest}
    >
      {icon}
      <span className="max-w-full truncate">{label}</span>
    </motion.button>
  );
}

/**
 * The reader's action bar: narration, Ask AI, quiz and a Share menu.
 * Sits above the comic as a toolbar; on phones it is a full-width bar fixed to the bottom.
 */
export default function ReaderDock({
  player,
  onAsk,
  onQuiz,
  onOpenStudio,
  onPostPanel,
  postStatus,
  linkedinConnected,
  linkedinName,
  onConnectLinkedin,
  t,
}) {
  const [shareOpen, setShareOpen] = useState(false);
  const shareRef = useRef(null);
  const shareButtonRef = useRef(null);

  useEffect(() => {
    if (!shareOpen) return undefined;
    const onDown = (e) => {
      if (shareRef.current && !shareRef.current.contains(e.target)) setShareOpen(false);
    };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setShareOpen(false);
      shareButtonRef.current?.focus();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [shareOpen]);

  const pick = (fn) => () => {
    setShareOpen(false);
    fn?.();
  };

  const postLabel =
    postStatus === 'posting' ? `${t('postThisPanel')}…`
      : postStatus === 'success' ? t('posted')
        : postStatus === 'error' ? t('couldntPost')
          : t('postThisPanel');

  return (
    <motion.div
      role="toolbar"
      aria-label={t('readerActions')}
      initial={{ y: 16, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ ...T.slow, delay: 0.15 }}
      className="fixed z-30 bottom-0 inset-x-0 sm:relative sm:inset-auto sm:bottom-auto sm:mx-auto sm:w-fit sm:mb-6
        flex items-center justify-between sm:justify-center gap-0.5 sm:gap-1.5
        px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:p-1.5
        bg-surface/90 backdrop-blur-xl border-t sm:border border-border-dark sm:rounded-2xl shadow-raised"
    >
      <div className="shrink-0 ps-1 sm:pe-1">{player}</div>
      <div className="hidden sm:block h-7 w-px bg-border-dark mx-1" aria-hidden="true" />

      <DockButton icon={<Icon name="ask" />} label={t('askAi')} onClick={onAsk} title={t('askTutorAboutStep')} />

      <div ref={shareRef} className="relative flex-1 sm:flex-none min-w-0 flex">
        <DockButton
          ref={shareButtonRef}
          icon={<Icon name="share" />}
          label={t('share')}
          onClick={() => setShareOpen((v) => !v)}
          aria-haspopup="menu"
          aria-expanded={shareOpen}
        />
        <AnimatePresence>
          {shareOpen && (
            <motion.div
              role="menu"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97, transition: T.exit }}
              transition={T.base}
              className="absolute z-40 bottom-full mb-3 end-0 sm:bottom-auto sm:top-full sm:mb-0 sm:mt-3 sm:start-1/2 sm:end-auto sm:-ms-32 w-64 p-1.5 rounded-2xl bg-surface border border-border-dark shadow-raised origin-bottom sm:origin-top"
            >
              <button role="menuitem" onClick={pick(onOpenStudio)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-start text-text-primary hover:bg-surface-raised hover:text-accent-ink cursor-pointer transition-colors">
                <Icon name="studio" className="w-4 h-4 text-accent-ink shrink-0" />
                <span>{t('carouselStudio')}</span>
              </button>
              <button
                role="menuitem"
                onClick={pick(onPostPanel)}
                disabled={postStatus === 'posting'}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-start text-text-primary hover:bg-surface-raised hover:text-accent-ink cursor-pointer transition-colors disabled:opacity-60"
              >
                <LinkedInIcon className="w-4 h-4 text-[#0A66C2] shrink-0" />
                <span>{postLabel}</span>
              </button>
              <div className="mt-1 pt-2 pb-1 px-3 border-t border-border-dark text-xs text-text-muted flex items-center gap-2">
                {linkedinConnected ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-green-500 shrink-0" />
                    <span className="truncate">{t('connectedAs')} {linkedinName}</span>
                  </>
                ) : (
                  <button onClick={pick(onConnectLinkedin)} className="hover:text-text-primary underline underline-offset-2 cursor-pointer">
                    {t('connectLinkedin')}
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <DockButton
        primary
        icon={<Icon name="quiz" />}
        label={<><span className="sm:hidden">{t('quizShort')}</span><span className="hidden sm:inline">{t('testYourself')}</span></>}
        onClick={onQuiz}
      />
    </motion.div>
  );
}
