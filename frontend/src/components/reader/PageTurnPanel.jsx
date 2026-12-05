import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, animate, useMotionValue, useTransform, useReducedMotion } from 'framer-motion';

// How long one page turn takes, and its curve (slow lift, quick fall, soft landing).
const TURN = { duration: 0.8, ease: [0.645, 0.045, 0.355, 1] };
const SWIPE_MIN_PX = 45;

/**
 * Shows one comic page and turns it like a real comic when `index` changes.
 *
 * Going forward, the current page lifts at its outer edge and swings over the
 * spine, revealing the next page underneath. Going back, the previous page
 * swings back down on top. Right-to-left languages turn the other way, like
 * comics printed in those languages. With reduced motion it cross-fades.
 *
 * Anything passed as children (buttons, badges) sits above the pages.
 */
export default function PageTurnPanel({ pages, index, srcFor, altFor, onSwipeNext, onSwipePrev, children, className = '' }) {
  const reduceMotion = useReducedMotion();
  const isRtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

  // A turn in progress: { from, to, dir, id }. Started while rendering, the way
  // React recommends for state that follows a prop.
  const [shownIndex, setShownIndex] = useState(index);
  const [turn, setTurn] = useState(null);
  if (index !== shownIndex) {
    setShownIndex(index);
    if (!reduceMotion && pages[shownIndex] && pages[index]) {
      setTurn((prev) => ({ from: shownIndex, to: index, dir: index > shownIndex ? 1 : -1, id: (prev?.id || 0) + 1 }));
    }
  }

  const rotate = useMotionValue(0);
  // The turning page darkens as it stands upright, and throws a shadow on the page below.
  const leafShade = useTransform(rotate, (v) => Math.abs(Math.sin((v * Math.PI) / 180)) * 0.4);
  const baseShade = useTransform(rotate, (v) => (1 - Math.abs(v) / 180) * 0.55);

  useEffect(() => {
    if (!turn) return undefined;
    const flat = 0;
    const over = isRtl ? 180 : -180;
    rotate.set(turn.dir > 0 ? flat : over);
    const controls = animate(rotate, turn.dir > 0 ? over : flat, {
      ...TURN,
      onComplete: () => setTurn((current) => (current?.id === turn.id ? null : current)),
    });
    return () => controls.stop();
  }, [turn, isRtl, rotate]);

  // Swipe left/right on touch screens
  const swipeStart = useRef(null);
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse') return;
    swipeStart.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e) => {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy)) return;
    const towardsNext = isRtl ? dx > 0 : dx < 0;
    if (towardsNext) onSwipeNext?.();
    else onSwipePrev?.();
  };

  const baseIndex = turn ? (turn.dir > 0 ? turn.to : turn.from) : index;
  const leafIndex = turn ? (turn.dir > 0 ? turn.from : turn.to) : null;
  const spine = isRtl ? 'right center' : 'left center';

  const page = (i, extra = '') => (
    <img
      src={srcFor(pages[i])}
      alt={altFor(i)}
      draggable={false}
      className={`absolute inset-0 w-full h-full object-cover select-none ${extra}`}
    />
  );

  return (
    <div
      className={`relative overflow-hidden touch-pan-y ${className}`}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => { swipeStart.current = null; }}
    >
      {reduceMotion ? (
        <AnimatePresence initial={false}>
          <motion.div
            key={srcFor(pages[index])}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
          >
            {page(index)}
          </motion.div>
        </AnimatePresence>
      ) : (
        <>
          {/* The page underneath */}
          <div className="absolute inset-0" key={`base-${baseIndex}`}>
            {page(baseIndex)}
            {turn && (
              <motion.div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  opacity: baseShade,
                  background: `linear-gradient(${isRtl ? 'to left' : 'to right'}, rgba(0,0,0,0.75), rgba(0,0,0,0.15) 45%, transparent 80%)`,
                }}
              />
            )}
          </div>

          {/* The page being turned */}
          {turn && leafIndex !== null && (
            <motion.div
              key={`leaf-${turn.id}`}
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{ rotateY: rotate, transformOrigin: spine, transformPerspective: 1800, transformStyle: 'preserve-3d' }}
            >
              {/* Front: the comic page */}
              <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}>
                {page(leafIndex)}
                <motion.div className="absolute inset-0 bg-black" style={{ opacity: leafShade }} />
              </div>
              {/* Back: paper, with the drawing faintly showing through */}
              <div
                className="absolute inset-0 comic-paper"
                style={{ transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
              >
                {page(leafIndex, 'opacity-[0.12] -scale-x-100 grayscale')}
                <motion.div className="absolute inset-0 bg-black" style={{ opacity: leafShade }} />
              </div>
            </motion.div>
          )}
        </>
      )}

      {children}
    </div>
  );
}
