import { Composition } from 'remotion';
import { Promo } from './Promo';
import { FPS, TOTAL_SECONDS } from './timeline';

export const RemotionRoot = () => (
  <>
    <Composition id="Promo" component={Promo} durationInFrames={TOTAL_SECONDS * FPS} fps={FPS} width={1920} height={1080} />
    <Composition id="PromoVertical" component={Promo} durationInFrames={TOTAL_SECONDS * FPS} fps={FPS} width={1080} height={1920} />
  </>
);
