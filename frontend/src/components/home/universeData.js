// The worlds of the "Topic Universe" on the home page. Each subject is a planet
// and its three moons are example topics that start a comic when picked.
// Topic names stay in English: that is what is sent to the generator, which
// then writes the comic in the visitor's language.

export const WORLDS = [
  { id: 'space', key: 'subjSpace', color: '#8AB4F8', size: 0.46, orbit: 2.3, speed: 0.17, tilt: 0.1, phase: 0.2, ring: true, topics: ['Black Holes', 'How Stars Are Born', 'Life on Mars'] },
  { id: 'life', key: 'subjLife', color: '#7CCB7E', size: 0.38, orbit: 3.05, speed: 0.13, tilt: -0.16, phase: 1.3, topics: ['Photosynthesis', 'How DNA Works', 'How Bees Make Honey'] },
  { id: 'earth', key: 'subjEarth', color: '#4FB6C2', size: 0.42, orbit: 3.75, speed: 0.105, tilt: 0.2, phase: 2.5, topics: ['How Volcanoes Erupt', 'The Water Cycle', 'Climate Change'] },
  { id: 'tech', key: 'subjTech', color: '#B48CF2', size: 0.4, orbit: 4.45, speed: 0.085, tilt: -0.08, phase: 3.7, ring: true, topics: ['How the Internet Works', 'Artificial Intelligence', 'How Batteries Store Energy'] },
  { id: 'history', key: 'subjHistory', color: '#E9876A', size: 0.36, orbit: 5.1, speed: 0.07, tilt: 0.14, phase: 4.8, topics: ['The Roman Empire', 'The Printing Press', 'The Moon Landing'] },
  { id: 'body', key: 'subjBody', color: '#F28CB1', size: 0.34, orbit: 5.7, speed: 0.06, tilt: -0.2, phase: 5.9, topics: ['How the Heart Works', 'The Immune System', 'Why We Sleep'] },
];

/** Where a world sits on its tilted orbit at time t (scene units). */
export function orbitPosition(world, t, out) {
  const a = world.phase + t * world.speed;
  const x = Math.cos(a) * world.orbit;
  const z = Math.sin(a) * world.orbit;
  out.set(x, Math.sin(a) * world.orbit * Math.sin(world.tilt), z * Math.cos(world.tilt));
  return out;
}
