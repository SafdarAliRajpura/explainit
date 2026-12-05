import { useState, useEffect, useRef, lazy, Suspense, Component } from 'react';
import { motion } from 'framer-motion';
import { T } from '../../config/motion';
import { canUse3D, forced3D } from '../loading3d/capability';

const HeroScene = lazy(() => import('./HeroScene'));

class SceneBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.warn('3D hero unavailable, using 2D:', error?.message);
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

// 2D version: three panels in a floating, slightly fanned stack
function FlatStack({ cards, onOpen }) {
  const layout = [
    { x: '-38%', r: -9, z: 1, delay: 0.2 },
    { x: '38%', r: 9, z: 2, delay: 0.35 },
    { x: '0%', r: 0, z: 3, delay: 0.5 },
  ];
  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {cards.slice(0, 3).map((card, i) => (
        <motion.button
          key={card.src}
          type="button"
          tabIndex={-1}
          aria-hidden="true"
          onClick={() => onOpen(card.index)}
          className="absolute w-[46%] aspect-square rounded-2xl overflow-hidden border-2 border-[#1B1B1F] shadow-raised cursor-pointer"
          style={{ zIndex: layout[i].z }}
          initial={{ opacity: 0, y: 30, rotate: 0, x: '0%' }}
          animate={{ opacity: 1, y: [0, -8, 0], rotate: layout[i].r, x: layout[i].x }}
          transition={{
            opacity: { ...T.slow, delay: layout[i].delay },
            rotate: { ...T.slow, delay: layout[i].delay },
            x: { ...T.slow, delay: layout[i].delay },
            y: { duration: 5 + i, repeat: Infinity, ease: 'easeInOut' },
          }}
          whileHover={{ scale: 1.05, zIndex: 5 }}
        >
          <img src={card.src} alt="" className="w-full h-full object-cover" draggable={false} />
        </motion.button>
      ))}
    </div>
  );
}

/**
 * The hero picture: the 3D deck where the device can take it, otherwise a 2D
 * stack. The 3D code only downloads after the page has painted, and the scene
 * stops rendering while it is scrolled out of view.
 */
export default function HeroVisual({ cards, onOpen }) {
  const [use3D, setUse3D] = useState(false);
  const [inView, setInView] = useState(true);
  const boxRef = useRef(null);

  // Decide after first paint, so the home page shows before any 3D work starts
  useEffect(() => {
    const start = () => setUse3D(canUse3D());
    if ('requestIdleCallback' in window) {
      const id = window.requestIdleCallback(start, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(start, 300);
    return () => clearTimeout(id);
  }, []);

  useEffect(() => {
    const el = boxRef.current;
    if (!el || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const flat = <FlatStack cards={cards} onOpen={onOpen} />;

  return (
    <div ref={boxRef} className="relative w-full max-w-xl mx-auto aspect-[6/5]">
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(closest-side, rgba(232,163,61,0.18), transparent)' }}
        aria-hidden="true"
      />
      {use3D ? (
        <SceneBoundary fallback={flat}>
          <Suspense fallback={flat}>
            <motion.div className="absolute inset-0" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={T.slow}>
              <HeroScene
                images={cards.map((c) => c.src)}
                onOpen={(i) => onOpen(cards[i].index)}
                onSlow={() => setUse3D(false)}
                watchFrameRate={!forced3D()}
                active={inView}
              />
            </motion.div>
          </Suspense>
        </SceneBoundary>
      ) : (
        flat
      )}
    </div>
  );
}
