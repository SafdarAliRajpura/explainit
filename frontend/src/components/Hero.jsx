import { useLanguage } from '../hooks/useLanguage';
import LanguageSwitcher from './LanguageSwitcher';
import { useState, useEffect, useRef } from 'react';

import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';

import ComicReader from './ComicReader';
import GenerationProgress from './GenerationProgress';
import TourVideoModal from './TourVideoModal';
import { INITIAL_PROGRESS, applyProgressEvent } from '../config/generationProgress';
import { API_ENDPOINTS, readErrorDetail } from '../config/api';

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

  const [topic, setTopic] = useState('');

  const [status, setStatus] = useState('idle'); // 'idle', 'loading', 'success', 'refused', 'error'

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

  // Abort any in-flight generation on unmount
  useEffect(() => () => generateControllerRef.current?.abort(), []);

  const handleSelectTrending = (trendingTopic) => {
    setTopic(trendingTopic);
    handleGenerate(trendingTopic);
  };



  const handleFileUpload = async (e) => {

    const file = e.target.files?.[0];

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

      } else {

        setUploadStatus('error');

        setUploadMessage(data.message || t('uploadFailed'));

      }

    } catch {

      setUploadStatus('error');

      setUploadMessage(t('uploadFailed'));

    }

    

    // Reset file input value so same file can be uploaded again if needed

    e.target.value = '';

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

      transition: { duration: 0.6, ease: "easeOut" },

    },

  };



  // 1. IDLE STATE

  const renderIdle = () => (

    <motion.div 

      className="w-full max-w-4xl text-center space-y-6"

      variants={containerVariants}

      initial="hidden"

      animate="visible"

      key="idle"

    >

      <motion.h2 

        className="text-4xl md:text-5xl lg:text-6xl font-fraunces font-medium leading-[1.15] tracking-tight text-text-primary"

        variants={itemVariants}

      >

        {t('heroTitle1')}{' '}
        <motion.span
          className="italic text-accent inline-block"
          initial={reduceMotion ? false : { opacity: 0, filter: 'blur(14px)', y: 8 }}
          animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
          transition={{ duration: 1.1, delay: 0.45, ease: 'easeOut' }}
        >
          {t('heroTitleHighlight')}
        </motion.span>

      </motion.h2>



      <motion.p 

        className="text-lg md:text-xl text-text-muted font-light max-w-2xl mx-auto"

        variants={itemVariants}

      >

        {t('heroSubtitle')}

      </motion.p>



      <motion.div 

        className="w-full max-w-xl mx-auto pt-10 flex flex-col gap-8"

        variants={itemVariants}

      >

        {/* Prompt box: a light travels around its border */}
        <div className="relative rounded-2xl p-px overflow-hidden shadow-[0_0_40px_rgba(232,163,61,0.12)] focus-within:shadow-[0_0_50px_rgba(232,163,61,0.25)] transition-shadow">
          <div className="absolute inset-[-100%] prompt-glow" aria-hidden="true" />
          <div className="absolute inset-0 rounded-2xl border border-border-dark" aria-hidden="true" />
          <div className="relative flex flex-col sm:flex-row gap-2 rounded-2xl bg-surface/95 backdrop-blur-md p-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleGenerate();
                }}
                aria-label={t('inputPlaceholder')}
                placeholder={typedExample ? '' : t('inputPlaceholder')}
                className="w-full bg-transparent text-text-primary placeholder-text-muted rounded-xl px-5 py-4 text-lg focus:outline-none"
              />
              {typedExample && (
                <span className="pointer-events-none absolute inset-y-0 start-5 flex items-center text-lg text-text-muted" aria-hidden="true">
                  {typedExample}
                  <span className="type-caret" />
                </span>
              )}
            </div>
            <motion.button
              onClick={() => handleGenerate()}
              whileHover={{ scale: 1.02, filter: "brightness(1.1)" }}
              whileTap={{ scale: 0.98 }}
              className="group inline-flex items-center justify-center gap-2 bg-accent text-charcoal font-medium text-lg px-7 py-4 rounded-xl cursor-pointer transition-colors"
            >
              {t('explainIt')}
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 transition-transform group-hover:translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:-translate-x-0.5" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
              </svg>
            </motion.button>
          </div>
        </div>

        {/* Trending Topic Pills */}
        <div className="flex flex-col items-center gap-2 -mt-4">
          <div className="flex items-center gap-1.5 text-xs text-text-muted">
            <span className="text-accent text-xs">✨</span>
            <span className="text-[11px] uppercase tracking-wider font-semibold text-text-muted/80">
              {t('trending')}:
            </span>
          </div>
          <div className="flex flex-wrap justify-center gap-2 max-w-xl">
            {TRENDING_TOPICS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleSelectTrending(item.label)}
                className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface/80 hover:bg-[#1C2028] border border-border-dark hover:border-accent/60 text-xs text-text-muted hover:text-text-primary transition-all cursor-pointer shadow-sm hover:shadow-[0_0_12px_rgba(232,163,61,0.15)] active:scale-95"
              >
                <span>{item.icon}</span>
                <span className="font-medium group-hover:text-accent transition-colors">{item.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Product tour */}
        <button
          type="button"
          onClick={() => setTourOpen(true)}
          className="group mx-auto flex items-center gap-4 rounded-2xl border border-border-dark bg-surface/70 hover:bg-surface hover:border-accent/50 p-2 pe-5 text-start transition-all cursor-pointer hover:shadow-[0_0_24px_rgba(232,163,61,0.15)]"
        >
          <span className="relative h-14 w-24 shrink-0 overflow-hidden rounded-xl border border-border-dark">
            <img src="/tour/poster.jpg" alt="" className="h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity" />
            <span className="absolute inset-0 flex items-center justify-center bg-black/30">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-charcoal shadow-[0_0_14px_rgba(232,163,61,0.7)] group-hover:scale-110 transition-transform">
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5 ms-0.5 rtl:-scale-x-100" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
              </span>
            </span>
          </span>
          <span>
            <span className="block text-sm font-medium text-text-primary group-hover:text-accent transition-colors">{t('tourButton')}</span>
            <span className="block text-xs text-text-muted">{t('tourButtonSub')}</span>
          </span>
        </button>

{/* Upload Section */}

        <div className="flex flex-col items-center gap-4 border-t border-border-dark pt-6 w-full relative">

          <div className="absolute -top-3 px-4 bg-charcoal text-xs text-text-muted uppercase tracking-wider">{t('or')}</div>

          

          <p className="text-sm text-text-muted font-light mt-2">{t('groundInNotes')}</p>

          

          <div className="flex flex-col items-center gap-2">

            <label className={`

              relative flex items-center justify-center gap-2 px-5 py-2.5 

              bg-surface border border-border-dark rounded-lg 

              transition-all duration-300 text-sm shadow-sm

              ${uploadStatus === 'uploading' ? 'opacity-80 cursor-wait' : 'hover:border-accent/60 hover:text-text-primary text-text-muted cursor-pointer hover:shadow-[0_0_10px_rgba(232,163,61,0.1)]'}

            `}>

              <input 

                type="file" 

                className="hidden" 

                accept=".txt,.pdf"

                onChange={handleFileUpload}

                disabled={uploadStatus === 'uploading'}

              />

              

              {uploadStatus === 'uploading' ? (

                <>

                  <div className="w-2.5 h-2.5 rounded-full bg-accent animate-pulse" />

                  <span className="text-text-primary">{t('uploading')}</span>

                </>

              ) : (

                <span>{t('uploadTxtPdf')}</span>

              )}

            </label>



            {uploadStatus === 'success' && (

              <motion.p 

                initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }}

                className="text-accent text-xs font-medium tracking-wide mt-2"

              >

                {t('uploadSuccess', { name: uploadedFilename })}

              </motion.p>

            )}

            

            {uploadStatus === 'error' && (

              <motion.p 

                initial={{ opacity: 0, y: -5 }} animate={{ opacity: 1, y: 0 }}

                className="text-red-400/80 text-xs font-light mt-2"

              >

                {uploadMessage}

              </motion.p>

            )}

          </div>

        </div>

      </motion.div>

    </motion.div>

  );



  // 2. LOADING STATE: real progress streamed from the backend

  const renderLoading = () => <GenerationProgress key="loading" progress={progress} topic={topic.trim()} onOpenTour={() => setTourOpen(true)} />;



  // 3. REFUSED STATE

  const renderRefused = () => (

    <motion.div

      key="refused"

      initial={{ opacity: 0, scale: 0.95, y: 20 }}

      animate={{ opacity: 1, scale: 1, y: 0 }}

      exit={{ opacity: 0, scale: 0.95, y: -20 }}

      transition={{ duration: 0.4, ease: "easeOut" }}

      className="w-full max-w-2xl relative"

    >

      <div className="absolute inset-0 bg-accent/5 rounded-3xl blur-2xl" />

      <div className="relative flex flex-col items-center text-center p-10 md:p-14 bg-surface border border-border-dark rounded-3xl shadow-xl overflow-hidden">

        {/* Subtle top edge glow */}

        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-3/4 h-px bg-gradient-to-r from-transparent via-accent/30 to-transparent" />

        

        {/* Icon */}

        <div className="mb-8 relative">

          <div className="absolute inset-0 bg-accent/20 rounded-full blur-xl" />

          <div className="relative bg-charcoal p-4 rounded-2xl border border-border-dark text-accent shadow-[0_0_15px_rgba(232,163,61,0.15)]">

            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-8 h-8">

              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m3.75 9v6m3-3H9m1.5-12H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />

            </svg>

          </div>

        </div>



        <p className="text-accent text-xs font-semibold tracking-[0.2em] uppercase mb-4">{t('topicNotGrounded')}</p>

        <p className="text-xl md:text-2xl text-text-primary font-fraunces leading-relaxed max-w-lg mb-10">

          {errorMessage}

        </p>



        <motion.button 

          onClick={() => setStatus('idle')}

          whileHover={{ scale: 1.02 }}

          whileTap={{ scale: 0.98 }}

          className="group relative flex items-center justify-center gap-3 px-8 py-3.5 border border-border-dark bg-charcoal text-text-muted rounded-xl overflow-hidden cursor-pointer shadow-sm hover:border-text-muted hover:text-text-primary transition-all duration-300"

        >

          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4 group-hover:-translate-x-1 rtl:-scale-x-100 rtl:group-hover:translate-x-1 transition-transform duration-300">

            <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />

          </svg>

          <span className="text-sm font-medium tracking-wide relative z-10">{t('searchAnotherTopic')}</span>

        </motion.button>

      </div>

    </motion.div>

  );



  // 4. ERROR STATE

  const renderError = () => (

    <motion.div

      key="error"

      initial={{ opacity: 0, y: 20 }}

      animate={{ opacity: 1, y: 0 }}

      exit={{ opacity: 0, y: -20 }}

      className="w-full max-w-xl text-center space-y-4"

    >

      <p className="text-red-400 text-sm font-semibold tracking-widest uppercase">{t(errorTitleKey)}</p>

      <p className="text-lg text-red-200/80 font-light">{errorMessage}</p>

      <button 

        onClick={() => setStatus('idle')}

        className="mt-8 text-sm text-text-primary underline hover:text-red-400 transition-colors cursor-pointer"

      >

        {t('tryAgain')}

      </button>

    </motion.div>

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

      <header className="relative z-20 w-full max-w-7xl mx-auto px-4 py-8 flex justify-between items-center">

        <h1 className="font-fraunces text-2xl font-medium tracking-wide">ExplainIT</h1>

        {status !== 'success' && <LanguageSwitcher />}

      </header>



      {/* Main Content */}

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-4 pb-24">

        <AnimatePresence mode="wait">

          {status === 'idle' && renderIdle()}

          {status === 'loading' && renderLoading()}

          {status === 'refused' && renderRefused()}

          {status === 'error' && renderError()}

          {status === 'success' && renderSuccess()}

        </AnimatePresence>

      </main>

      <AnimatePresence>
        {tourOpen && <TourVideoModal onClose={() => setTourOpen(false)} />}
      </AnimatePresence>

    </div>

  );

}

