import { motion, useReducedMotion } from 'framer-motion';
import { T } from '../../config/motion';

/**
 * Reveals its children when they scroll into view: a fade, a short rise and a
 * slight 3D tilt that settles flat. With reduced motion it only fades.
 *
 *   <Reveal>...</Reveal>
 *   <Reveal delay={0.1} as="section" tilt={false}>...</Reveal>
 */
export default function Reveal({ children, as = 'div', delay = 0, y = 24, tilt = true, once = true, className = '', ...rest }) {
  const reduceMotion = useReducedMotion();
  const Tag = motion[as] || motion.div;

  const hidden = reduceMotion
    ? { opacity: 0 }
    : { opacity: 0, y, rotateX: tilt ? 8 : 0, scale: tilt ? 0.98 : 1 };

  return (
    <Tag
      className={className}
      style={{ transformPerspective: 900, transformOrigin: '50% 100%' }}
      initial={hidden}
      whileInView={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
      viewport={{ once, amount: 0.25 }}
      transition={{ ...T.slow, delay }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
