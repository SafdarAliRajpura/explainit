// Shared animation timings. Every framer-motion transition in the app should
// use one of these so screens feel like one product.
//
//   T.fast   small UI feedback (hover, toggles, chips)
//   T.base   most enter animations (cards, modals, panels)
//   T.slow   large or first-impression moves (screens, hero items)
//   T.exit   anything leaving (shorter, eases in)
//   T.spring drawers and sheets that slide in
//   T.pop    tiny "done" ticks and badges

export const DURATION = { fast: 0.15, base: 0.28, slow: 0.5, exit: 0.2 };

export const EASE = {
  out: [0.22, 1, 0.36, 1],
  in: [0.55, 0, 1, 0.45],
  inOut: [0.65, 0, 0.35, 1],
};

export const T = {
  fast: { duration: DURATION.fast, ease: EASE.out },
  base: { duration: DURATION.base, ease: EASE.out },
  slow: { duration: DURATION.slow, ease: EASE.out },
  exit: { duration: DURATION.exit, ease: EASE.in },
  spring: { type: 'spring', stiffness: 320, damping: 32 },
  pop: { type: 'spring', stiffness: 500, damping: 24 },
};

// Delay between items that appear one after another.
export const STAGGER = 0.08;

// Fade-and-rise used for lists and sections.
export const fadeUp = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: T.slow },
};
