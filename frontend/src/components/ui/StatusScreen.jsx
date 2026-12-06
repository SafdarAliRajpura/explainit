import { motion } from 'framer-motion';
import { T } from '../../config/motion';

/*
 * One full-screen message for things that went wrong: a small comic panel,
 * a title, a line of detail and up to two actions. Used for failed
 * generations, topics without sources and a quiz that could not be made.
 *
 * kind: 'error'   a broken speech bubble ("!?")
 *       'search'  a magnifier that found nothing
 */

function Picture({ kind }) {
  return (
    <motion.div
      className="relative w-40 h-40 sm:w-44 sm:h-44"
      initial={{ opacity: 0, rotate: -8, scale: 0.85 }}
      animate={{ opacity: 1, rotate: -3, scale: 1 }}
      transition={T.pop}
      aria-hidden="true"
    >
      <div className="absolute inset-0 bg-accent/15 blur-2xl rounded-full" />
      <svg viewBox="0 0 160 160" className="relative w-full h-full drop-shadow-[0_12px_24px_rgba(0,0,0,0.45)]">
        <defs>
          <pattern id="dots" width="6" height="6" patternUnits="userSpaceOnUse">
            <circle cx="3" cy="3" r="0.9" fill="#E3D6B5" />
          </pattern>
        </defs>
        {/* Panel */}
        <rect x="8" y="8" width="144" height="144" rx="6" fill="#FBF3E1" stroke="#1B1B1F" strokeWidth="4" />
        <rect x="12" y="12" width="136" height="136" rx="4" fill="url(#dots)" />
        <path d="M12 118 Q 50 104 80 116 T 148 112 V 148 H 12 Z" fill="#7CCB7E" stroke="#1B1B1F" strokeWidth="3" />

        {kind === 'search' ? (
          <g>
            {/* Magnifier that found nothing */}
            <motion.g
              animate={{ x: [-6, 8, -6], rotate: [-4, 4, -4] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
              style={{ originX: '80px', originY: '70px' }}
            >
              <circle cx="72" cy="64" r="26" fill="#CFE8FF" stroke="#1B1B1F" strokeWidth="4" />
              <path d="M62 56 q4 -8 12 -8" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" />
              <path d="M91 83 L112 104" stroke="#1B1B1F" strokeWidth="9" strokeLinecap="round" />
              <text x="72" y="74" textAnchor="middle" fontFamily="Fraunces, serif" fontWeight="700" fontSize="28" fill="#1B1B1F">?</text>
            </motion.g>
          </g>
        ) : (
          <g>
            {/* Broken speech bubble */}
            <motion.g
              animate={{ rotate: [0, -3, 3, 0] }}
              transition={{ duration: 0.6, repeat: Infinity, repeatDelay: 2.4 }}
              style={{ originX: '80px', originY: '62px' }}
            >
              <path d="M28 34 h52 l-6 18 l10 4 l-8 22 H28 a8 8 0 0 1 -8 -8 V42 a8 8 0 0 1 8 -8z" fill="#fff" stroke="#1B1B1F" strokeWidth="4" strokeLinejoin="round" />
              <path d="M92 34 h40 a8 8 0 0 1 8 8 v28 a8 8 0 0 1 -8 8 H84 l8 -22 l-10 -4z" fill="#fff" stroke="#1B1B1F" strokeWidth="4" strokeLinejoin="round" />
              <path d="M58 78 l-8 16 l20 -16" fill="#fff" stroke="#1B1B1F" strokeWidth="4" strokeLinejoin="round" />
              <text x="52" y="66" textAnchor="middle" fontFamily="Fraunces, serif" fontWeight="800" fontSize="26" fill="#E5484D">!</text>
              <text x="112" y="66" textAnchor="middle" fontFamily="Fraunces, serif" fontWeight="800" fontSize="26" fill="#1B1B1F">?</text>
            </motion.g>
            {/* Little sparks */}
            <path d="M86 22 l4 8 M100 20 l-2 9 M74 22 l6 7" stroke="#E8A33D" strokeWidth="3" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </motion.div>
  );
}

function ActionButton({ action, primary }) {
  if (!action) return null;
  return (
    <motion.button
      type="button"
      onClick={action.onClick}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.97 }}
      transition={T.fast}
      className={primary
        ? 'inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-accent text-on-accent font-semibold text-sm shadow-glow cursor-pointer'
        : 'inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl border border-border-dark bg-surface text-text-primary text-sm font-medium hover:border-text-muted cursor-pointer transition-colors'}
    >
      {action.icon}
      {action.label}
    </motion.button>
  );
}

export default function StatusScreen({ kind = 'error', eyebrow, title, message, primary, secondary, children }) {
  return (
    <motion.div
      role="alert"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16, transition: T.exit }}
      transition={T.slow}
      className="w-full max-w-xl mx-auto flex flex-col items-center text-center px-4 py-10 sm:py-16"
    >
      <Picture kind={kind} />
      {eyebrow && (
        <p className={`mt-8 text-xs font-semibold tracking-[0.2em] uppercase ${kind === 'error' ? 'text-red-400' : 'text-accent-ink'}`}>
          {eyebrow}
        </p>
      )}
      {title && <h2 className="mt-3 font-fraunces text-2xl sm:text-3xl text-text-primary leading-snug">{title}</h2>}
      {message && <p dir="auto" className="mt-3 text-base text-text-muted leading-relaxed max-w-md break-words">{message}</p>}
      {(primary || secondary) && (
        <div className="mt-8 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto">
          <ActionButton action={secondary} />
          <ActionButton action={primary} primary />
        </div>
      )}
      {children}
    </motion.div>
  );
}
