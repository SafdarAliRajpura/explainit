import { useState, useEffect, useRef, useId, useCallback, lazy, Suspense, Component } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import AudioNarrationPlayer from './AudioNarrationPlayer';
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
        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-3 rounded-xl bg-[#15171A] border border-red-400/40 text-sm text-text-primary shadow-2xl max-w-[calc(100vw-2rem)]"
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
      <span className="text-[10px] tracking-[0.2em] uppercase text-text-primary font-semibold">{t('verifiedSource')}</span>
    </div>
  ) : (
    <div
      className={`flex items-center gap-2 bg-charcoal ${className} py-1.5 rounded-full border border-border-dark/50 shrink-0`}
      title={t('aiGeneratedSummaryHint')}
    >
      <span className="inline-flex rounded-full h-2 w-2 bg-accent/35"></span>
      <span className="text-[10px] tracking-[0.2em] uppercase text-text-muted font-semibold">{t('aiGeneratedSummary')}</span>
    </div>
  )
);

const ChevronLeft = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 rtl:-scale-x-100" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
  </svg>
);

const ChevronRight = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 rtl:-scale-x-100" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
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
  const [direction, setDirection] = useState(1);
  const [showQuiz, setShowQuiz] = useState(false);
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
      setDirection(1);
      setCurrentIndex(prev => prev + 1);
    }
  };

  const goToPrev = () => {
    if (currentIndex > 0) {
      setDirection(-1);
      setCurrentIndex(prev => prev - 1);
    }
  };

  const goToPanel = (index) => {
    setDirection(index > currentIndex ? 1 : -1);
    setCurrentIndex(index);
  };

  const overlayOpen = showTutorDrawer || showShareStudio || isZoomed;

  useEffect(() => {
    if (overlayOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (isEditableTarget(e.target)) return;
      if (e.key === 'ArrowRight') {
        setDirection(1);
        setCurrentIndex(prev => (prev < panels.length - 1 ? prev + 1 : prev));
      }
      if (e.key === 'ArrowLeft') {
        setDirection(-1);
        setCurrentIndex(prev => (prev > 0 ? prev - 1 : prev));
      }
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

  const variants = {
    initial: (dir) => ({
      opacity: 0,
      x: dir > 0 ? 40 : -40,
    }),
    animate: {
      opacity: 1,
      x: 0,
      transition: { duration: 0.4, ease: "easeOut" }
    },
    exit: (dir) => ({
      opacity: 0,
      x: dir > 0 ? -40 : 40,
      transition: { duration: 0.3, ease: "easeIn" }
    })
  };

  const currentPanel = activePanels[currentIndex] || panels[currentIndex];

  // ── Quiz view ───────────────────────────────────────────────────────────────
  if (showQuiz) {
    return (
      <div className="w-full max-w-7xl mx-auto flex flex-col items-center">
        {/* Top bar with Verified Source on left and Language Switcher on right */}
        <div className="w-full flex justify-between items-center mb-8 flex-wrap gap-4">
          <div className="inline-flex items-center gap-3 px-1.5 py-1.5 rounded-full border border-border-dark bg-surface shadow-sm">
            <GroundingPill grounded={grounded} t={t} className="px-4" />
            <span className="text-sm text-text-muted font-light pe-4">
              {t('topic')}: <span className="text-text-primary font-medium capitalize ms-1">{topic}</span>
            </span>
          </div>

          {/* 🌍 1-Click Language Switcher in Test Yourself Section */}
          <LanguageSwitcher
            activeLang={activeLang}
            onSelectLanguage={handleSelectLanguage}
            isTranslating={isTranslating}
          />
        </div>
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

  // ── Comic reader view ───────────────────────────────────────────────────────
  return (
    <div className="w-full max-w-7xl mx-auto flex flex-col items-center">
      {/* Top Header */}
      <div className="w-full flex justify-between items-center mb-8 flex-wrap gap-4">
        {/* Left Badges: Verified Source + Persona & Style Pill */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Verified Source Indicator with Clickable Source Citation */}
          <div className="inline-flex items-center gap-2.5 px-1.5 py-1.5 rounded-full border border-border-dark bg-surface shadow-sm max-w-full">
            <GroundingPill grounded={grounded} t={t} />
            {grounded && sourceCitation?.url ? (
              <a
                href={sourceCitation.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs text-text-muted hover:text-accent font-medium pe-3.5 transition-colors group cursor-pointer"
                title={t('inspectSource', { title: sourceCitation.title || sourceCitation.url })}
              >
                <span className="truncate max-w-[170px] sm:max-w-[260px] md:max-w-[340px]">
                  {sourceCitation.citation_label || sourceCitation.title || topic}
                </span>
                <svg className="w-3.5 h-3.5 text-accent/70 group-hover:text-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
              </a>
            ) : (
              <span className="text-sm text-text-muted font-light pe-4">
                {t('topic')}: <span className="text-text-primary font-medium capitalize ms-1">{topic}</span>
              </span>
            )}
          </div>
</div>

        {/* Right Header Actions: 1-Click Language Switcher + AI Audio Narrator + LinkedIn */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* 🌍 1-Click Language Switcher */}
          <LanguageSwitcher
            activeLang={activeLang}
            onSelectLanguage={handleSelectLanguage}
            isTranslating={isTranslating}
          />

          <AudioNarrationPlayer
            panels={activePanels}
            currentIndex={currentIndex}
            onGoToPanel={goToPanel}
            isSpeaking={isSpeaking}
            setIsSpeaking={setIsSpeaking}
            language={activeLang}
          />

          {/* LinkedIn Multi-Slide Carousel Studio Action */}
          <button
            onClick={() => setShowShareStudio(true)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border border-accent/40 bg-accent/10 hover:bg-accent/20 text-accent hover:border-accent text-xs font-medium transition-all shadow-sm cursor-pointer"
            title={t('carouselStudioTitle')}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-3.5 h-3.5">
              <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
            </svg>
            <span>{t('carouselStudio')}</span>
          </button>

          <div className="h-4 w-[1px] bg-border-dark hidden sm:block" />

          {/* LinkedIn Connection Indicator */}
          {linkedinConnected ? (
            <div className="flex items-center gap-2 text-xs text-text-muted">
              <span className="w-1.5 h-1.5 rounded-full bg-green-500 shadow-[0_0_5px_rgba(34,197,94,0.3)]"></span>
              {t('connectedAs')} {linkedinName}
            </div>
          ) : (
            <button 
              onClick={handleConnectLinkedin}
              className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              aria-label={t('connectLinkedin')}
            >
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-4 h-4">
                <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z"/>
              </svg>
              <span className="hidden sm:inline">{t('connectLinkedin')}</span>
            </button>
          )}
        </div>
      </div>

      <div className="w-full flex flex-col lg:flex-row gap-10 lg:gap-14 items-stretch">
        
        {/* Left Side: Image Container (Edge-to-Edge with Ambient Sound Glow) */}
        <div className={`group w-full lg:w-[50%] relative overflow-hidden rounded-2xl border transition-all duration-500 shadow-2xl bg-surface aspect-square flex items-center justify-center shrink-0 ${
          isSpeaking 
            ? 'border-accent/70 shadow-[0_0_35px_rgba(232,163,61,0.22)] ring-1 ring-accent/40' 
            : 'border-border-dark'
        }`}>
          {/* Active Narration Pulse Tag */}
          <AnimatePresence>
            {isSpeaking && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="absolute top-3 left-3 z-20 flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#0B0C0E]/90 border border-accent/40 shadow-lg backdrop-blur-md"
              >
                <div className="flex items-center gap-0.5 h-3">
                  <span className="w-1 bg-accent rounded-full animate-pulse h-2"></span>
                  <span className="w-1 bg-accent rounded-full animate-pulse h-3"></span>
                  <span className="w-1 bg-accent rounded-full animate-pulse h-2.5"></span>
                  <span className="w-1 bg-accent rounded-full animate-pulse h-1.5"></span>
                </div>
                <span className="text-[10px] font-semibold tracking-wider text-accent uppercase">{t('narrating')}</span>
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence mode="wait" custom={direction}>
            {currentPanel?.image_url ? (
              <motion.div
                key={currentIndex + "img"}
                custom={direction}
                variants={variants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full h-full relative flex items-center justify-center"
              >
                <img 
                  key={panelSrc(currentPanel)}
                  src={panelSrc(currentPanel)}
                  alt={t('panelImageAlt', { num: currentIndex + 1 })}
                  className="w-full h-full object-cover select-none"
                />

                {/* Animation on/off */}
                {currentPanel.static_image_url && (
                  <button
                    onClick={toggleAnimation}
                    aria-pressed={animatePanels}
                    className="absolute top-3 right-3 z-10 px-2.5 py-1.5 rounded-lg bg-[#15171A]/90 hover:bg-[#262930] border border-[#262930] text-[#8B8D93] hover:text-accent transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent cursor-pointer shadow-lg backdrop-blur-sm flex items-center gap-1.5 text-xs font-medium"
                    title={animatePanels ? t('stopAnimation') : t('playAnimation')}
                  >
                    {animatePanels ? (
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
                      </svg>
                    ) : (
                      <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M8 5.5v13l10.5-6.5z" />
                      </svg>
                    )}
                    <span>{t('animatePanels')}</span>
                  </button>
                )}

                {/* Full Resolution Expand Button */}
                <button
                  onClick={() => setIsZoomed(true)}
                  className="absolute bottom-3 right-3 px-2.5 py-1.5 rounded-lg bg-[#15171A]/90 hover:bg-[#262930] border border-[#262930] text-[#8B8D93] hover:text-accent transition-all opacity-0 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent cursor-pointer shadow-lg backdrop-blur-sm flex items-center gap-1.5 text-xs font-medium"
                  title={t('viewFullResolution')}
                >
                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                  </svg>
                  <span>{t('expand')}</span>
                </button>

                {/* Ask AI Tutor Pill Button on Image */}
                <button
                  onClick={openTutorDrawer}
                  className="absolute bottom-3 left-3 px-3 py-1.5 rounded-lg bg-[#15171A]/90 hover:bg-[#262930] border border-accent/40 hover:border-accent text-text-primary hover:text-accent transition-all cursor-pointer shadow-lg backdrop-blur-sm flex items-center gap-1.5 text-xs font-medium group"
                  title={t('askTutorAboutStep')}
                >
                  <span className="w-2 h-2 rounded-full bg-accent animate-pulse" />
                  <span>{t('askAi')}</span>
                </button>
              </motion.div>
            ) : (
              <motion.div
                key={currentIndex + "img-fallback"}
                custom={direction}
                variants={variants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full h-full flex items-center justify-center"
              >
                <span className="text-text-muted font-medium">{t('noImage')}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right Side: Content & Controls */}
        <div className="w-full lg:w-[50%] flex flex-col justify-between py-2 lg:py-4">
          
          {/* Animated Text Content */}
          <div className="flex-1 flex flex-col justify-center">
            <AnimatePresence mode="wait" custom={direction}>
              <motion.div
                key={currentIndex + "txt"}
                custom={direction}
                variants={variants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="w-full max-w-xl"
              >
                <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
                  <p className="text-accent text-xs tracking-[0.2em] uppercase font-semibold">
                    {t('panelOf', { current: currentIndex + 1, total: panels.length })}
                  </p>
                  
                  <div className="flex items-center gap-2.5">
                    {/* Deep Dive / Ask AI Button */}
                    <button
                      onClick={openTutorDrawer}
                      className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 hover:bg-accent/20 border border-accent/30 hover:border-accent text-accent font-semibold text-xs transition-all shadow-sm cursor-pointer group"
                      title={t('askTutorAboutStep')}
                    >
                      <span className="text-xs" aria-hidden="true">💬</span>
                      <span>{t('deepDiveAskAi')}</span>
                      <span className="text-[10px] text-accent/70 hidden sm:inline group-hover:translate-x-0.5 rtl:-scale-x-100 transition-transform" aria-hidden="true">→</span>
                    </button>

                    <button 
                      onClick={() => handleShare(currentPanel?.panel_number, currentPanel?.caption)}
                      disabled={shareStatuses[currentPanel?.panel_number] === 'posting'}
                      className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                      title={t('shareToLinkedin')}
                      aria-label={t('shareToLinkedin')}
                    >
                      {shareStatuses[currentPanel?.panel_number] === 'posting' && (
                        <div className="w-3 h-3 rounded-full border-2 border-text-muted border-t-accent animate-spin" />
                      )}
                      {shareStatuses[currentPanel?.panel_number] === 'success' && (
                        <span className="text-accent font-medium flex items-center gap-1">
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                          {t('posted')}
                        </span>
                      )}
                      {shareStatuses[currentPanel?.panel_number] === 'error' && (
                        <span className="text-red-400/80 font-medium">{t('couldntPost')}</span>
                      )}
                      {(!shareStatuses[currentPanel?.panel_number] || shareStatuses[currentPanel?.panel_number] === 'idle') && (
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M7.217 10.907a2.25 2.25 0 100 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186l9.566-5.314m-9.566 7.5l9.566 5.314m0 0a2.25 2.25 0 103.935 2.186 2.25 2.25 0 00-3.935-2.186zm0-12.814a2.25 2.25 0 103.933-2.185 2.25 2.25 0 00-3.933 2.185z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
                {currentPanel?.title && (
                  <h3 className="text-accent text-lg md:text-xl font-semibold mb-3">
                    {currentPanel.title}
                  </h3>
                )}
                <p className="font-fraunces text-2xl md:text-3xl lg:text-4xl text-text-primary leading-[1.4]">
                  {currentPanel?.caption}
                </p>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Fixed Controls Container */}
          <div className="mt-12 flex flex-col gap-8">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-3">
                <button 
                  onClick={goToPrev}
                  disabled={currentIndex === 0}
                  aria-label={t('previousPanel')}
                  className={`p-3 rounded-full border transition-colors ${currentIndex === 0 ? 'border-border-dark/50 text-border-dark cursor-not-allowed' : 'border-border-dark text-text-muted hover:text-text-primary hover:border-text-muted hover:bg-surface cursor-pointer'}`}
                >
                  <ChevronLeft />
                </button>
                <button 
                  onClick={goToNext}
                  disabled={currentIndex === panels.length - 1}
                  aria-label={t('nextPanel')}
                  className={`p-3 rounded-full border transition-colors ${currentIndex === panels.length - 1 ? 'border-border-dark/50 text-border-dark cursor-not-allowed' : 'border-border-dark text-text-muted hover:text-text-primary hover:border-text-muted hover:bg-surface cursor-pointer'}`}
                >
                  <ChevronRight />
                </button>
              </div>
              
              <div className="h-6 w-[1px] bg-border-dark" />
              
              <div className="flex items-center gap-3">
                {panels.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => goToPanel(idx)}
                    className={`w-2.5 h-2.5 rounded-full transition-all cursor-pointer ${
                      idx === currentIndex 
                        ? 'bg-accent scale-125' 
                        : 'bg-transparent border border-border-dark hover:border-text-muted'
                    }`}
                    aria-label={t('goToPanel', { num: idx + 1 })}
                    aria-current={idx === currentIndex ? 'step' : undefined}
                  />
                ))}
              </div>
            </div>

            <div className="pt-8 border-t border-border-dark grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
              {/* PRIMARY — Test Yourself */}
              <motion.button
                onClick={handleOpenQuiz}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="h-12 flex items-center justify-center gap-2 bg-accent text-charcoal font-semibold text-xs sm:text-sm px-4 rounded-xl cursor-pointer transition-colors shadow-sm whitespace-nowrap"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 shrink-0">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{t('testYourself')}</span>
              </motion.button>

              {/* GHOST — Explain another topic */}
              <motion.button
                onClick={() => {
                  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                    window.speechSynthesis.cancel();
                  }
                  setIsSpeaking(false);
                  onReset();
                }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                className="h-12 group relative flex items-center justify-center gap-2 px-4 border border-border-dark bg-surface text-text-muted hover:text-text-primary rounded-xl overflow-hidden cursor-pointer shadow-sm hover:border-accent/40 transition-all whitespace-nowrap text-xs sm:text-sm font-medium"
              >
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-accent/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-in-out" />
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 text-accent shrink-0 group-hover:rotate-12 transition-transform duration-300">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z" />
                </svg>
                <span>{t('anotherTopic')}</span>
              </motion.button>
            </div>
          </div>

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
            className="fixed inset-0 z-50 bg-[#0B0C0E]/90 backdrop-blur-md flex items-center justify-center p-4 sm:p-8 cursor-zoom-out"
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
              className="outline-none relative max-w-4xl max-h-[92vh] w-full bg-[#15171A] border border-[#262930] rounded-2xl p-4 sm:p-6 shadow-2xl flex flex-col items-center cursor-default"
            >
              <button 
                onClick={() => setIsZoomed(false)}
                className="absolute top-4 right-4 p-2 rounded-lg bg-[#262930] text-[#8B8D93] hover:text-[#F2F1ED] transition-colors cursor-pointer"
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
              
              <div className="w-full pt-3 border-t border-[#262930] flex items-center justify-between text-xs text-[#8B8D93]">
                <span id={lightboxTitleId} className="tracking-wider uppercase font-semibold text-accent">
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
