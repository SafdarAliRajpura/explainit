import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useVideoConfig } from 'remotion';
import { Backdrop, SceneFade } from './components';
import { f, FEATURES, NARRATION, PROGRESS, PROMPT, SCENES, TOPIC, TOTAL_SECONDS, COMIC } from './timeline';
import { Problem } from './scenes/Problem';
import { Prompt } from './scenes/Prompt';
import { Progress } from './scenes/Progress';
import { Reveal } from './scenes/Reveal';
import { Comic } from './scenes/Comic';
import { Features } from './scenes/Features';
import { End } from './scenes/End';

const SCENE_COMPONENTS = { problem: Problem, prompt: Prompt, progress: Progress, reveal: Reveal, comic: Comic, features: Features, end: End };

// Music dips while the narrator speaks
const musicVolume = (frame) => {
  const t = frame / 30;
  const speaking = NARRATION.some((n) => t >= n.at - 0.15 && t <= n.at + n.length + 0.15);
  const fadeIn = interpolate(t, [0, 0.8], [0, 1], { extrapolateRight: 'clamp' });
  const fadeOut = interpolate(t, [TOTAL_SECONDS - 1.5, TOTAL_SECONDS], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (speaking ? 0.11 : 0.24) * fadeIn * fadeOut;
};

const Sfx = ({ file, at, volume = 0.5 }) => (
  <Sequence from={f(at)} durationInFrames={f(1.5)} layout="none">
    <Audio src={staticFile(`audio/${file}`)} volume={volume} />
  </Sequence>
);

const soundEffects = () => {
  const list = [];
  // A whoosh on every scene change
  Object.values(SCENES).slice(1).forEach((s) => list.push({ file: 'whoosh.wav', at: s.from - 0.15, volume: 0.35 }));
  // Keyboard clicks while the topic is typed
  const p = SCENES.prompt.from;
  for (let i = 0; i < TOPIC.length; i++) list.push({ file: 'key.wav', at: p + PROMPT.typeFrom + i / PROMPT.charsPerSecond, volume: 0.35 });
  list.push({ file: 'pop.wav', at: p + PROMPT.pressAt, volume: 0.6 });
  // A tick for each step that finishes
  const g = SCENES.progress.from;
  [PROGRESS.wikipediaFound, PROGRESS.scriptDone, ...PROGRESS.panelDone].forEach((t) => list.push({ file: 'tick.wav', at: g + t, volume: 0.45 }));
  list.push({ file: 'boom.wav', at: SCENES.reveal.from, volume: 0.7 });
  [0, 1, 2].forEach((i) => list.push({ file: 'pop.wav', at: SCENES.comic.from + 0.1 + i * COMIC.panelEvery, volume: 0.45 }));
  FEATURES.cardAt.forEach((t) => list.push({ file: 'pop.wav', at: SCENES.features.from + t, volume: 0.4 }));
  list.push({ file: 'chime.wav', at: SCENES.end.from + 0.1, volume: 0.45 });
  return list;
};

export const Promo = () => {
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill>
      <Backdrop />
      {Object.entries(SCENES).map(([name, s]) => {
        const Scene = SCENE_COMPONENTS[name];
        const isFirst = s.from === 0;
        const isLast = name === 'end';
        const duration = Math.min(f(s.duration) + (isLast ? 0 : 6), durationInFrames - f(s.from));
        return (
          <Sequence key={name} name={name} from={f(s.from)} durationInFrames={duration}>
            <SceneFade durationInFrames={duration} fadeIn={isFirst ? 10 : 8} fadeOut={isLast ? 20 : 8}>
              <Scene />
            </SceneFade>
          </Sequence>
        );
      })}

      <Audio src={staticFile('audio/music.mp3')} volume={musicVolume} />
      {NARRATION.map((n) => (
        <Sequence key={n.file} from={f(n.at)} durationInFrames={f(n.length + 0.5)} layout="none">
          <Audio src={staticFile(`audio/${n.file}`)} volume={1} />
        </Sequence>
      ))}
      {soundEffects().map((s, i) => (
        <Sfx key={i} {...s} />
      ))}
    </AbsoluteFill>
  );
};
