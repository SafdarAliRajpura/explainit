import { useRef, useEffect, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import FrameWatch from '../three/FrameWatch';

/*
 * Home page hero: a loose fan of real comic panels (from the saved examples)
 * floating in space. Every few seconds the front panel spins away to the back
 * and the others step forward. The fan leans towards the pointer, and clicking
 * a panel opens its comic.
 *
 * Budget: 5 cards x 2 meshes, unlit textures, no shadows, pixel ratio <= 1.5.
 */

const { damp } = THREE.MathUtils;
const SIZE = 1.6;
const SHUFFLE_MS = 3400;

// Where each place in the fan sits: [x, y, z], y-rotation, z-rotation, scale
const SLOTS = [
  { p: [0, -0.05, 0.75], ry: 0, rz: 0, s: 1.12 },
  { p: [-0.82, 0.1, 0.15], ry: 0.36, rz: 0.06, s: 1 },
  { p: [0.82, 0.06, 0.1], ry: -0.36, rz: -0.06, s: 1 },
  { p: [-1.38, 0.26, -0.55], ry: 0.52, rz: 0.1, s: 0.92 },
  { p: [1.38, 0.22, -0.6], ry: -0.52, rz: -0.1, s: 0.92 },
];

function Card({ texture, slotOf, index, spinOf, onOpen }) {
  const ref = useRef();
  const [hovered, setHovered] = useState(false);

  useFrame((state, delta) => {
    const g = ref.current;
    const slot = SLOTS[slotOf.current[index]];
    const t = state.clock.elapsedTime;
    const lift = hovered ? 0.12 : 0;
    g.position.x = damp(g.position.x, slot.p[0], 3, delta);
    g.position.y = damp(g.position.y, slot.p[1] + lift + Math.sin(t * 0.9 + index * 1.3) * 0.06, 3, delta);
    g.position.z = damp(g.position.z, slot.p[2] + lift, 3, delta);
    g.rotation.y = damp(g.rotation.y, slot.ry + spinOf.current[index], 2.6, delta);
    g.rotation.z = damp(g.rotation.z, slot.rz, 3, delta);
    const s = damp(g.scale.x, slot.s * (hovered ? 1.04 : 1), 4, delta);
    g.scale.set(s, s, s);
  });

  return (
    <group
      ref={ref}
      position={SLOTS[index].p}
      onClick={(e) => { e.stopPropagation(); onOpen?.(index); }}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHovered(false); document.body.style.cursor = ''; }}
    >
      <mesh>
        <boxGeometry args={[SIZE, SIZE, 0.035]} />
        <meshStandardMaterial color="#1B1B1F" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0, 0.0185]}>
        <planeGeometry args={[SIZE * 0.97, SIZE * 0.97]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, -0.0185]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[SIZE * 0.97, SIZE * 0.97]} />
        <meshBasicMaterial map={texture} toneMapped={false} color="#55524C" />
      </mesh>
    </group>
  );
}

function Deck({ images, onOpen, paused }) {
  // react-three-fiber marks textures used as `map` as sRGB itself
  const textures = useLoader(THREE.TextureLoader, images);

  // Which slot each card is in, and how far it has spun (a full turn per trip to the back)
  const slotOf = useRef(images.map((_, i) => i));
  const spinOf = useRef(images.map(() => 0));

  useEffect(() => {
    if (paused) return undefined;
    const id = setInterval(() => {
      const slots = slotOf.current;
      slots.forEach((slot, card) => {
        if (slot === 0) {
          slots[card] = SLOTS.length - 1;
          spinOf.current[card] += Math.PI * 2;
        } else {
          slots[card] = slot - 1;
        }
      });
    }, SHUFFLE_MS);
    return () => clearInterval(id);
  }, [paused]);

  const root = useRef();
  const size = useThree((s) => s.size);
  useFrame((state, delta) => {
    const { camera, pointer } = state;
    const aspect = size.width / size.height;
    const fitZ = Math.max(4.6, 4.7 / (2 * Math.tan(THREE.MathUtils.degToRad(20)) * aspect));
    camera.position.z = damp(camera.position.z, fitZ, 4, delta);
    root.current.rotation.y = damp(root.current.rotation.y, pointer.x * 0.25, 2.5, delta);
    root.current.rotation.x = damp(root.current.rotation.x, -pointer.y * 0.15, 2.5, delta);
  });

  return (
    <group ref={root}>
      {textures.map((tx, i) => (
        <Card key={i} index={i} texture={tx} slotOf={slotOf} spinOf={spinOf} onOpen={onOpen} />
      ))}
    </group>
  );
}

export default function HeroScene({ images, onOpen, onSlow, watchFrameRate = true, active = true }) {
  useEffect(() => () => { document.body.style.cursor = ''; }, []);
  return (
    <Canvas
      dpr={[1, 1.5]}
      frameloop={active ? 'always' : 'never'}
      camera={{ position: [0, 0, 5.4], fov: 40 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
      aria-hidden="true"
    >
      <ambientLight intensity={1} />
      <directionalLight position={[2, 3, 4]} intensity={0.8} />
      <Deck images={images} onOpen={onOpen} paused={!active} />
      <FrameWatch onSlow={onSlow} disabled={!watchFrameRate} />
    </Canvas>
  );
}
