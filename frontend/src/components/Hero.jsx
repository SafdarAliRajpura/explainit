import { useLanguage } from '../hooks/useLanguage';
import LanguageSwitcher from './LanguageSwitcher';
import { useState, useEffect, useRef } from 'react';

import { motion, AnimatePresence } from 'framer-motion';

import ComicReader from './ComicReader';
import { API_ENDPOINTS, readErrorDetail } from '../config/api';



const LOADING_MESSAGES = [

  { key: 'loadingRetrieving' },

  { key: 'loadingScript' },

  { key: 'loadingIllustrating', params: { current: 1, total: 3 } },

  { key: 'loadingIllustrating', params: { current: 2, total: 3 } },

  { key: 'loadingIllustrating', params: { current: 3, total: 3 } }

];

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

export default function Hero() {
  const { t } = useLanguage();

  const [topic, setTopic] = useState('');

  const [status, setStatus] = useState('idle'); // 'idle', 'loading', 'success', 'refused', 'error'

  const [panels, setPanels] = useState([]);
  const [sourceCitation, setSourceCitation] = useState(null);
  const [grounded, setGrounded] = useState(false);
  const generateControllerRef = useRef(null);

  const [errorMessage, setErrorMessage] = useState('');
  const [errorTitleKey, setErrorTitleKey] = useState('connectionError');

  const [loadingIndex, setLoadingIndex] = useState(0);



  const [uploadStatus, setUploadStatus] = useState('idle'); // 'idle', 'uploading', 'success', 'error'

  const [uploadedFilename, setUploadedFilename] = useState('');

  const [uploadMessage, setUploadMessage] = useState('');

  // Cycle loading messages
  useEffect(() => {
    if (status !== 'loading') {
      return;
    }

    const interval = setInterval(() => {
      setLoadingIndex((prev) => (prev + 1) % LOADING_MESSAGES.length);
    }, 4500);

    return () => {
      clearInterval(interval);
      setLoadingIndex(0);
    };
  }, [status]);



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
    setErrorMessage('');
    setPanels([]);
    setSourceCitation(null);
    setGrounded(false);

    try {
      const response = await fetch(API_ENDPOINTS.GENERATE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          topic: topicToUse,
          style: 'comic'
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await readErrorDetail(response);
        setErrorTitleKey('generationFailed');
        setErrorMessage(detail || t('serverError'));
        setStatus('error');
        return;
      }

      const data = await response.json();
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

        {t('heroTitle1')} <span className="italic text-accent">{t('heroTitleHighlight')}</span>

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

        <div className="flex flex-col sm:flex-row gap-4">

          <input

            type="text"

            value={topic}

            onChange={(e) => setTopic(e.target.value)}

            onKeyDown={(e) => {

              if (e.key === 'Enter') handleGenerate();

            }}

            placeholder={t('inputPlaceholder')}

            className="flex-1 bg-surface text-text-primary placeholder-text-muted border border-border-dark rounded-xl px-6 py-4 text-lg focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent focus:shadow-[0_0_15px_rgba(232,163,61,0.2)] transition-all"

          />

          <motion.button

            onClick={() => handleGenerate()}

            whileHover={{ scale: 1.02, filter: "brightness(1.1)" }}

            whileTap={{ scale: 0.98 }}

            className="bg-accent text-charcoal font-medium text-lg px-8 py-4 rounded-xl cursor-pointer transition-colors"

          >

            {t('explainIt')}

          </motion.button>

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



  // 2. LOADING STATE

  const renderLoading = () => (

    <motion.div

      key="loading"

      initial={{ opacity: 0, scale: 0.98 }}

      animate={{ opacity: 1, scale: 1 }}

      exit={{ opacity: 0, scale: 0.98 }}

      transition={{ duration: 0.8, ease: "easeOut" }}

      className="w-full max-w-md flex flex-col items-center justify-center space-y-12 py-10"

    >

      {/* Abstract Breathing Rings (AI Thinking) */}

      <div className="relative w-24 h-24 flex items-center justify-center">

        <motion.div 

          className="absolute inset-0 rounded-full border border-accent/20"

          animate={{ scale: [1, 1.5, 1], opacity: [0.5, 0, 0.5] }}

          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}

        />

        <motion.div 

          className="absolute inset-2 rounded-full border border-accent/40"

          animate={{ scale: [1, 1.3, 1], opacity: [0.8, 0.2, 0.8] }}

          transition={{ duration: 3, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}

        />

        <div className="w-3 h-3 rounded-full bg-accent shadow-[0_0_20px_rgba(232,163,61,1)] animate-pulse" />

      </div>



      {/* Cinematic Text Crossfade */}

      <div className="h-12 relative flex flex-col items-center justify-start w-full">

        <AnimatePresence mode="wait">

          <motion.p

            key={loadingIndex}

            initial={{ opacity: 0, y: 10, filter: "blur(4px)" }}

            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}

            exit={{ opacity: 0, y: -10, filter: "blur(4px)" }}

            transition={{ duration: 0.6, ease: "easeOut" }}

            className="text-lg md:text-xl text-text-primary font-fraunces absolute text-center w-full tracking-wide"

          >

            {t(LOADING_MESSAGES[loadingIndex].key, LOADING_MESSAGES[loadingIndex].params)}

          </motion.p>

        </AnimatePresence>

      </div>



      {/* Elegant Step Indicators */}

      <div className="flex items-center gap-3">

        {LOADING_MESSAGES.map((_, idx) => (

          <div

            key={idx}

            className={`h-1 rounded-full transition-all duration-1000 ${

              idx === loadingIndex 

                ? 'w-8 bg-accent shadow-[0_0_8px_rgba(232,163,61,0.6)]' 

                : idx < loadingIndex 

                  ? 'w-2 bg-accent/30'

                  : 'w-2 bg-border-dark'

            }`}

          />

        ))}

      </div>

    </motion.div>

  );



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

    <div className="min-h-screen bg-charcoal text-text-primary font-inter flex flex-col">

      {/* Top Bar */}

      <header className="w-full max-w-7xl mx-auto px-4 py-8 flex justify-between items-center">

        <h1 className="font-fraunces text-2xl font-medium tracking-wide">ExplainIT</h1>

        {status !== 'success' && <LanguageSwitcher />}

      </header>



      {/* Main Content */}

      <main className="flex-1 flex flex-col items-center justify-center px-4 pb-24">

        <AnimatePresence mode="wait">

          {status === 'idle' && renderIdle()}

          {status === 'loading' && renderLoading()}

          {status === 'refused' && renderRefused()}

          {status === 'error' && renderError()}

          {status === 'success' && renderSuccess()}

        </AnimatePresence>

      </main>

    </div>

  );

}

