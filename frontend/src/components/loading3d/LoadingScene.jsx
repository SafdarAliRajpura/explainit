import { useMemo, useRef, useEffect } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { paperTexture, comicFaces, sourceIcons } from './textures';
import FrameWatch from '../three/FrameWatch';

/*
 * The 3D loading screen. Driven only by real progress from /generate-stream:
 *   grounding  three source cards circle the blank panels; the one being checked glows
 *   source     the chosen source settles above the panels, the others fade
 *   script     lines are written onto each blank panel
 *   drawing    each panel flips over to its finished, coloured side as it is drawn
 *   finishing  the panels rush forward as the reader opens
 *
 * Budget: about 25 meshes, no shadows or post-processing, pixel ratio capped
 * at 1.5. Rendering stops while the tab is hidden (requestAnimationFrame does).
 */

const { damp } = THREE.MathUtils;
const PANEL = 1.3;
const GAP = 1.62;
const SOURCE_INDEX = { local_document: 0, wikipedia: 1, scientific_synthesis: 2, fallback: 2 };
const CHECK_INDEX = { notes: 0, wikipedia: 1, summary: 2 };
const LINES = [
  { y: 0.26, w: 0.78 },
  { y: 0.08, w: 0.62 },
  { y: -0.1, w: 0.7 },
];

function useTextures() {
  return useMemo(() => ({ paper: paperTexture(), faces: comicFaces(), icons: sourceIcons() }), []);
}

// Shared geometry: lines grow from their left end
function useGeometries() {
  return useMemo(() => {
    const line = new THREE.PlaneGeometry(1, 0.045);
    line.translate(0.5, 0, 0);
    return {
      body: new THREE.BoxGeometry(PANEL, PANEL, 0.04),
      face: new THREE.PlaneGeometry(PANEL * 0.94, PANEL * 0.94),
      glow: new THREE.PlaneGeometry(PANEL * 1.12, PANEL * 1.12),
      line,
      icon: new THREE.PlaneGeometry(0.5, 0.5),
    };
  }, []);
}

function Panel({ index, live, tex, geo }) {
  const outer = useRef();
  const flip = useRef();
  const glow = useRef();
  const lines = useRef([]);

  useFrame((state, delta) => {
    const p = live.current;
    const t = state.clock.elapsedTime;
    const done = p.finishing || index < p.panelsDone;
    const drawingNow = p.stage === 'drawing' && index === p.panelsDone && !p.finishing;

    // Float gently; the panel being drawn leans in and wobbles
    outer.current.position.y = Math.sin(t * 1.1 + index * 1.7) * 0.07;
    const lean = drawingNow ? 0.35 : 0;
    outer.current.position.z = damp(outer.current.position.z, lean - Math.abs(index - 1) * 0.35, 4, delta);
    outer.current.rotation.z = drawingNow ? Math.sin(t * 6) * 0.025 : damp(outer.current.rotation.z, 0, 6, delta);

    // Flip to the finished side once drawn
    flip.current.rotation.y = damp(flip.current.rotation.y, done ? Math.PI : 0, 3.2, delta);

    glow.current.material.opacity = damp(
      glow.current.material.opacity,
      drawingNow ? 0.45 + Math.sin(t * 4) * 0.2 : 0,
      5,
      delta,
    );

    // Script lines are written one after another across the three panels
    const writing = p.stage !== 'grounding';
    const since = writing ? t - p.scriptAt : 0;
    lines.current.forEach((m, j) => {
      if (!m) return;
      const order = index * LINES.length + j;
      const target = writing ? THREE.MathUtils.clamp((since - order * 0.22) / 0.45, 0, 1) : 0;
      m.scale.x = damp(m.scale.x, target * LINES[j].w, 8, delta);
    });
  });

  const x = (index - 1) * GAP;
  return (
    <group ref={outer} position={[x, 0, 0]} rotation={[0, (1 - index) * 0.22, 0]}>
      <mesh ref={glow} geometry={geo.glow} position={[0, 0, -0.06]}>
        <meshBasicMaterial color="#E8A33D" transparent opacity={0} toneMapped={false} depthWrite={false} />
      </mesh>
      <group ref={flip}>
        <mesh geometry={geo.body}>
          <meshStandardMaterial color="#E9E1CC" roughness={0.9} />
        </mesh>
        <mesh geometry={geo.face} position={[0, 0, 0.021]}>
          <meshBasicMaterial map={tex.paper} toneMapped={false} />
        </mesh>
        {LINES.map((l, j) => (
          <mesh
            key={j}
            ref={(m) => { lines.current[j] = m; }}
            geometry={geo.line}
            position={[-0.42, l.y - 0.12, 0.023]}
            scale={[0.0001, 1, 1]}
          >
            <meshBasicMaterial color="#2A2A30" toneMapped={false} />
          </mesh>
        ))}
        <mesh geometry={geo.face} position={[0, 0, -0.021]} rotation={[0, Math.PI, 0]}>
          <meshBasicMaterial map={tex.faces[index % tex.faces.length]} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

function SourceCard({ index, live, tex, geo }) {
  const ref = useRef();
  useFrame((state, delta) => {
    const p = live.current;
    const t = state.clock.elapsedTime;
    const m = ref.current;
    const chosen = p.sourceType !== null && SOURCE_INDEX[p.sourceType] === index;
    const found = p.sourceType !== null;
    const checking = !found && CHECK_INDEX[p.checking] === index;

    let tx; let ty; let tz; let ts; let to;
    if (!found) {
      // Circle around the panels while sources are checked
      const a = t * 0.7 + (index * Math.PI * 2) / 3;
      tx = Math.cos(a) * 2.25;
      ty = 1.05 + Math.sin(a * 2) * 0.12;
      tz = Math.sin(a) * 1.4 + 0.2;
      ts = checking ? 1.35 : 0.9;
      to = checking ? 1 : 0.55;
    } else if (chosen) {
      // The source used settles above the middle panel
      tx = 0;
      ty = 1.12 + Math.sin(t * 1.4) * 0.04;
      tz = 0.5;
      ts = p.stage === 'grounding' ? 1.4 : 1;
      to = p.finishing ? 0 : 1;
    } else {
      tx = m.position.x * 1.02;
      ty = m.position.y + 0.3;
      tz = m.position.z;
      ts = 0.6;
      to = 0;
    }
    m.position.x = damp(m.position.x, tx, 3, delta);
    m.position.y = damp(m.position.y, ty, 3, delta);
    m.position.z = damp(m.position.z, tz, 3, delta);
    const s = damp(m.scale.x, ts, 5, delta);
    m.scale.set(s, s, s);
    m.material.opacity = damp(m.material.opacity, to, 4, delta);
    m.visible = m.material.opacity > 0.01;
    m.quaternion.copy(state.camera.quaternion);
  });
  return (
    <mesh ref={ref} geometry={geo.icon} position={[0, 1, 0]}>
      <meshBasicMaterial map={tex.icons[index]} transparent opacity={0} toneMapped={false} depthWrite={false} />
    </mesh>
  );
}

function Rig({ live, children }) {
  const root = useRef();
  const size = useThree((s) => s.size);
  useFrame((state, delta) => {
    const p = live.current;
    const { camera, pointer } = state;
    // Fit all three panels in view whatever the canvas shape
    const aspect = size.width / size.height;
    const fitZ = Math.max(5.2, 5.3 / (2 * Math.tan(THREE.MathUtils.degToRad(20)) * aspect));
    camera.position.z = damp(camera.position.z, fitZ, 4, delta);
    // Tilt towards the pointer
    root.current.rotation.y = damp(root.current.rotation.y, pointer.x * 0.22, 3, delta);
    root.current.rotation.x = damp(root.current.rotation.x, -pointer.y * 0.12 + 0.04, 3, delta);
    // Rush forward when the comic is ready
    root.current.position.z = damp(root.current.position.z, p.finishing ? 2.6 : 0, 3.5, delta);
    root.current.position.y = damp(root.current.position.y, p.finishing ? -0.1 : -0.12, 3, delta);
  });
  return <group ref={root}>{children}</group>;
}

function Scene({ live, onSlow, watch }) {
  const tex = useTextures();
  const geo = useGeometries();
  useEffect(() => () => {
    Object.values(geo).forEach((g) => g.dispose());
    [tex.paper, ...tex.faces, ...tex.icons].forEach((t) => t.dispose());
  }, [geo, tex]);

  return (
    <>
      <ambientLight intensity={0.9} />
      <directionalLight position={[3, 4, 5]} intensity={1.1} />
      <Rig live={live}>
        {[0, 1, 2].map((i) => <Panel key={i} index={i} live={live} tex={tex} geo={geo} />)}
        {[0, 1, 2].map((i) => <SourceCard key={i} index={i} live={live} tex={tex} geo={geo} />)}
      </Rig>
      <FrameWatch onSlow={onSlow} disabled={!watch} />
    </>
  );
}

export default function LoadingScene({ progress, finishing = false, onSlow, watchFrameRate = true }) {
  // Latest progress for the render loop, without re-creating the scene
  const live = useRef({ stage: 'grounding', checking: null, sourceType: null, panelsDone: 0, finishing: false, scriptAt: 0 });
  const clockRef = useRef(null);
  const { stage, checking, sourceType, panelsDone } = progress;
  useEffect(() => {
    const prev = live.current;
    // Remember when the script started, so its lines are written from that moment
    const scriptAt = stage !== 'grounding' && prev.stage === 'grounding'
      ? (clockRef.current?.elapsedTime ?? 0)
      : prev.scriptAt;
    live.current = { stage, checking, sourceType, panelsDone, finishing, scriptAt };
  }, [stage, checking, sourceType, panelsDone, finishing]);

  return (
    <Canvas
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 6], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      onCreated={({ clock }) => { clockRef.current = clock; }}
      aria-hidden="true"
    >
      <Scene live={live} onSlow={onSlow} watch={watchFrameRate} />
    </Canvas>
  );
}
