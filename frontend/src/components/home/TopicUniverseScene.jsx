import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import FrameWatch from '../three/FrameWatch';
import { WORLDS, orbitPosition } from './universeData';

/*
 * The Topic Universe: a glowing core with six subject planets on tilted orbits,
 * each with three moons (its example topics). Drag to spin it with inertia;
 * hover a planet to slow time; pick one and the camera flies to it.
 *
 * Labels are DOM elements owned by the parent (crisp, translated); this scene
 * only moves them, by writing a transform to each label ref every frame.
 */

const { damp } = THREE.MathUtils;
const AMBER = '#E8A33D';

// Deterministic pseudo-random numbers, so textures and stars are the same on every visit
function rng(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// A soft round glow, tinted per use through the sprite colour
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.08)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Gas-giant style bands in the planet's colour
function bandTexture(hex, seed) {
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const base = new THREE.Color(hex);
  g.fillStyle = `#${base.getHexString()}`;
  g.fillRect(0, 0, W, H);
  const r = rng(seed);
  for (let i = 0; i < 22; i++) {
    const y = r() * H;
    const h = 2 + r() * 12;
    const shade = base.clone().offsetHSL((r() - 0.5) * 0.04, (r() - 0.5) * 0.2, (r() - 0.5) * 0.3);
    g.fillStyle = `rgba(${Math.round(shade.r * 255)},${Math.round(shade.g * 255)},${Math.round(shade.b * 255)},${0.35 + r() * 0.5})`;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 2);
    g.lineTo(W, y + h);
    for (let x = W; x >= 0; x -= 16) g.lineTo(x, y + h + Math.sin(x * 0.04 + i) * 2);
    g.closePath();
    g.fill();
  }
  // a storm spot
  g.fillStyle = 'rgba(255,255,255,0.22)';
  g.beginPath();
  g.ellipse(W * r(), H * (0.3 + r() * 0.4), 14, 6, 0, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function Stars() {
  const ref = useRef();
  const geo = useMemo(() => {
    const r = rng(7);
    const n = 1400;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const tint = [new THREE.Color('#ffffff'), new THREE.Color('#cfe0ff'), new THREE.Color('#ffe2b8')];
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const rad = 22 + r() * 30;
      const s = Math.sqrt(1 - u * u);
      pos.set([Math.cos(th) * s * rad, u * rad, Math.sin(th) * s * rad], i * 3);
      const c = tint[Math.floor(r() * 3)];
      const k = 0.4 + r() * 0.6;
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame((_, delta) => {
    ref.current.rotation.y += delta * 0.006;
  });
  return (
    <points ref={ref} geometry={geo}>
      <pointsMaterial size={0.11} sizeAttenuation vertexColors transparent opacity={0.9} depthWrite={false} />
    </points>
  );
}

function Core({ glow }) {
  const shell = useRef();
  const halo = useRef();
  const ring = useRef();
  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    shell.current.rotation.y += delta * 0.25;
    shell.current.rotation.x += delta * 0.1;
    ring.current.rotation.z += delta * 0.4;
    const s = 3.2 + Math.sin(t * 1.6) * 0.18;
    halo.current.scale.set(s, s, 1);
  });
  return (
    <group>
      <mesh>
        <sphereGeometry args={[0.5, 48, 48]} />
        <meshBasicMaterial color="#FFD08A" toneMapped={false} />
      </mesh>
      <mesh ref={shell}>
        <icosahedronGeometry args={[0.78, 1]} />
        <meshBasicMaterial color={AMBER} wireframe transparent opacity={0.35} toneMapped={false} />
      </mesh>
      <mesh ref={ring} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[1.05, 0.012, 8, 96]} />
        <meshBasicMaterial color={AMBER} transparent opacity={0.6} toneMapped={false} />
      </mesh>
      <sprite ref={halo} scale={[3.2, 3.2, 1]}>
        <spriteMaterial map={glow} color={AMBER} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.9} />
      </sprite>
      <sprite scale={[9, 9, 1]}>
        <spriteMaterial map={glow} color="#B0602A" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.35} />
      </sprite>
      <pointLight color="#FFC27A" intensity={60} distance={0} decay={1.6} />
    </group>
  );
}

function OrbitLine({ world, highlight }) {
  const line = useMemo(() => {
    const pts = [];
    const v = new THREE.Vector3();
    const w = { ...world, speed: 1, phase: 0 };
    for (let i = 0; i <= 160; i++) pts.push(orbitPosition(w, (i / 160) * Math.PI * 2, v).clone());
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color: world.color, transparent: true, opacity: 0.16, depthWrite: false });
    return new THREE.Line(g, m);
  }, [world]);
  useEffect(() => () => { line.geometry.dispose(); line.material.dispose(); }, [line]);
  const ref = useRef();
  useFrame((_, delta) => {
    const m = ref.current.material;
    m.opacity = damp(m.opacity, highlight ? 0.55 : 0.16, 6, delta);
  });
  return <primitive ref={ref} object={line} />;
}

function Planet({ world, index, sim, glow, hovered, selected, dimmed, focusTopic, onHover, onPick, controls }) {
  const group = useRef();
  const body = useRef();
  const atmo = useRef();
  const moons = useRef([]);
  const moonGlows = useRef([]);
  const tex = useMemo(() => bandTexture(world.color, 11 + index * 31), [world.color, index]);
  useEffect(() => () => tex.dispose(), [tex]);
  const active = hovered || selected;

  useFrame((state, delta) => {
    const t = sim.current.t;
    orbitPosition(world, t, group.current.position);
    body.current.rotation.y += delta * (0.25 + index * 0.03);
    const s = damp(group.current.scale.x, selected ? 1.2 : dimmed ? 0.6 : hovered ? 1.15 : 1, 5, delta);
    group.current.scale.setScalar(s);
    atmo.current.material.opacity = damp(atmo.current.material.opacity, active ? 0.95 : 0.5, 6, delta);
    moons.current.forEach((m, k) => {
      if (!m) return;
      const a = t * (1.1 + k * 0.35) * 2.2 + k * 2.1;
      const r = world.size * (1.9 + k * 0.45);
      m.position.set(Math.cos(a) * r, Math.sin(a * 0.7 + k) * world.size * 0.5, Math.sin(a) * r);
      const glowOn = selected && focusTopic === k;
      m.scale.setScalar(damp(m.scale.x, glowOn ? 1.9 : 1, 8, delta));
      const gl = moonGlows.current[k];
      gl.position.copy(m.position);
      gl.material.opacity = damp(gl.material.opacity, selected ? (glowOn ? 1 : 0.45) : 0.12, 8, delta);
    });
  });

  return (
    <group ref={group}>
      <mesh
        ref={body}
        onPointerOver={(e) => { e.stopPropagation(); onHover(index); }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          e.stopPropagation();
          if (controls.current.moved < 6) onPick(index);
        }}
      >
        <sphereGeometry args={[world.size, 48, 48]} />
        <meshStandardMaterial map={tex} roughness={0.75} metalness={0.05} emissive={world.color} emissiveIntensity={0.18} />
      </mesh>
      {/* a bigger invisible sphere so small planets are easy to hit */}
      <mesh
        visible={false}
        onPointerOver={(e) => { e.stopPropagation(); onHover(index); }}
        onPointerOut={() => onHover(null)}
        onClick={(e) => {
          e.stopPropagation();
          if (controls.current.moved < 6) onPick(index);
        }}
      >
        <sphereGeometry args={[world.size * 1.7, 12, 12]} />
        <meshBasicMaterial />
      </mesh>
      <sprite ref={atmo} scale={[world.size * 4, world.size * 4, 1]}>
        <spriteMaterial map={glow} color={world.color} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.5} />
      </sprite>
      {world.ring && (
        <mesh rotation={[Math.PI / 2.3, 0.25, 0]}>
          <ringGeometry args={[world.size * 1.35, world.size * 1.9, 64]} />
          <meshBasicMaterial color={world.color} transparent opacity={0.4} side={THREE.DoubleSide} depthWrite={false} toneMapped={false} />
        </mesh>
      )}
      {world.topics.map((topic, k) => (
        <group key={topic}>
          <mesh ref={(m) => { moons.current[k] = m; }}>
            <sphereGeometry args={[world.size * 0.16, 16, 16]} />
            <meshStandardMaterial color="#F4EEE2" roughness={0.9} emissive={world.color} emissiveIntensity={0.25} />
          </mesh>
          <sprite ref={(m) => { moonGlows.current[k] = m; }} scale={[world.size * 0.9, world.size * 0.9, 1]}>
            <spriteMaterial map={glow} color={world.color} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.12} />
          </sprite>
        </group>
      ))}
    </group>
  );
}

function Universe({ selected, hovered, focusTopic, onHover, onPick, onBackground, labelRefs, layout, onSlow, watch }) {
  const system = useRef();
  const sim = useRef({ t: 0, speed: 1 });
  const controls = useRef({ yaw: 0.4, pitch: 0.32, vel: 0.06, dragging: false, moved: 0, lastX: 0, lastY: 0 });
  const glow = useMemo(() => glowTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const { gl, size } = useThree();
  const look = useRef(new THREE.Vector3());
  const tmp = useMemo(() => ({ p: new THREE.Vector3(), q: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3() }), []);

  // drag to spin, with inertia
  useEffect(() => {
    const el = gl.domElement;
    const c = controls.current;
    const down = (e) => {
      c.dragging = true;
      c.moved = 0;
      c.lastX = e.clientX;
      c.lastY = e.clientY;
    };
    const move = (e) => {
      if (!c.dragging) return;
      const dx = e.clientX - c.lastX;
      const dy = e.clientY - c.lastY;
      c.moved += Math.abs(dx) + Math.abs(dy);
      c.lastX = e.clientX;
      c.lastY = e.clientY;
      c.vel = dx * 0.005;
      c.yaw += dx * 0.005;
      c.pitch = THREE.MathUtils.clamp(c.pitch + dy * 0.003, -0.1, 0.9);
    };
    const up = () => { c.dragging = false; };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  }, [gl]);

  useFrame((state, delta) => {
    const { camera } = state;
    const c = controls.current;
    const focus = selected !== null;
    // time slows while hovering and stops while a world is open
    sim.current.speed = damp(sim.current.speed, focus ? 0 : hovered !== null ? 0.2 : 1, 4, delta);
    sim.current.t += delta * sim.current.speed;

    if (!c.dragging) {
      c.vel = damp(c.vel, focus ? 0 : 0.0016, 1.5, delta);
      c.yaw += c.vel;
    }
    system.current.rotation.y = c.yaw;
    system.current.rotation.x = c.pitch * 0.35;

    // camera: wide shot, or close to the chosen world
    const aspect = size.width / size.height;
    const wide = aspect < 1 ? 17.5 / aspect ** 0.55 : 13.5;
    const home = tmp.q.set(0, wide * Math.sin(0.24 + c.pitch * 0.4), wide * Math.cos(0.24 + c.pitch * 0.4));
    let target = tmp.dir.set(0, 0, 0);
    let goal = home;
    if (focus) {
      const planet = system.current.children[1 + selected];
      planet.getWorldPosition(tmp.p);
      // come in from outside the orbit and a little above, with the core glowing behind
      const outward = new THREE.Vector3(tmp.p.x, 0, tmp.p.z).normalize();
      const toHome = home.clone().sub(tmp.p).normalize();
      const away = outward.multiplyScalar(0.8).addScaledVector(toHome, 0.6).add(new THREE.Vector3(0, 0.45, 0)).normalize();
      goal = tmp.p.clone().addScaledVector(away, aspect < 1 ? 5.4 : 4.2);
      // keep the world clear of the topic panel: beside it on desktop (mirrored for RTL), above it on phones
      tmp.right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      tmp.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
      target = tmp.p.clone();
      if (layout === 'side') target.addScaledVector(tmp.right, -1.05);
      else if (layout === 'side-rtl') target.addScaledVector(tmp.right, 1.05);
      else target.addScaledVector(tmp.up, -1.35);
    }
    const k = focus ? 2.6 : 2;
    camera.position.x = damp(camera.position.x, goal.x, k, delta);
    camera.position.y = damp(camera.position.y, goal.y, k, delta);
    camera.position.z = damp(camera.position.z, goal.z, k, delta);
    look.current.x = damp(look.current.x, target.x, k, delta);
    look.current.y = damp(look.current.y, target.y, k, delta);
    look.current.z = damp(look.current.z, target.z, k, delta);
    camera.lookAt(look.current);

    // move the DOM labels onto their planets
    labelRefs.current.forEach((el, i) => {
      if (!el) return;
      const planet = system.current.children[1 + i];
      planet.getWorldPosition(tmp.p);
      tmp.p.y += WORLDS[i].size * 1.25 * planet.scale.x;
      tmp.p.project(camera);
      const x = (tmp.p.x * 0.5 + 0.5) * size.width;
      const y = (-tmp.p.y * 0.5 + 0.5) * size.height;
      const front = tmp.p.z < 1;
      el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.visibility = front ? 'visible' : 'hidden';
    });
  });

  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[-6, 4, 5]} intensity={0.5} color="#9DB8FF" />
      <Stars />
      {/* click on empty space closes the open world */}
      <mesh position={[0, 0, -30]} onClick={() => controls.current.moved < 6 && onBackground()}>
        <planeGeometry args={[400, 400]} />
        <meshBasicMaterial visible={false} />
      </mesh>
      <group ref={system}>
        <Core glow={glow} />
        {WORLDS.map((w, i) => (
          <Planet
            key={w.id}
            world={w}
            index={i}
            sim={sim}
            glow={glow}
            hovered={hovered === i}
            selected={selected === i}
            dimmed={selected !== null && selected !== i}
            focusTopic={focusTopic}
            onHover={onHover}
            onPick={onPick}
            controls={controls}
          />
        ))}
        {WORLDS.map((w, i) => <OrbitLine key={w.id} world={w} highlight={hovered === i || selected === i} />)}
      </group>
      <FrameWatch onSlow={onSlow} disabled={!watch} />
    </>
  );
}

export default function TopicUniverseScene({ active = true, ...props }) {
  return (
    <Canvas
      dpr={[1, 1.6]}
      frameloop={active ? 'always' : 'never'}
      camera={{ position: [0, 3.2, 13.5], fov: 42, near: 0.1, far: 200 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      onPointerMissed={() => {}}
      aria-hidden="true"
      style={{ touchAction: 'pan-y' }}
    >
      <Universe {...props} />
    </Canvas>
  );
}
