import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { paperTexture, sourceIcons } from '../loading3d/textures';
import FrameWatch from '../three/FrameWatch';
import { useThemeName } from '../../hooks/useThemeName';

/*
 * "How it works" as a short 3D film that the page scroll plays (progress 0 → 1):
 *
 *   0.00 – 0.33  Ask        a prompt bar types itself, a notes card drops in, the button is pressed
 *   0.33 – 0.66  Grounded   three source cards orbit; notes are checked, then Wikipedia is picked
 *   0.66 – 1.00  Read       three real comic panels fly in from the dark and flip over
 *
 * No words in the scene, so nothing to translate. The scene leans towards the pointer and
 * panels lift when hovered. Budget: ~25 meshes, unlit textures, no shadows, pixel ratio <= 1.5.
 */

const { damp, clamp, smoothstep } = THREE.MathUtils;
const seg = (p, a, b) => smoothstep(clamp((p - a) / (b - a), 0, 1), 0, 1);
const PANEL = 1.45;
const AMBER = '#E8A33D';

// The prompt bar: a rounded box with an amber "explain" button, drawn for the current theme
function promptTexture(theme) {
  const W = 1024;
  const H = 200;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  const light = theme === 'light';
  ctx.fillStyle = light ? '#FFFDF8' : '#15171A';
  ctx.strokeStyle = light ? '#DDD3BF' : '#2E3139';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.roundRect(6, 6, W - 12, H - 12, 44);
  ctx.fill();
  ctx.stroke();
  // button
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.roundRect(W - 250, 34, 210, H - 68, 30);
  ctx.fill();
  ctx.strokeStyle = '#0B0C0E';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(W - 175, H / 2);
  ctx.lineTo(W - 115, H / 2);
  ctx.moveTo(W - 138, H / 2 - 22);
  ctx.lineTo(W - 115, H / 2);
  ctx.lineTo(W - 138, H / 2 + 22);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const LINES = [0.42, 0.3, 0.36]; // widths of the "typed" words, in scene units

// ── Act 1: the prompt ────────────────────────────────────────────────────────
function Prompt({ live, tex, icons, ink }) {
  const group = useRef();
  const lines = useRef([]);
  const cursor = useRef();
  const notes = useRef();
  const press = useRef();

  useFrame((state, delta) => {
    const p = live.current.p;
    const t = state.clock.elapsedTime;
    const g = group.current;
    const enter = seg(p, 0, 0.07);
    const leave = seg(p, 0.31, 0.42);
    g.visible = leave < 1;
    const s = (0.82 + enter * 0.18) * (1 - leave * 0.55);
    g.scale.setScalar(s);
    g.position.set(0, 0.15 + leave * 1.4 + Math.sin(t * 1.2) * 0.03, 0.4 - leave * 2.2);
    g.rotation.x = -0.12 + leave * 0.5;

    // words are typed one after another
    let x = -1.62;
    lines.current.forEach((m, i) => {
      const k = seg(p, 0.04 + i * 0.06, 0.1 + i * 0.06);
      m.scale.x = Math.max(0.0001, k * LINES[i]);
      m.position.x = x;
      x += k * LINES[i] + (k > 0 ? 0.07 : 0);
    });
    cursor.current.position.x = x + 0.02;
    cursor.current.visible = Math.sin(t * 7) > 0 && p < 0.31;

    // a notes card drops in and tucks into the bar
    const n = seg(p, 0.13, 0.25);
    notes.current.position.set(1.9 - n * 3.75, 1.5 - n * 1.5, 0.6 - n * 0.55);
    notes.current.rotation.z = (1 - n) * 0.6;
    notes.current.scale.setScalar(0.62 - n * 0.24);

    // the button is pressed
    const pr = seg(p, 0.26, 0.29) - seg(p, 0.29, 0.32);
    press.current.scale.setScalar(1 - pr * 0.12);
    press.current.material.opacity = damp(press.current.material.opacity, pr > 0.05 ? 0.55 : 0, 10, delta);
  });

  return (
    <group ref={group}>
      <mesh>
        <planeGeometry args={[4.2, 0.82]} />
        <meshBasicMaterial map={tex} transparent toneMapped={false} />
      </mesh>
      {LINES.map((w, i) => (
        <mesh key={i} ref={(m) => { lines.current[i] = m; }} position={[-1.62, 0, 0.01]}>
          <planeGeometry args={[1, 0.09]} onUpdate={(geo) => geo.translate(0.5, 0, 0)} />
          <meshBasicMaterial color={ink} toneMapped={false} />
        </mesh>
      ))}
      <mesh ref={cursor} position={[-1.6, 0, 0.012]}>
        <planeGeometry args={[0.03, 0.26]} />
        <meshBasicMaterial color={AMBER} toneMapped={false} />
      </mesh>
      {/* glow behind the button while it is pressed */}
      <mesh ref={press} position={[1.47, 0, -0.01]}>
        <planeGeometry args={[1.25, 0.8]} />
        <meshBasicMaterial color={AMBER} transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh ref={notes}>
        <planeGeometry args={[0.6, 0.6]} />
        <meshBasicMaterial map={icons[0]} transparent toneMapped={false} />
      </mesh>
    </group>
  );
}

// ── Act 2: checking sources ──────────────────────────────────────────────────
const CHECK = [
  { from: 0.42, to: 0.5 }, // your notes
  { from: 0.5, to: 0.6 }, // Wikipedia (the one that is used)
  { from: 0.6, to: 0.6 }, // AI summary (not needed)
];

function Sources({ live, icons }) {
  const cards = useRef([]);
  const glows = useRef([]);
  const ring = useRef();

  useFrame((state, delta) => {
    const p = live.current.p;
    const t = state.clock.elapsedTime;
    const show = seg(p, 0.33, 0.42);
    const pick = seg(p, 0.58, 0.68);
    const settle = seg(p, 0.86, 0.98);
    ring.current.material.opacity = show * (1 - pick) * 0.5;
    ring.current.visible = ring.current.material.opacity > 0.01;
    ring.current.rotation.z = t * 0.2;

    cards.current.forEach((m, i) => {
      if (!m) return;
      const a = t * 0.5 + p * 9 + (i * Math.PI * 2) / 3;
      const orbit = [Math.cos(a) * 1.75, 0.05 + Math.sin(a * 2) * 0.12, Math.sin(a) * 0.9];
      const checking = p >= CHECK[i].from && p < CHECK[i].to;
      const chosen = i === 1;
      let target;
      let scale;
      let opacity;
      if (chosen) {
        // Wikipedia moves to the centre, then rises to sit above the finished panels
        const top = [0, 1.08 - settle * 0.08, 0.6];
        target = orbit.map((v, k) => v + (top[k] - v) * pick);
        scale = (0.75 + (checking ? 0.35 : 0)) * (1 - pick) + (1.05 - settle * 0.35) * pick;
        opacity = show;
      } else {
        target = orbit;
        scale = checking ? 1.05 : 0.75;
        opacity = show * (1 - pick) * (i === 0 && p > CHECK[0].to ? 0.55 : 1);
      }
      m.position.x = damp(m.position.x, target[0], 6, delta);
      m.position.y = damp(m.position.y, target[1], 6, delta);
      m.position.z = damp(m.position.z, target[2], 6, delta);
      const s = damp(m.scale.x, Math.max(0.0001, scale * show), 6, delta);
      m.scale.setScalar(s);
      m.material.opacity = opacity;
      m.visible = opacity > 0.01;
      m.quaternion.copy(state.camera.quaternion);

      const g = glows.current[i];
      g.position.copy(m.position);
      g.position.z -= 0.02;
      g.quaternion.copy(m.quaternion);
      g.scale.setScalar(s * 1.35);
      const glow = checking || (chosen && pick > 0 && settle < 1) ? 0.45 + Math.sin(t * 5) * 0.15 : 0;
      g.material.opacity = damp(g.material.opacity, glow * opacity, 8, delta);
    });
  });

  return (
    <group>
      <mesh ref={ring} rotation={[Math.PI / 2.25, 0, 0]}>
        <torusGeometry args={[1.75, 0.008, 8, 120]} />
        <meshBasicMaterial color={AMBER} transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
      {icons.map((tex, i) => (
        <group key={i}>
          <mesh ref={(m) => { glows.current[i] = m; }}>
            <ringGeometry args={[0.34, 0.44, 48]} />
            <meshBasicMaterial color={AMBER} transparent opacity={0} toneMapped={false} depthWrite={false} />
          </mesh>
          <mesh ref={(m) => { cards.current[i] = m; }} scale={0.0001}>
            <planeGeometry args={[0.6, 0.6]} />
            <meshBasicMaterial map={tex} transparent opacity={0} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ── Act 3: the comic arrives ─────────────────────────────────────────────────
const START = [
  { p: [-3.2, 1.8, -6], r: [0.6, -1.2, 0.4] },
  { p: [0.4, -2.2, -7], r: [-0.7, 0.9, -0.3] },
  { p: [3.4, 1.4, -6.5], r: [0.5, 1.4, -0.5] },
];

function Panel({ i, live, face, paper }) {
  const outer = useRef();
  const flip = useRef();
  const [hovered, setHovered] = useState(false);

  useFrame((state, delta) => {
    const p = live.current.p;
    const t = state.clock.elapsedTime;
    const fly = seg(p, 0.64 + i * 0.05, 0.8 + i * 0.05);
    const turn = seg(p, 0.76 + i * 0.05, 0.9 + i * 0.04);
    const o = outer.current;
    o.visible = fly > 0.001;
    const end = [(i - 1) * (PANEL + 0.22), -0.3 + (hovered ? 0.12 : 0) + Math.sin(t * 1.1 + i * 1.7) * 0.04, (i === 1 ? 0.2 : 0) + (hovered ? 0.25 : 0)];
    o.position.set(
      START[i].p[0] + (end[0] - START[i].p[0]) * fly,
      START[i].p[1] + (end[1] - START[i].p[1]) * fly,
      START[i].p[2] + (end[2] - START[i].p[2]) * fly,
    );
    o.rotation.set(
      START[i].r[0] * (1 - fly),
      START[i].r[1] * (1 - fly) + (1 - i) * 0.2 * fly,
      START[i].r[2] * (1 - fly),
    );
    // starts showing the blank paper side, turns over to the finished panel
    flip.current.rotation.y = damp(flip.current.rotation.y, Math.PI * (1 - turn), 10, delta);
  });

  return (
    <group
      ref={outer}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true); }}
      onPointerOut={() => setHovered(false)}
    >
      <group ref={flip} rotation={[0, Math.PI, 0]}>
        <mesh>
          <boxGeometry args={[PANEL, PANEL, 0.04]} />
          <meshStandardMaterial color="#1B1B1F" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, 0.021]}>
          <planeGeometry args={[PANEL * 0.96, PANEL * 0.96]} />
          <meshBasicMaterial map={face} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -0.021]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[PANEL * 0.96, PANEL * 0.96]} />
          <meshBasicMaterial map={paper} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

// Sparks that drift up once the comic is complete
function Sparks({ live }) {
  const ref = useRef();
  const count = 40;
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    // fixed pseudo-random spread, the same on every render
    const rand = (n) => {
      const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return x - Math.floor(x) - 0.5;
    };
    for (let k = 0; k < count; k++) {
      pos[k * 3] = rand(k * 3) * 6;
      pos[k * 3 + 1] = rand(k * 3 + 1) * 3;
      pos[k * 3 + 2] = rand(k * 3 + 2) * 2;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((state) => {
    const p = live.current.p;
    ref.current.material.opacity = seg(p, 0.88, 0.97) * 0.9;
    ref.current.rotation.y = state.clock.elapsedTime * 0.05;
    ref.current.position.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.1;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial color={AMBER} size={0.045} transparent opacity={0} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function Rig({ live, children }) {
  const root = useRef();
  const size = useThree((s) => s.size);
  useFrame((state, delta) => {
    const aspect = size.width / size.height;
    const fitZ = Math.max(5.6, 6.4 / (2 * Math.tan(THREE.MathUtils.degToRad(20)) * aspect));
    state.camera.position.z = damp(state.camera.position.z, fitZ - live.current.p * 0.5, 4, delta);
    root.current.rotation.y = damp(root.current.rotation.y, state.pointer.x * 0.28, 2.5, delta);
    root.current.rotation.x = damp(root.current.rotation.x, -state.pointer.y * 0.16, 2.5, delta);
  });
  return <group ref={root}>{children}</group>;
}

function Scene({ progress, images, onSlow, watch }) {
  const theme = useThemeName();
  const live = useRef({ p: progress.get() });
  // ease the scroll position so the film never jumps (runs before the parts read it)
  useFrame((_, delta) => {
    live.current.p = damp(live.current.p, progress.get(), 5, delta);
  }, -1);
  const faces = useLoader(THREE.TextureLoader, images);
  const icons = useMemo(() => sourceIcons(), []);
  const paper = useMemo(() => paperTexture(), []);
  const prompt = useMemo(() => promptTexture(theme), [theme]);
  useEffect(() => () => prompt.dispose(), [prompt]);
  useEffect(() => () => { icons.forEach((t) => t.dispose()); paper.dispose(); }, [icons, paper]);

  return (
    <>
      <ambientLight intensity={1} />
      <directionalLight position={[2, 3, 4]} intensity={0.8} />
      <Rig live={live}>
        <Prompt live={live} tex={prompt} icons={icons} ink={theme === 'light' ? '#1C1A17' : '#F2F1ED'} />
        <Sources live={live} icons={icons} />
        {faces.map((face, i) => <Panel key={i} i={i} live={live} face={face} paper={paper} />)}
        <Sparks live={live} />
      </Rig>
      <FrameWatch onSlow={onSlow} disabled={!watch} />
    </>
  );
}

export default function HowItWorksScene({ progress, images, active = true, onSlow, watchFrameRate = true }) {
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? 'always' : 'never'}
      camera={{ position: [0, 0, 6], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      aria-hidden="true"
    >
      <Scene progress={progress} images={images} onSlow={onSlow} watch={watchFrameRate} />
    </Canvas>
  );
}
