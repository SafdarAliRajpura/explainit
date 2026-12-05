// Every scene start, narration line and sound effect, in seconds.
// Scene lengths were set around the measured narration clips.
export const FPS = 30;
export const f = (seconds) => Math.round(seconds * FPS);

export const SCENES = {
  problem: { from: 0, duration: 3.3 },
  prompt: { from: 3.3, duration: 4.2 },
  progress: { from: 7.5, duration: 6.0 },
  reveal: { from: 13.5, duration: 1.5 },
  comic: { from: 15.0, duration: 8.0 },
  features: { from: 23.0, duration: 4.5 },
  end: { from: 27.5, duration: 4.5 },
};

export const TOTAL_SECONDS = 32;

// Narration clips (public/audio/vo-n.mp3), with measured lengths
export const NARRATION = [
  { file: 'vo-1.mp3', at: 0.4, length: 2.16 }, // Some ideas are hard to explain.
  { file: 'vo-2.mp3', at: 3.5, length: 1.87 }, // So just type any topic.
  { file: 'vo-3.mp3', at: 7.7, length: 3.6 }, // ExplainIT finds a real source, and writes the story.
  { file: 'vo-4.mp3', at: 15.3, length: 2.33 }, // Then draws it as a three-panel comic.
  { file: 'vo-5.mp3', at: 23.2, length: 4.06 }, // Listen in ten languages. Ask questions. Take a quiz.
  { file: 'vo-6.mp3', at: 27.9, length: 3.67 }, // ExplainIT. Any idea, in three panels.
];

// Moments inside scenes, relative to the scene start (seconds)
export const PROMPT = { typeFrom: 0.5, charsPerSecond: 16, pressAt: 3.2 };
export const TOPIC = 'How mRNA vaccines work';

export const PROGRESS = {
  wikipediaFound: 1.1,
  scriptDone: 2.6,
  panelDone: [3.6, 4.4, 5.1],
};

export const COMIC = { panelEvery: 1.9, gridAt: 5.9 };
export const FEATURES = { cardAt: [0.15, 1.45, 2.65, 3.5] };
