import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useLanguage } from '../hooks/useLanguage';
import { useDialogA11y } from '../hooks/useDialogA11y';

// When each narration line is spoken in the tour video (seconds). Kept in step with
// promo/src/timeline.js, which the video was rendered from.
const CAPTION_CUES = [
  { key: 'tourCaption1', start: 0.4, end: 2.7 },
  { key: 'tourCaption2', start: 3.5, end: 5.5 },
  { key: 'tourCaption3', start: 7.7, end: 11.4 },
  { key: 'tourCaption4', start: 15.3, end: 17.8 },
  { key: 'tourCaption5', start: 23.2, end: 27.4 },
  { key: 'tourCaption6', start: 27.9, end: 31.7 },
];

const vttTime = (seconds) => {
  const whole = Math.floor(seconds);
  const ms = Math.round((seconds - whole) * 1000);
  return `00:00:${String(whole).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
};

// Tall screens get the vertical cut of the video
const prefersVertical = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(max-aspect-ratio: 3/4)').matches;

export default function TourVideoModal({ onClose }) {
  const { t, activeLang } = useLanguage();
  const langCode = activeLang?.code || 'en';
  const dialogRef = useRef(null);
  const closeRef = useRef(null);
  const trackRef = useRef(null);
  const titleId = useId();
  const [vertical] = useState(prefersVertical);

  useDialogA11y(dialogRef, true, onClose, closeRef);

  // Captions are built in the browser from the UI translations, so they follow the
  // language switcher without a caption file per language. A data: URL needs no
  // cleanup, which keeps it safe when React runs effects twice in development.
  const captionsUrl = useMemo(() => {
    const cues = CAPTION_CUES.map(
      (cue, i) => `${i + 1}\n${vttTime(cue.start)} --> ${vttTime(cue.end)}\n${t(cue.key)}`
    ).join('\n\n');
    return `data:text/vtt;charset=utf-8,${encodeURIComponent(`WEBVTT\n\n${cues}\n`)}`;
  }, [t]);

  // A new <track> is mounted per language: switch it on
  useEffect(() => {
    if (trackRef.current?.track) trackRef.current.track.mode = 'showing';
  }, [captionsUrl]);

  const src = vertical ? '/tour/explainit-tour-vertical.mp4' : '/tour/explainit-tour.mp4';
  const poster = vertical ? '/tour/poster-vertical.jpg' : '/tour/poster.jpg';

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-8"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />

      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        transition={{ duration: 0.3, ease: 'easeOut' }}
        className={`relative flex flex-col gap-3 focus:outline-none ${vertical ? '' : 'w-full max-w-5xl'}`}
        // The vertical video fits the screen's height and width, whichever runs out first
        style={vertical ? { width: 'min(100%, calc((92vh - 4.5rem) * 9 / 16))' } : undefined}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="font-fraunces text-xl md:text-2xl text-text-primary">{t('tourTitle')}</h2>
            {langCode !== 'en' && <p className="text-xs text-text-muted mt-0.5">{t('tourVoiceNote')}</p>}
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            className="shrink-0 rounded-full border border-border-dark bg-surface p-2.5 text-text-muted hover:text-text-primary hover:border-text-muted transition-colors cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className={`overflow-hidden rounded-2xl border border-border-dark bg-charcoal shadow-[0_30px_100px_rgba(0,0,0,0.7)] ${vertical ? 'aspect-[9/16] w-full' : 'aspect-video w-full'}`}>
          <video
            className="h-full w-full tour-video"
            src={src}
            poster={poster}
            controls
            autoPlay
            playsInline
            preload="auto"
          >
            <track key={langCode} ref={trackRef} kind="captions" src={captionsUrl} srcLang={langCode} label={activeLang?.nativeName || 'English'} default />
          </video>
        </div>
      </motion.div>
    </motion.div>
  );
}
