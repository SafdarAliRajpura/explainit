import { useLanguage } from '../hooks/useLanguage';
import LanguageSwitcher from './LanguageSwitcher';
import ThemeToggle from './ui/ThemeToggle';
import { useState, useEffect, useRef } from 'react';

import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { T } from '../config/motion';

import ComicReader from './ComicReader';
import GenerationProgress from './GenerationProgress';
import TourVideoModal from './TourVideoModal';
import HeroVisual from './home/HeroVisual';
import { ExampleGallery, ClosingCta, SiteFooter } from './home/HomeSections';
import HowItWorks3D from './home/HowItWorks3D';
import FeatureRing from './home/FeatureRing';
import TopicUniverse from './home/TopicUniverse';
import { SAMPLE_COMICS, withAbsoluteUrls } from '../config/samples';
import { INITIAL_PROGRESS, applyProgressEvent } from '../config/generationProgress';
import { preloadLoadingScene } from './loading3d/capability';

// How long the loading scene plays its "ready" move before the reader opens
const HANDOFF_MS = 900;
import { API_ENDPOINTS, readErrorDetail } from '../config/api';
import StatusScreen from './ui/StatusScreen';

const GENERATE_TIMEOUT_MS = 150000; // script + three illustrated panels; drawing can take up to ~80s

// Only these source types are real documents; anything else is an LLM-written summary.
const GROUNDED_SOURCE_TYPES = ['local_document', 'wikipedia'];



const TRENDING_TOPICS = [
  { label: 'Quantum Computing', icon: '⚛️' },
  { label: 'How mRNA Vaccines Work', icon: '🧬' },
  { label: 'Transformer Attention', icon: '🧠' },
  { label: 'Black Hole Event Horizons', icon: '🕳️' },
  { label: 'CRISPR Gene Editing', icon: '🌿' },
  { label: 'Nuclear Fusion Energy', icon: '⚡' },
];

// Types example topics into the empty prompt box, one letter at a time.
function useTypewriter(words, enabled) {
  const [text, setText] = useState('');

  useEffect(() => {
    if (!enabled || words.length === 0) return;
    let word = 0;
    let length = 0;
    let deleting = false;
    let timer;
    const tick = () => {
      const current = words[word];
      length += deleting ? -1 : 1;
      setText(current.slice(0, length));
      let delay = deleting ? 35 : 70;
      if (!deleting && length === current.length) {
        deleting = true;
        delay = 1600;
      } else if (deleting && length === 0) {
        deleting = false;
        word = (word + 1) % words.length;
        delay = 400;
      }
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, 600);
    return () => {
      clearTimeout(timer);
      setText('');
    };
  }, [words, enabled]);

  return enabled ? text : '';
}

const TYPEWRITER_TOPICS = TRENDING_TOPICS.map((item) => item.label);

function AmbientBackground() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 ambient-grid" />
      <div className="ambient-blob left-[10%] top-[8%] h-[38vw] w-[38vw] max-h-[520px] max-w-[520px] bg-accent/20" />
      <div className="ambient-blob right-[6%] top-[30%] h-[30vw] w-[30vw] max-h-[420px] max-w-[420px] bg-rose-500/10" />
      <div className="ambient-blob left-[35%] bottom-[-10%] h-[34vw] w-[34vw] max-h-[460px] max-w-[460px] bg-indigo-500/10" />
    </div>
  );
}

export default function Hero() {
  const { t, activeLang } = useLanguage();
  const reduceMotion = useReducedMotion();
  const [inputFocused, setInputFocused] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [promptTab, setPromptTab] = useState('topic'); // 'topic' | 'notes'
  const [dragActive, setDragActive] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const topicInputRef = useRef(null);

  const [topic, setTopic] = useState('');

  const [status, setStatus] = useState('idle'); // 'idle', 'loading', 'success', 'refused', 'error'
  const [finishing, setFinishing] = useState(false); // comic ready, loading scene playing its last move

  const [panels, setPanels] = useState([]);
  const [sourceCitation, setSourceCitation] = useState(null);
  const [grounded, setGrounded] = useState(false);
  const generateControllerRef = useRef(null);

  const [errorMessage, setErrorMessage] = useState('');
  const [errorTitleKey, setErrorTitleKey] = useState('connectionError');

  const [progress, setProgress] = useState(INITIAL_PROGRESS);

  // The example topics are English, so only type them into an English UI
  const typedExample = useTypewriter(
    TYPEWRITER_TOPICS,
    status === 'idle' && !topic && !inputFocused && !reduceMotion && (activeLang?.code || 'en') === 'en'
  );

  const [uploadStatus, setUploadStatus] = useState('idle'); // 'idle', 'uploading', 'success', 'error'

  const [uploadedFilename, setUploadedFilename] = useState('');

  const [uploadMessage, setUploadMessage] = useState('');

  const handleGenerate = async (overrideTopic) => {
    const topicToUse = (typeof overrideTopic === 'string' ? overrideTopic : topic).trim();
    if (!topicToUse) return;

    generateControllerRef.current?.abort();
    const controller = new AbortController();
    generateControllerRef.current = controller;
    let timedOut = false;
    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, GENERATE_TIMEOUT_MS);

    preloadLoadingScene();
    setFinishing(false);
    setStatus('loading');
    setProgress(INITIAL_PROGRESS);
    setErrorMessage('');
    setPanels([]);
    setSourceCitation(null);
    setGrounded(false);

    try {
      const response = await fetch(API_ENDPOINTS.GENERATE_STREAM, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topicToUse,
          style: 'comic'
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const detail = await readErrorDetail(response);
        setErrorTitleKey('generationFailed');
        setErrorMessage(detail || t('serverError'));
        setStatus('error');
        return;
      }

      // Newline-delimited JSON: progress events, then one "done" or "error" event
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalEvent = null;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newline;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (!line) continue;
          let event;
          try {
            event = JSON.parse(line);
          } catch {
            continue;
          }
          if (event.stage === 'done' || event.stage === 'error') {
            finalEvent = event;
          } else {
            setProgress((prev) => applyProgressEvent(prev, event));
          }
        }
      }

      if (!finalEvent) {
        setErrorTitleKey('connectionError');
        setErrorMessage(t('serverUnreachable'));
        setStatus('error');
        return;
      }
      if (finalEvent.stage === 'error') {
        setErrorTitleKey('generationFailed');
        setErrorMessage(typeof finalEvent.detail === 'string' && finalEvent.detail ? finalEvent.detail : t('serverError'));
        setStatus('error');
        return;
      }

      const data = finalEvent.result || {};
      const citation = data.source_citation || null;
      const sourceType = citation?.source_type;
      const isGrounded = data.grounded === true
        && (!sourceType || GROUNDED_SOURCE_TYPES.includes(sourceType));

      if (Array.isArray(data.panels) && data.panels.length > 0) {
        setPanels(data.panels);
        setSourceCitation(citation);
        setGrounded(isGrounded);
        // Start fetching the panel images now, so the reader opens with them ready
        data.panels.forEach((p) => {
          [p.image_url, p.static_image_url].forEach((src) => {
            if (src) new Image().src = src;
          });
        });
        // Let the loading scene show every panel finished, then open the reader
        setProgress((prev) => ({ ...prev, stage: 'drawing', panelsDone: prev.panelsTotal }));
        setFinishing(true);
        await new Promise((resolve) => setTimeout(resolve, HANDOFF_MS));
        if (generateControllerRef.current !== controller) return;
        setFinishing(false);
        setStatus('success');
      } else {
        setErrorMessage(data.message || data.detail || t('couldNotGround'));
        setStatus('refused');
      }
    } catch (err) {
      // A newer request replaced this one: leave its state alone
      if (err?.name === 'AbortError' && !timedOut) return;
      setErrorTitleKey('connectionError');
      setErrorMessage(timedOut ? t('requestTimedOut') : t('serverUnreachable'));
      setStatus('error');
    } finally {
      clearTimeout(timeoutId);
      if (generateControllerRef.current === controller) {
        generateControllerRef.current = null;
      }
    }
  };

  // The sticky header gets a background once the page scrolls
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Abort any in-flight generation on unmount
  useEffect(() => () => generateControllerRef.current?.abort(), []);

  const handleSelectTrending = (trendingTopic) => {
    setTopic(trendingTopic);
    handleGenerate(trendingTopic);
  };



  const uploadFile = async (file) => {
    if (!file) return;
    setUploadStatus('uploading');
    setUploadMessage('');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const response = await fetch(API_ENDPOINTS.UPLOAD_SOURCE, {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setUploadStatus('success');
        setUploadedFilename(data.filename || file.name);
        setUploadMessage(data.message || '');
        // Notes are ready: go back to the topic box to ask about them
        setPromptTab('topic');
      } else {
        setUploadStatus('error');
        setUploadMessage(data.message || t('uploadFailed'));
      }
    } catch {
      setUploadStatus('error');
      setUploadMessage(t('uploadFailed'));
    }
  };

  const handleFileUpload = async (e) => {
    await uploadFile(e.target.files?.[0]);
    // Reset the input so the same file can be uploaded again
    e.target.value = '';
  };

  // Open a saved example comic straight in the reader, no generation needed
  const openSample = (index) => {
    const sample = withAbsoluteUrls(SAMPLE_COMICS[index]);
    generateControllerRef.current?.abort();
    setFinishing(false);
    setTopic(sample.topic);
    setPanels(sample.panels);
    setSourceCitation(sample.source_citation);
    setGrounded(sample.grounded === true && GROUNDED_SOURCE_TYPES.includes(sample.source_citation?.source_type));
    setStatus('success');
    window.scrollTo({ top: 0 });
  };

  const containerVariants = {

    hidden: { opacity: 0 },

    visible: {

      opacity: 1,

      transition: {

        staggerChildren: 0.15,

        delayChildren: 0.1,

      },

    },

  };



  const itemVariants = {

    hidden: { opacity: 0, y: 20 },

    visible: {

      opacity: 1,

      y: 0,

      transition: T.slow,

    },

  };



  // 1. IDLE STATE: the home page
  const heroCards = [
    { src: SAMPLE_COMICS[0].panels[0].static_image_url, index: 0 },
    { src: SAMPLE_COMICS[1].panels[0].static_image_url, index: 1 },
    { src: SAMPLE_COMICS[2].panels[0].static_image_url, index: 2 },
    { src: SAMPLE_COMICS[3].panels[1].static_image_url, index: 3 },
    { src: SAMPLE_COMICS[1].panels[1].static_image_url, index: 1 },
  ];

  const focusPrompt = () => {
    window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    setPromptTab('topic');
    setTimeout(() => topicInputRef.current?.focus({ preventScroll: true }), 450);
  };

  const tabClass = (active) =>
    `flex-1 sm:flex-none px-4 h-9 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
      active ? 'bg-surface-raised text-text-primary shadow-card' : 'text-text-muted hover:text-text-primary'
    }`;

  const renderIdle = () => (
    <motion.div
      key="idle"
      className="w-full max-w-7xl flex flex-col gap-20 sm:gap-28"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: T.exit }}
    >
      {/* Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-6 lg:gap-12 items-center lg:min-h-[calc(100svh-10rem)]">
        <motion.div className="text-center lg:text-start" variants={containerVariants} initial="hidden" animate="visible">
          <motion.p variants={itemVariants} className="inline-flex items-center gap-2 px-3 py-1 mb-6 rounded-full border border-border-dark bg-surface/70 text-xs font-medium text-text-muted">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="absolute inset-0 rounded-full bg-accent/60 animate-ping" />
              <span className="relative h-2 w-2 rounded-full bg-accent" />
            </span>
            {t('heroEyebrow')}
          </motion.p>
          <motion.h2
            className="text-4xl sm:text-5xl xl:text-[3.5rem] font-fraunces font-medium leading-[1.12] tracking-tight text-text-primary"
            variants={itemVariants}
          >
            {t('heroTitle1')}{' '}
            <motion.span
              className="italic text-accent-ink inline-block"
              initial={reduceMotion ? false : { opacity: 0, filter: 'blur(14px)', y: 8 }}
              animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
              transition={{ duration: 1.1, delay: 0.45, ease: 'easeOut' }}
            >
              {t('heroTitleHighlight')}
            </motion.span>
          </motion.h2>
          <motion.p className="mt-5 text-lg md:text-xl text-text-muted font-light max-w-xl mx-auto lg:mx-0" variants={itemVariants}>
            {t('heroSubtitle')}
          </motion.p>

          {/* Prompt card: ask a topic, or ground it in your own notes */}
          <motion.div variants={itemVariants} className="mt-8 w-full max-w-xl mx-auto lg:mx-0">
            <div className="group relative rounded-2xl p-px overflow-hidden shadow-[0_0_40px_rgba(232,163,61,0.12)] focus-within:shadow-[0_0_50px_rgba(232,163,61,0.25)] transition-shadow">
              <div className="absolute inset-[-100%] prompt-glow" aria-hidden="true" />
              <div className="absolute inset-0 rounded-2xl border border-border-dark group-has-[input:focus-visible]:border-2 group-has-[input:focus-visible]:border-accent/80 transition-colors" aria-hidden="true" />
              <div className="relative rounded-2xl bg-surface/95 backdrop-blur-md p-2">
                <div role="tablist" aria-label={t('tabTopic')} className="flex gap-1 p-1 mb-2 rounded-xl bg-charcoal/60 w-full sm:w-fit">
                  <button role="tab" type="button" aria-selected={promptTab === 'topic'} onClick={() => setPromptTab('topic')} className={tabClass(promptTab === 'topic')}>
                    {t('tabTopic')}
                  </button>
                  <button role="tab" type="button" aria-selected={promptTab === 'notes'} onClick={() => setPromptTab('notes')} className={tabClass(promptTab === 'notes')}>
                    {t('tabNotes')}
                  </button>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  {promptTab === 'topic' ? (
                    <motion.div key="topic" role="tabpanel" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6, transition: T.exit }} transition={T.base}>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <div className="relative flex-1">
                          <input
                            ref={topicInputRef}
                            type="text"
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                            onFocus={() => { setInputFocused(true); preloadLoadingScene(); }}
                            onBlur={() => setInputFocused(false)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleGenerate();
                            }}
                            aria-label={t('inputPlaceholder')}
                            placeholder={typedExample ? '' : t('inputPlaceholder')}
                            className="w-full bg-transparent text-text-primary placeholder-text-muted rounded-xl px-4 py-4 text-lg focus:outline-none"
                          />
                          {typedExample && (
                            <span className="pointer-events-none absolute inset-y-0 start-4 flex items-center text-lg text-text-muted" aria-hidden="true">
                              {typedExample}
                              <span className="type-caret" />
                            </span>
                          )}
                        </div>
                        <motion.button
                          onClick={() => handleGenerate()}
                          whileHover={{ scale: 1.02, filter: 'brightness(1.1)' }}
                          whileTap={{ scale: 0.98 }}
                          className="group inline-flex items-center justify-center gap-2 bg-accent text-on-accent font-medium text-lg px-7 py-4 rounded-xl cursor-pointer transition-colors"
                        >
                          {t('explainIt')}
                          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                          </svg>
                        </motion.button>
                      </div>
                      {uploadStatus === 'success' && (
                        <p className="px-3 pt-2 pb-1 text-xs text-accent-ink text-start">{t('notesReady', { name: uploadedFilename })}</p>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div key="notes" role="tabpanel" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6, transition: T.exit }} transition={T.base}>
                      <label
                        onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
                        onDragLeave={() => setDragActive(false)}
                        onDrop={(e) => {
                          e.preventDefault();
                          setDragActive(false);
                          uploadFile(e.dataTransfer.files?.[0]);
                        }}
                        className={`flex flex-col items-center justify-center gap-2 min-h-[7.5rem] px-4 py-5 rounded-xl border-2 border-dashed text-center transition-colors ${
                          uploadStatus === 'uploading' ? 'cursor-wait border-accent/50' : dragActive ? 'border-accent bg-accent/5 cursor-copy' : 'border-border-dark hover:border-accent/50 cursor-pointer'
                        }`}
                      >
                        <input type="file" className="sr-only" accept=".txt,.pdf" onChange={handleFileUpload} disabled={uploadStatus === 'uploading'} />
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} className="w-7 h-7 text-accent-ink" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                        </svg>
                        <span className="text-sm text-text-primary">{uploadStatus === 'uploading' ? t('uploading') : t('dropNotes')}</span>
                        <span className="text-xs text-text-muted">{t('groundInNotes')}</span>
                        {uploadStatus === 'error' && <span role="alert" className="text-xs text-red-400">{uploadMessage}</span>}
                      </label>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>

          {/* Trending topics */}
          <motion.div variants={itemVariants} className="mt-6 flex flex-col items-center lg:items-start gap-2">
            <span className="text-xs font-semibold text-text-muted/80">{t('trending')}</span>
            <div className="flex flex-wrap justify-center lg:justify-start gap-2 max-w-xl">
              {TRENDING_TOPICS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleSelectTrending(item.label)}
                  className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/80 hover:bg-surface-raised border border-border-dark hover:border-accent/60 text-xs text-text-muted hover:text-text-primary transition-all cursor-pointer active:scale-95"
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span className="font-medium group-hover:text-accent-ink transition-colors">{item.label}</span>
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ ...T.slow, delay: 0.3 }}>
          <HeroVisual cards={heroCards} onOpen={openSample} />
        </motion.div>
      </section>

      <ExampleGallery samples={SAMPLE_COMICS} onOpen={openSample} t={t} />
      <TopicUniverse
        t={t}
        onPick={(picked) => {
          window.scrollTo({ top: 0 });
          handleSelectTrending(picked);
        }}
      />
      <HowItWorks3D t={t} />
      <FeatureRing t={t} onOpenTour={() => setTourOpen(true)} />
      <ClosingCta t={t} onStart={focusPrompt} />
    </motion.div>
  );

  // 2. LOADING STATE: real progress streamed from the backend

  const renderLoading = () => <GenerationProgress key="loading" progress={progress} finishing={finishing} topic={topic.trim()} onOpenTour={() => setTourOpen(true)} />;



  // 3. REFUSED STATE: no real source was found for the topic
  const backIcon = (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 rtl:-scale-x-100" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
    </svg>
  );
  const goHome = (tab = 'topic') => {
    setPromptTab(tab);
    setStatus('idle');
    setTimeout(() => topicInputRef.current?.focus(), 350);
  };

  const renderRefused = () => (
    <StatusScreen
      key="refused"
      kind="search"
      eyebrow={t('topicNotGrounded')}
      title={topic || undefined}
      message={errorMessage}
      secondary={{ label: t('useNotesInstead'), onClick: () => goHome('notes') }}
      primary={{ label: t('searchAnotherTopic'), icon: backIcon, onClick: () => goHome('topic') }}
    />
  );

  // 4. ERROR STATE: the server failed or could not be reached
  const renderError = () => (
    <StatusScreen
      key="error"
      kind="error"
      eyebrow={t(errorTitleKey)}
      title={t('errorTitle')}
      message={errorMessage}
      secondary={{ label: t('changeTopic'), onClick: () => goHome('topic') }}
      primary={topic.trim()
        ? {
          label: t('tryAgain'),
          icon: (
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992V4.356M2.985 19.644v-4.992h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182" />
            </svg>
          ),
          onClick: () => handleGenerate(topic),
        }
        : undefined}
    >
      <p className="mt-6 text-xs text-text-muted/80">{t('errorHint')}</p>
    </StatusScreen>
  );

  // 5. SUCCESS STATE

  const renderSuccess = () => (

    <motion.div

      key="success"

      initial={{ opacity: 0 }}

      animate={{ opacity: 1 }}

      exit={{ opacity: 0 }}

      className="w-full max-w-7xl"

    >

      <ComicReader 

        panels={panels} 

        topic={topic}
        sourceCitation={sourceCitation}
        grounded={grounded}

                onReset={() => {
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            window.speechSynthesis.cancel();
          }
          setStatus('idle');
          setTopic('');
          setPanels([]);
          setSourceCitation(null);
          setGrounded(false);
        }} 

      />

    </motion.div>

  );



  return (

    <div className="relative min-h-screen bg-charcoal text-text-primary font-inter flex flex-col">

      {(status === 'idle' || status === 'loading') && <AmbientBackground />}

      {/* Top Bar */}

      <header
        className={`sticky top-0 z-20 w-full transition-[background-color,border-color,backdrop-filter] duration-300 border-b ${
          scrolled ? 'bg-charcoal/80 backdrop-blur-xl border-border-dark' : 'bg-transparent border-transparent'
        }`}
      >
        <div className={`max-w-7xl mx-auto px-4 flex items-center justify-between gap-4 transition-[padding] duration-300 ${scrolled ? 'py-3' : 'py-5 sm:py-6'}`}>
          <h1 className="font-fraunces text-2xl font-medium tracking-wide">
            {status === 'idle' ? (
              'ExplainIT'
            ) : (
              <button type="button" onClick={() => setStatus('idle')} className="cursor-pointer hover:text-accent-ink transition-colors">ExplainIT</button>
            )}
          </h1>
          {status === 'idle' && (
            <nav aria-label="ExplainIT" className="hidden md:flex items-center gap-1 text-sm">
              {[['examples', 'navExamples'], ['explore', 'navExplore'], ['how', 'navHow'], ['features', 'navFeatures']].map(([id, key]) => (
                <a key={id} href={`#${id}`} className="px-3 py-2 rounded-lg text-text-muted hover:text-text-primary hover:bg-surface/70 transition-colors">
                  {t(key)}
                </a>
              ))}
            </nav>
          )}
          <div className="flex items-center gap-2">
            {status === 'idle' && (
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full border border-border-dark bg-surface/70 text-xs font-medium text-text-muted hover:text-text-primary hover:border-accent/50 transition-colors cursor-pointer"
                aria-label={t('tourButton')}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="w-3 h-3 text-accent-ink rtl:-scale-x-100" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
                {t('tourShort')}
              </button>
            )}
            <ThemeToggle />
            {status !== 'success' && <LanguageSwitcher />}
          </div>
        </div>
      </header>



      {/* Main Content */}

      <main className="relative flex-1 flex flex-col items-center justify-center px-4 pt-2 pb-16 sm:pb-24">

        <AnimatePresence mode="wait">

          {status === 'idle' && renderIdle()}

          {status === 'loading' && renderLoading()}

          {status === 'refused' && renderRefused()}

          {status === 'error' && renderError()}

          {status === 'success' && renderSuccess()}

        </AnimatePresence>

      </main>

      {status === 'idle' && <SiteFooter t={t} />}

      <AnimatePresence>
        {tourOpen && <TourVideoModal onClose={() => setTourOpen(false)} />}
      </AnimatePresence>

    </div>

  );

}

