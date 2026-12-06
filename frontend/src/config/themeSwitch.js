import { flushSync } from 'react-dom';
import { saveTheme } from './theme';

const DURATION = { light: 1700, dark: 1500 };

/** How far the light has to travel from (x, y) to reach the farthest corner of a w x h screen. */
export function revealRadius(x, y, w, h) {
  return Math.ceil(Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
}

let current = null;

/**
 * Switch theme like a light switch: going to light, warm light blooms out from `origin`
 * (the toggle) until the page is lit; going to dark, the lit page shrinks back into it.
 * Uses the View Transitions API; browsers without it, or visitors who prefer reduced motion,
 * get an instant switch. `commit` updates React state and runs synchronously inside the
 * transition so the new snapshot already shows the new icon.
 */
export function switchTheme(next, origin, commit) {
  const apply = () => commit(saveTheme(next));
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduced) {
    apply();
    return;
  }

  const root = document.documentElement;
  const x = origin?.x ?? window.innerWidth - 40;
  const y = origin?.y ?? 32;
  root.style.setProperty('--switch-x', `${x}px`);
  root.style.setProperty('--switch-y', `${y}px`);
  // the extra 160px lets the soft edge clear the corner
  root.style.setProperty('--switch-r', `${revealRadius(x, y, window.innerWidth, window.innerHeight) + 160}px`);
  root.style.setProperty('--switch-ms', `${DURATION[next] ?? 1600}ms`);
  root.dataset.themeSwitch = next === 'light' ? 'to-light' : 'to-dark';

  const transition = document.startViewTransition(() => flushSync(apply));
  current = transition;
  transition.finished.finally(() => {
    // a quick second click starts a new switch (and skips this one): leave its marker alone
    if (current === transition) {
      delete root.dataset.themeSwitch;
      current = null;
    }
  });
}
