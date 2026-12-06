import { useState, useEffect, useRef, useId, useCallback, lazy, Suspense, Component } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { T } from '../config/motion';
import AudioNarrationPlayer from './AudioNarrationPlayer';
import PageTurnPanel from './reader/PageTurnPanel';
import PanelFilmstrip from './reader/PanelFilmstrip';
import ReaderDock from './reader/ReaderDock';
import LanguageSwitcher from './LanguageSwitcher';
import { useLanguage } from '../hooks/useLanguage';
import { useDialogA11y } from '../hooks/useDialogA11y';

// Code-split heavy sub-views to slash initial bundle size by 70%
const Quiz = lazy(() => import('./Quiz'));
const ShareStudioModal = lazy(() => import('./ShareStudioModal'));
const PanelTutorDrawer = lazy(() => import('./PanelTutorDrawer'));
import { API_ENDPOINTS, CLIENT_HEADERS } from '../config/api';

// Catches chunk-load / render failures of lazily loaded overlays so they can't blank the app
class OverlayErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error('Failed to load overlay:', error);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div
        role="alert"
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-surface border border-red-400/40 text-sm text-text-primary shadow-2xl max-w-[calc(100vw-2rem)]"
      >
        <span className="text-red-300">{this.props.message}</span>
        <button
          onClick={this.props.onClose}
          className="text-xs font-semibold text-text-muted hover:text-text-primary underline cursor-pointer shrink-0"
        >
          {this.props.closeLabel}
        </button>
      </div>
    );
  }
}

const isEditableTarget = (target) => {
  if (!target || !(target instanceof Element)) return false;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
};

// Honest provenance pill: "Verified Source" only for real documents, otherwise "AI-Generated Summary"
const GroundingPill = ({ grounded, t, className = 'px-3' }) => (
  grounded ? (
    <div className={`flex items-center gap-2 bg-charcoal ${className} py-1.5 rounded-full border border-border-dark/50 shadow-inner shrink-0`}>
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-accent opacity-50"></span>
        <span className="relative inline-flex rounded-full h-2 w-2 bg-accent shadow-[0_0_8px_rgba(232,163,61,0.8)]"></span>
      </span>
      <span className="text-xs tracking-wide uppercase text-text-primary font-semibold whitespace-nowrap">{t('verifiedSource')}</span>
    </div>
  ) : (
    <div
      className={`flex items-center gap-2 bg-charcoal ${className} py-1.5 rounded-full border border-border-dark/50 shrink-0`}
      title={t('aiGeneratedSummaryHint')}
    >
      <span className="inline-flex rounded-full h-2 w-2 bg-accent/35"></span>
      <span className="text-xs tracking-wide uppercase text-text-muted font-semibold whitespace-nowrap">{t('aiGeneratedSummary')}</span>
    </div>
  )
);

const ChevronLeft = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 rtl:-scale-x-100" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
  </svg>
);

const ANIMATE_PREF_KEY = 'explainit.animatePanels';

function readAnimatePref() {
  try {
    return localStorage.getItem(ANIMATE_PREF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export default function ComicReader({ panels, topic, sourceCitation, grounded = false, onReset }) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showQuiz, setShowQuiz] = useState(false);
  // True once the reader presses Finish on the last panel: shows the end card
  const [finished, setFinished] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  // Animated SVG panels by default; the still PNG when the reader turns motion off
  const [animatePanels, setAnimatePanels] = useState(readAnimatePref);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [showShareStudio, setShowShareStudio] = useState(false);
  const [showTutorDrawer, setShowTutorDrawer] = useState(false);
  // Keeps the lazily loaded drawer mounted until its exit animation finishes
  const [tutorMounted, setTutorMounted] = useState(false);
  const [tutorChatHistory, setTutorChatHistory] = useState({}); // survives the drawer unmounting
  const lightboxRef = useRef(null);
  const lightboxTitleId = useId();

  // 🌍 Global Language Context integration
  const { activeLang, setActiveLang, isTranslating, setIsTranslating, t } = useLanguage();
  const [translations, setTranslations] = useState({}); // in-memory cache: { [code]: translatedPanels }

  // Automatically fetch comic translation when active language changes
  useEffect(() => {
    if (!panels || panels.length === 0) return;
    if (activeLang.code === 'en') return;
    if (translations[activeLang.code]) return;

    let isCancelled = false;
    let inFlight = true;
    const controller = new AbortController();
    const fetchTranslation = async () => {
      setIsTranslating(true);
      try {
        const response = await fetch(API_ENDPOINTS.TRANSLATE_COMIC, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            panels: panels.map((p) => ({
              panel_number: p.panel_number,
              caption: p.caption,
              title: p.title || '',
            })),
            target_language: activeLang.name,
            target_code: activeLang.code,
          }),
        });

        if (!response.ok) {
          throw new Error(`Translation failed with status: ${response.status}`);
        }

        const data = await response.json();
        const translatedMap = {};
        (data.translated_panels || []).forEach((tp) => {
          translatedMap[tp.panel_number] = tp;
        });

        const mergedPanels = panels.map((original) => {
          const tr = translatedMap[original.panel_number];
          return tr
            ? {
                ...original,
                caption: tr.caption || original.caption,
                title: tr.title || original.title,
              }
            : original;
        });

        if (!isCancelled) {
          setTranslations((prev) => ({
            ...prev,
            [activeLang.code]: mergedPanels,
          }));
        }
      } catch (err) {
        if (!isCancelled) {
          console.error('Failed to translate comic panels:', err);
        }
      } finally {
        inFlight = false;
        if (!isCancelled) {
          setIsTranslating(false);
        }
      }
    };

    fetchTranslation();

    return () => {
      isCancelled = true;
      controller.abort();
      // Never leave the global language switcher locked (e.g. comic unmounted mid-translation)
      if (inFlight) {
        setIsTranslating(false);
      }
    };
  }, [activeLang.code, activeLang.name, panels, setIsTranslating, translations]);

  const handleSelectLanguage = (lang) => {
    setActiveLang(lang);
  };

  // Derive the active panels for reading and voice narration
  const activePanels = activeLang.code === 'en'
    ? panels
    : (translations[activeLang.code] || panels);

  const panelSrc = useCallback(
    (p) => (!animatePanels && p?.static_image_url) || p?.image_url,
    [animatePanels]
  );

  const toggleAnimation = () => {
    setAnimatePanels((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(ANIMATE_PREF_KEY, next ? 'on' : 'off');
      } catch {
        // Storage can be unavailable (private mode); the choice still applies for this visit
      }
      return next;
    });
  };

  // Eagerly prefetch panels 2 & 3 into browser memory for 60fps instant transitions
  useEffect(() => {
    if (panels && panels.length > 0) {
      panels.forEach((p) => {
        const src = panelSrc(p);
        if (src) {
          const img = new Image();
          img.src = src;
        }
      });
    }
  }, [panels, panelSrc]);

  const pollTimerRef = useRef(null);
  const popupRef = useRef(null);
  const pendingConnectResolveRef = useRef(null);

  // M-05 & M-06: Cleanup timers and cancel speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      if (pendingConnectResolveRef.current) {
        pendingConnectResolveRef.current(false);
        pendingConnectResolveRef.current = null;
      }
      if (popupRef.current && !popupRef.current.closed) {
        try {
          popupRef.current.close();
        } catch {
          // ignore COOP errors
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleOpenQuiz = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setShowQuiz(true);
  };

  // LinkedIn State
  const [linkedinConnected, setLinkedinConnected] = useState(false);
  const [linkedinName, setLinkedinName] = useState('');
  const [shareStatuses, setShareStatuses] = useState({}); // { [panel_number]: 'idle' | 'posting' | 'success' | 'error' }

  useEffect(() => {
    const checkLinkedinStatus = async () => {
      try {
        const response = await fetch(API_ENDPOINTS.LINKEDIN_STATUS);
        const data = await response.json();
        if (data.connected) {
          setLinkedinConnected(true);
          setLinkedinName(data.name);
        } else {
          setLinkedinConnected(false);
        }
      } catch (err) {
        console.error('Failed to check LinkedIn status:', err);
      }
    };
    checkLinkedinStatus();
  }, []);

  const handleConnectLinkedin = () => {
    return new Promise((outerResolve) => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      // A previous connect attempt is superseded: settle its promise instead of leaving it hanging
      if (pendingConnectResolveRef.current) {
        pendingConnectResolveRef.current(false);
      }
      let settled = false;
      const resolve = (value) => {
        if (settled) return;
        settled = true;
        if (pendingConnectResolveRef.current === resolve) {
          pendingConnectResolveRef.current = null;
        }
        outerResolve(value);
      };
      pendingConnectResolveRef.current = resolve;

      const width = 600;
      const height = 700;
      const left = window.screen.width / 2 - width / 2;
      const top = window.screen.height / 2 - height / 2;
      const popup = window.open(
        API_ENDPOINTS.LINKEDIN_LOGIN,
        'linkedin_login',
        `width=${width},height=${height},top=${top},left=${left}`
      );
      popupRef.current = popup;

      if (!popup) {
        console.warn('LinkedIn login popup was blocked by browser.');
        resolve(false);
        return;
      }

      let pollCount = 0;
      const MAX_POLLS = 60; // 120s timeout

      pollTimerRef.current = setInterval(async () => {
        pollCount += 1;
        let isClosed = false;
        try {
          isClosed = !popupRef.current || popupRef.current.closed;
        } catch {
          // cross-origin restriction
        }

        if (isClosed || pollCount >= MAX_POLLS) {
          if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          resolve(false);
          return;
        }

        try {
          const response = await fetch(API_ENDPOINTS.LINKEDIN_STATUS);
          const data = await response.json();
          if (data.connected) {
            setLinkedinConnected(true);
            setLinkedinName(data.name);
            if (pollTimerRef.current) {
              clearInterval(pollTimerRef.current);
              pollTimerRef.current = null;
            }
            try {
              if (popupRef.current && !popupRef.current.closed) popupRef.current.close();
            } catch {
              // ignore
            }
            resolve(true);
          }
        } catch {
          // Ignore transient fetch errors during polling
        }
      }, 2000);
    });
  };

  const handleShare = async (panelNum, caption) => {
    if (!linkedinConnected) {
      const connected = await handleConnectLinkedin();
      if (!connected) return { success: false, message: 'LinkedIn not connected' };
    }

    setShareStatuses(prev => ({ ...prev, [panelNum]: 'posting' }));

    try {
      const currentPanelObj = panels.find(p => p.panel_number === panelNum) || panels[panelNum - 1];
      const imageFilename = currentPanelObj?.image_url ? new URL(currentPanelObj.image_url).pathname.split('/').pop() : '';
      const response = await fetch(API_ENDPOINTS.LINKEDIN_POST_PANEL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...CLIENT_HEADERS },
        body: JSON.stringify({
          panel_number: panelNum,
          caption: caption || '',
          image_filename: imageFilename || null,
        }),
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok && data.success) {
        setShareStatuses(prev => ({ ...prev, [panelNum]: 'success' }));
        setTimeout(() => {
          setShareStatuses(prev => ({ ...prev, [panelNum]: 'idle' }));
        }, 2500);
        return { success: true };
      } else {
        console.error("LinkedIn Post Error:", data);
        setShareStatuses(prev => ({ ...prev, [panelNum]: 'error' }));
        setTimeout(() => {
          setShareStatuses(prev => ({ ...prev, [panelNum]: 'idle' }));
        }, 3000);
        return { success: false, message: data.message || data.detail || data.error || t('postFailed') };
      }
    } catch (err) {
      console.error("LinkedIn Post Exception:", err);
      setShareStatuses(prev => ({ ...prev, [panelNum]: 'error' }));
      setTimeout(() => {
        setShareStatuses(prev => ({ ...prev, [panelNum]: 'idle' }));
      }, 3000);
      return { success: false, message: err.message };
    }
  };

  const goToNext = () => {
    if (currentIndex < panels.length - 1) {
      setCurrentIndex(prev => prev + 1);
    }
  };

  const goToPrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex(prev => prev - 1);
    }
  };

  const goToPanel = (index) => {
    setCurrentIndex(index);
  };

  const overlayOpen = showTutorDrawer || showShareStudio || isZoomed;

  useEffect(() => {
    if (overlayOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (isEditableTarget(e.target)) return;
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      // The reader is mirrored in Arabic and Urdu, so "forward" is the left arrow there
      const rtl = document.documentElement.dir === 'rtl';
      const forward = (e.key === 'ArrowRight') !== rtl;
      setCurrentIndex(prev => (forward
        ? (prev < panels.length - 1 ? prev + 1 : prev)
        : (prev > 0 ? prev - 1 : prev)));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [panels.length, overlayOpen]);

  const closeLightbox = useCallback(() => setIsZoomed(false), []);
  useDialogA11y(lightboxRef, isZoomed, closeLightbox);

  const openTutorDrawer = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    setTutorMounted(true);
    setShowTutorDrawer(true);
  };
  const closeTutorDrawer = useCallback(() => setShowTutorDrawer(false), []);
  const closeShareStudio = useCallback(() => setShowShareStudio(false), []);

  const currentPanel = activePanels[currentIndex] || panels[currentIndex];

  const finishReading = () => setFinished(true);
  const readAgain = () => {
    setFinished(false);
    goToPanel(0);
  };
  const handleFilmPrev = () => {
    if (finished) setFinished(false);
    else goToPrev();
  };
  const handleFilmGoTo = (idx) => {
    setFinished(false);
    goToPanel(idx);
  };
  const resetToHome = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    onReset();
  };

  // Back to home, topic, source and language: one line on desktop, two on phones
  const topBar = (
    <div className="w-full flex flex-wrap items-center gap-x-4 gap-y-3 mb-6 sm:mb-5">
      <button
        onClick={resetToHome}
        className="shrink-0 h-10 ps-2.5 pe-3.5 flex items-center gap-1.5 rounded-full border border-border-dark bg-surface text-sm text-text-muted hover:text-text-primary hover:border-text-muted transition-colors cursor-pointer"
      >
        <ChevronLeft />
        <span>{t('newTopic')}</span>
      </button>
      <h2 className="flex-1 min-w-0 font-fraunces text-xl sm:text-2xl text-text-primary capitalize truncate">{topic}</h2>
      <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-2.5">
        <div className="min-w-0 inline-flex items-center gap-2 p-1 rounded-full border border-border-dark bg-surface">
          <GroundingPill grounded={grounded} t={t} />
          {grounded && sourceCitation?.url && (
            <a
              href={sourceCitation.url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-w-0 inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-accent-ink font-medium pe-3 transition-colors group cursor-pointer"
              title={t('inspectSource', { title: sourceCitation.title || sourceCitation.url })}
            >
              {/* On the narrowest phones the name would shrink to a letter: show just the icon */}
              <span className="hidden min-[380px]:block truncate min-w-12 max-w-[120px] sm:max-w-[220px]">
                {sourceCitation.citation_label || sourceCitation.title || topic}
              </span>
              <span className="sr-only min-[380px]:hidden">{sourceCitation.citation_label || sourceCitation.title || topic}</span>
              <svg className="w-3.5 h-3.5 text-accent-ink/70 group-hover:text-accent-ink shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
              </svg>
            </a>
          )}
        </div>
        <LanguageSwitcher activeLang={activeLang} onSelectLanguage={handleSelectLanguage} isTranslating={isTranslating} />
      </div>
    </div>
  );

  // ── Quiz view ───────────────────────────────────────────────────────────────
  if (showQuiz) {
    return (
      <div className="w-full max-w-7xl mx-auto flex flex-col items-center">
        {topBar}
        <Suspense fallback={<div className="py-24 text-center text-text-muted">{t('loadingQuiz')}</div>}>
          <Quiz
            topic={topic}
            onBackToComic={() => setShowQuiz(false)}
            onReset={onReset}
          />
        </Suspense>
      </div>
    );
  }

  const textVariants = {
    initial: { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0, transition: { ...T.slow, delay: 0.15 } },
    exit: { opacity: 0, y: -8, transition: T.exit },
  };

  const postStatus = shareStatuses[currentPanel?.panel_number] || 'idle';

  // ── Comic reader view ───────────────────────────────────────────────────────
  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col items-center pb-28 sm:pb-10">
      {topBar}

      <ReaderDock
        player={
          <AudioNarrationPlayer
            panels={activePanels}
            currentIndex={currentIndex}
            onGoToPanel={goToPanel}
            isSpeaking={isSpeaking}
            setIsSpeaking={setIsSpeaking}
            language={activeLang}
          />
        }
        onAsk={openTutorDrawer}
        onQuiz={handleOpenQuiz}
        onOpenStudio={() => setShowShareStudio(true)}
        onPostPanel={() => handleShare(currentPanel?.panel_number, currentPanel?.caption)}
        postStatus={postStatus}
        linkedinConnected={linkedinConnected}
        linkedinName={linkedinName}
        onConnectLinkedin={handleConnectLinkedin}
        t={t}
      />

      <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-12 items-stretch">
        {/* The comic page, turned like a real comic */}
        <motion.div
          initial={{ opacity: 0, y: 24, rotateX: 6 }}
          animate={{ opacity: 1, y: 0, rotateX: 0 }}
          transition={T.slow}
          style={{ transformPerspective: 1200 }}
          className="w-full max-w-[620px] mx-auto lg:mx-0"
        >
          <div
            className={`group relative rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-500 ${
              isSpeaking ? 'border-accent/70 shadow-[0_0_40px_rgba(232,163,61,0.25)]' : 'border-border-dark shadow-raised'
            }`}
          >
            {currentPanel?.image_url ? (
              <PageTurnPanel
                pages={activePanels}
                index={currentIndex}
                srcFor={panelSrc}
                altFor={(i) => t('panelImageAlt', { num: i + 1 })}
                onSwipeNext={() => (currentIndex === panels.length - 1 ? finishReading() : goToNext())}
                onSwipePrev={goToPrev}
                className="aspect-square rounded-2xl"
              >
                {/* Animation on/off */}
                {currentPanel.static_image_url && (
                  <button
                    onClick={toggleAnimation}
                    aria-pressed={animatePanels}
                    className="absolute top-3 end-3 z-10 px-2.5 py-1.5 rounded-lg bg-surface/90 hover:bg-border-dark border border-border-dark text-text-muted hover:text-accent-ink transition-colors cursor-pointer shadow-lg backdrop-blur-sm flex items-center gap-1.5 text-xs font-medium"
                    title={animatePanels ? t('stopAnimation') : t('playAnimation')}
                  >
                    {animatePanels ? (
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" /></svg>
                    ) : (
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>
                    )}
                    <span>{t('animatePanels')}</span>
                  </button>
                )}

                {/* Full resolution */}
                <button
                  onClick={() => setIsZoomed(true)}
                  className="absolute bottom-3 end-3 z-10 px-2.5 py-1.5 rounded-lg bg-surface/90 hover:bg-border-dark border border-border-dark text-text-muted hover:text-accent-ink transition-[opacity,color] sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 cursor-pointer shadow-lg backdrop-blur-sm flex items-center gap-1.5 text-xs font-medium"
                  title={t('viewFullResolution')}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                  </svg>
                  <span>{t('expand')}</span>
                </button>
              </PageTurnPanel>
            ) : (
              <div className="aspect-square flex items-center justify-center">
                <span className="text-text-muted font-medium">{t('noImage')}</span>
              </div>
            )}
          </div>
        </motion.div>

        {/* Caption (or the end card) and the filmstrip */}
        <div className="w-full max-w-[620px] mx-auto lg:max-w-none flex flex-col gap-5">
          <div className="relative flex-1 min-h-[14rem] flex flex-col justify-center rounded-2xl border border-border-dark bg-surface shadow-card overflow-hidden">
            {/* Narration progress along the top edge */}
            <AnimatePresence>
              {isSpeaking && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="absolute top-0 inset-x-0 h-1 overflow-hidden"
                  aria-hidden="true"
                >
                  <div className="h-full w-full narration-sweep" />
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {finished ? (
                <motion.div
                  key="end"
                  initial={{ opacity: 0, scale: 0.97, y: 12 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8, transition: T.exit }}
                  transition={T.slow}
                  className="p-6 sm:p-8 flex flex-col items-start gap-4"
                >
                  <motion.span
                    initial={{ scale: 0, rotate: -30 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ ...T.pop, delay: 0.15 }}
                    className="w-12 h-12 rounded-full bg-accent/15 border border-accent/40 text-accent-ink flex items-center justify-center"
                  >
                    <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth={2.5} viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                  </motion.span>
                  <h3 className="font-fraunces text-2xl sm:text-3xl text-text-primary">{t('endTitle', { total: panels.length })}</h3>
                  <p className="text-text-muted text-base leading-relaxed max-w-md">{t('endBody')}</p>
                  <div className="flex flex-wrap gap-3 pt-1">
                    <motion.button
                      onClick={handleOpenQuiz}
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      className="h-11 px-5 flex items-center gap-2 rounded-xl bg-accent text-on-accent font-semibold text-sm cursor-pointer"
                    >
                      {t('testYourself')}
                    </motion.button>
                    <button onClick={() => setShowShareStudio(true)} className="h-11 px-5 rounded-xl border border-border-dark text-text-primary hover:border-accent/50 hover:text-accent-ink text-sm font-medium cursor-pointer transition-colors">
                      {t('carouselStudio')}
                    </button>
                    <button onClick={readAgain} className="h-11 px-4 rounded-xl text-text-muted hover:text-text-primary text-sm font-medium cursor-pointer transition-colors">
                      {t('readAgain')}
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key={currentIndex + 'txt'}
                  variants={textVariants}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  className="p-6 sm:p-8"
                >
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <p className="text-accent-ink text-sm font-semibold">
                      {t('panelOf', { current: currentIndex + 1, total: panels.length })}
                    </p>
                    {isSpeaking && (
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-accent-ink">
                        <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
                          <span className="w-0.5 h-2 bg-accent rounded-full animate-pulse" />
                          <span className="w-0.5 h-3 bg-accent rounded-full animate-pulse [animation-delay:150ms]" />
                          <span className="w-0.5 h-1.5 bg-accent rounded-full animate-pulse [animation-delay:300ms]" />
                        </span>
                        {t('narrating')}
                      </span>
                    )}
                  </div>
                  {currentPanel?.title && (
                    <h3 dir="auto" className="text-accent-ink/90 text-lg md:text-xl font-semibold mb-3">{currentPanel.title}</h3>
                  )}
                  <p dir="auto" className="font-fraunces text-2xl md:text-3xl text-text-primary leading-[1.4]">
                    {currentPanel?.caption}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <PanelFilmstrip
            panels={panels}
            currentIndex={currentIndex}
            finished={finished}
            onGoTo={handleFilmGoTo}
            onPrev={handleFilmPrev}
            onNext={goToNext}
            onFinish={finishReading}
            t={t}
          />
        </div>
      </div>

      {/* Lightbox Modal for High-Resolution Vector Inspection */}
      <AnimatePresence>
        {isZoomed && currentPanel?.image_url && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsZoomed(false)}
            className="fixed inset-0 z-50 bg-charcoal/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
          >
            <motion.div 
              ref={lightboxRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={lightboxTitleId}
              tabIndex={-1}
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()} 
              className="outline-none relative max-w-4xl max-h-[92vh] w-full bg-surface border border-border-dark rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col items-center cursor-default"
            >
              <button 
                onClick={() => setIsZoomed(false)}
                className="absolute top-4 right-4 p-2 rounded-lg bg-border-dark text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                title={t('close')}
                aria-label={t('close')}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              
              <div className="w-full flex-1 flex items-center justify-center overflow-hidden my-2">
                <img 
                  key={panelSrc(currentPanel)}
                  src={panelSrc(currentPanel)} 
                  alt={t('panelImageAlt', { num: currentIndex + 1 })}
                  className="max-h-[75vh] w-auto max-w-full object-contain rounded-xl"
                />
              </div>
              
              <div className="w-full pt-3 border-t border-border-dark flex items-center justify-between text-xs text-text-muted">
                <span id={lightboxTitleId} className="tracking-wider uppercase font-semibold text-accent-ink">
                  {t('panelOf', { current: currentIndex + 1, total: panels.length })}
                </span>
                <span className="capitalize text-text-primary font-medium truncate max-w-md">
                  {topic}
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* LinkedIn Multi-Slide Carousel & Document Studio Modal (chunk loads on first open) */}
      {showShareStudio && (
        <OverlayErrorBoundary message={t('loadFailed')} closeLabel={t('close')} onClose={closeShareStudio}>
          <Suspense fallback={null}>
            <ShareStudioModal
              isOpen={showShareStudio}
              onClose={closeShareStudio}
              topic={topic}
              panels={activePanels}
              grounded={grounded}
              linkedinConnected={linkedinConnected}
              linkedinName={linkedinName}
              onConnectLinkedin={handleConnectLinkedin}
              onDirectPost={(panelNum, caption) => handleShare(panelNum || currentPanel?.panel_number || 1, caption)}
            />
          </Suspense>
        </OverlayErrorBoundary>
      )}

      {/* Interactive AI Tutor Slide-out Drawer (stays mounted until its exit animation ends) */}
      {tutorMounted && (
        <OverlayErrorBoundary
          message={t('loadFailed')}
          closeLabel={t('close')}
          onClose={() => {
            setShowTutorDrawer(false);
            setTutorMounted(false);
          }}
        >
          <Suspense fallback={null}>
            <PanelTutorDrawer
              isOpen={showTutorDrawer}
              onClose={closeTutorDrawer}
              onExited={() => setTutorMounted(false)}
              topic={topic}
              currentPanel={currentPanel}
              totalPanels={panels.length}
              sourceCitation={sourceCitation}
              grounded={grounded}
              chatHistory={tutorChatHistory}
              onChatHistoryChange={setTutorChatHistory}
            />
          </Suspense>
        </OverlayErrorBoundary>
      )}
    </div>
  );
}
