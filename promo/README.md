# ExplainIT promo video

A 32-second promo for ExplainIT, built in code with [Remotion](https://www.remotion.dev/) (React components rendered to MP4). It uses the app's own colours, fonts and screens, and a real comic the app made ("How mRNA vaccines work").

| Output | Size | Use it for |
|---|---|---|
| `out/explainit-promo.mp4` | 1920×1080 | README, YouTube, LinkedIn desktop |
| `out/explainit-promo-vertical.mp4` | 1080×1920 | Reels, Shorts, TikTok, LinkedIn mobile |

## Commands

```bash
cd promo
npm install
npm run dev      # Remotion Studio: preview and scrub through the video
npm run render   # writes both MP4s to out/, then sets their audio to -14 LUFS
```

Rendering runs one frame at a time (`--concurrency=1`) so it fits on a machine with little free RAM; it takes about 6 minutes per video. With more free memory, raise the number in `package.json` to render faster. `npm run loudness` needs ffmpeg on your PATH.

## Scenes

| Time | Scene | File |
|---|---|---|
| 0–3.3 s | "Some ideas are hard to explain." over blurred jargon | `src/scenes/Problem.jsx` |
| 3.3–7.5 s | The prompt box types "How mRNA vaccines work" | `src/scenes/Prompt.jsx` |
| 7.5–13.5 s | The live progress checklist | `src/scenes/Progress.jsx` |
| 13.5–15 s | "Seconds." | `src/scenes/Reveal.jsx` |
| 15–23 s | The three comic panels, then all three together | `src/scenes/Comic.jsx` |
| 23–27.5 s | Voice, Ask the panel, quiz, LinkedIn | `src/scenes/Features.jsx` |
| 27.5–32 s | End card | `src/scenes/End.jsx` |

All timings (scene starts, narration, sound effects) live in `src/timeline.js`. Change them there; the scenes and the audio mix read from it.

## Audio

- **Narration:** `public/audio/vo-1.mp3` … `vo-6.mp3`, made with the Microsoft Edge text-to-speech voice `en-US-AndrewNeural` (via `edge-tts`). If you change a line, regenerate the clip, then update its `length` in `timeline.js`:
  ```bash
  edge-tts --voice en-US-AndrewNeural --rate=+4% --text "Your new line." --write-media public/audio/vo-2.mp3
  ```
- **Music:** "Inspired" by Kevin MacLeod ([incompetech.com](https://incompetech.com)), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Trimmed to 34 s. The credit is shown on the end card; keep it there (or in the video description) if you swap the end card.
- **Sound effects:** whoosh, tick, pop, key, boom and chime are synthesized with ffmpeg, so they have no licence terms.

The music dips automatically while the narrator speaks (`musicVolume` in `src/Promo.jsx`).

## Licence note

Remotion is free for individuals and companies of up to 3 people; larger companies need a [company licence](https://www.remotion.dev/license).
