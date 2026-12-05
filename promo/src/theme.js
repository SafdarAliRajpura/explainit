import { loadFont as loadFraunces } from '@remotion/google-fonts/Fraunces';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';

// Same palette and fonts as the ExplainIT app (frontend/src/index.css)
export const C = {
  charcoal: '#0B0C0E',
  surface: '#15171A',
  border: '#262930',
  text: '#F2F1ED',
  muted: '#8B8D93',
  accent: '#E8A33D',
  green: '#34D399',
};

const fraunces = loadFraunces('normal', { weights: ['500', '600'], subsets: ['latin'] });
loadFraunces('italic', { weights: ['500'], subsets: ['latin'] });
const inter = loadInter('normal', { weights: ['400', '500', '600'], subsets: ['latin'] });

export const FONT = {
  serif: fraunces.fontFamily,
  sans: inter.fontFamily,
};
