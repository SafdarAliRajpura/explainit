// Brings the rendered videos' audio to -14 LUFS (the level YouTube, Instagram and
// LinkedIn play at) without re-encoding the picture. Needs ffmpeg on the PATH.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const files = ['out/explainit-promo.mp4', 'out/explainit-promo-vertical.mp4'];
for (const file of files) {
  if (!fs.existsSync(file)) continue;
  const tmp = path.join(path.dirname(file), `.loud-${path.basename(file)}`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-c:v', 'copy', '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', tmp], { stdio: 'inherit' });
  fs.renameSync(tmp, file);
  console.log(`Loudness set to -14 LUFS: ${file}`);
}
