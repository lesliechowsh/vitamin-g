import {
  WORLD, HARP_DEFS, clamp, smoothstep, mix, evalVec3Spline, evalFritschCarlson, gondolaPose
} from '../core/layout.js';

const SHOTS = [
  {
    id: 0,
    name: 'Ridge & Gorge Establishing',
    t0: 0.0,
    t1: 6.0,
    aperture: 0.010,
    subFrames: 4,
    camKeys: [
      { t: 0.0, p: [-11.8, 5.4, -19.5] },
      { t: 3.0, p: [-10.2, 4.7, -12.4] },
      { t: 6.0, p: [-8.2, 4.0, -4.6] }
    ],
    lookKeys: [
      { t: 0.0, p: [-0.4, 1.9, -5.0] },
      { t: 3.0, p: [-0.2, 1.8, -2.0] },
      { t: 6.0, p: [0.0, 1.4, 2.5] }
    ],
    focusDist: 16.0,
    fov: 46,
    caption: 'I · Twilight Over Krongrat Gorge'
  },
  {
    id: 1,
    name: 'Aeolian Harps & Wind Shimmer',
    t0: 6.0,
    t1: 11.5,
    aperture: 0.022,
    subFrames: 6,
    camKeys: [
      { t: 6.0, p: [-0.6, 2.0, -21.2] },
      { t: 8.8, p: [-1.1, 1.85, -17.8] },
      { t: 11.5, p: [-1.4, 1.85, -14.2] }
    ],
    lookKeys: [
      { t: 6.0, p: [-2.55, 1.55, -18.4] },
      { t: 8.8, p: [2.35, 1.48, -14.6] },
      { t: 11.5, p: [-3.55, 1.55, -11.8] }
    ],
    focusDist: 4.4,
    fov: 44,
    caption: 'II · Copper & Slate Aeolian Resonators'
  },
  {
    id: 2,
    name: 'Gondola Ascent Above the Mist',
    t0: 11.5,
    t1: 17.0,
    aperture: 0.016,
    subFrames: 5,
    camKeys: [
      { t: 11.5, p: [5.2, -1.4, 27.5] },
      { t: 14.2, p: [4.4, 0.2, 21.8] },
      { t: 17.0, p: [3.9, 1.6, 16.2] }
    ],
    lookKeys: null, // Dynamic tracking on ascending gondola!
    focusDist: 7.5,
    fov: 42,
    caption: 'III · Valley Haul From the Mist'
  },
  {
    id: 3,
    name: 'Bullwheel Headframe & Terminus Hearth',
    t0: 17.0,
    t1: 22.0,
    aperture: 0.018,
    subFrames: 6,
    camKeys: [
      { t: 17.0, p: [5.4, 5.4, -0.2] },
      { t: 19.5, p: [4.4, 3.4, 0.2] },
      { t: 22.0, p: [3.1, 1.95, 1.4] }
    ],
    lookKeys: [
      { t: 17.0, p: [0.0, 4.75, -2.05] },
      { t: 19.5, p: [0.0, 2.85, -3.9] },
      { t: 22.0, p: [-0.4, 1.55, -5.8] }
    ],
    focusDist: 5.5,
    fov: 44,
    caption: 'IV · Bullwheel & Station Hearth'
  },
  {
    id: 4,
    name: 'Harmonic Lock & Docking',
    t0: 22.0,
    t1: 27.0,
    aperture: 0.020,
    subFrames: 6,
    camKeys: [
      { t: 22.0, p: [3.9, 2.25, -0.4] },
      { t: 24.5, p: [3.55, 2.05, 0.25] },
      { t: 27.0, p: [3.15, 1.85, 0.65] }
    ],
    lookKeys: [
      { t: 22.0, p: [1.1, 1.05, 2.2] },
      { t: 24.5, p: [0.4, 1.0, 3.1] },
      { t: 27.0, p: [0.0, 1.0, 3.65] }
    ],
    focusDist: 3.8,
    fov: 46,
    caption: 'V · Harmonic Lock & Docking Cradle'
  },
  {
    id: 5,
    name: 'Twilight Stillness Pullback',
    t0: 27.0,
    t1: 32.0,
    aperture: 0.010,
    subFrames: 4,
    camKeys: [
      { t: 27.0, p: [0.0, 2.8, 8.2] },
      { t: 29.5, p: [-5.2, 4.9, 15.2] },
      { t: 32.0, p: [-9.2, 7.1, 22.5] }
    ],
    lookKeys: [
      { t: 27.0, p: [0.0, 1.4, -2.0] },
      { t: 29.5, p: [-0.4, 1.5, -5.0] },
      { t: 32.0, p: [-0.6, 1.4, -7.5] }
    ],
    focusDist: 18.0,
    fov: 48,
    caption: 'VI · Alpenglow Stillness'
  }
];

export function evalFilm(rawT) {
  const t = clamp(rawT, 0, WORLD.FILM_DURATION);
  let shot = SHOTS[SHOTS.length - 1];
  for (const s of SHOTS) {
    if (t >= s.t0 && t < s.t1) {
      shot = s;
      break;
    }
  }

  // Smooth deterministic mechanical progression across the 32s short
  // Harps lock sequentially as wind builds, brake engages at 23.2s, gondola docks cleanly at 26.4s
  const harpTensions = HARP_DEFS.map((h, i) => {
    const start = 5.0 + i * 5.2;
    const end = start + 4.8;
    return mix(h.initTension, h.targetTension, smoothstep(start, end, t));
  });
  const harpsLocked = t >= 20.5;
  const brakeEngaged = smoothstep(22.6, 23.6, t);
  const gondolaProgress = smoothstep(2.0, 26.4, t);
  const cableMoving = t > 2.0 && t < 26.4;

  const camPos = evalVec3Spline(shot.camKeys, t);
  let lookAt;
  if (shot.lookKeys) {
    lookAt = evalVec3Spline(shot.lookKeys, t);
  } else {
    const gp = gondolaPose(gondolaProgress);
    lookAt = [0.0, gp.cabinFloorY + 1.15, gp.cabinCenterZ];
  }

  // Gentle twilight deepening over the 32s arc
  const twilightFade = smoothstep(14.0, 31.5, t);

  // Seek-safe title & caption opacity (zero CSS transition!)
  const titleIn = smoothstep(0.6, 1.5, t);
  const titleOut = 1.0 - smoothstep(4.5, 5.5, t);
  const titleOpacity = titleIn * titleOut;
  const veilOpacity = titleOpacity * 0.92;

  const shotFadeIn = smoothstep(shot.t0 + 0.35, shot.t0 + 0.85, t);
  const shotFadeOut = 1.0 - smoothstep(shot.t1 - 0.75, shot.t1 - 0.25, t);
  const captionOpacity = (shot.id === 0 ? 0.0 : shotFadeIn * shotFadeOut) * 0.85;

  // Opening fade-from-black & ending fade-to-black
  const openFade = 1.0 - smoothstep(0.0, 0.75, t);
  const endFade = smoothstep(30.2, 32.0, t);
  const fade = Math.max(openFade, endFade);

  // Interior acoustic enclosure factor (higher when camera passes close to open front windows/hearth)
  const enclosure = shot.id === 3 ? smoothstep(19.5, 22.0, t) * 0.45 : 0.0;

  return {
    t,
    shot,
    camPos,
    lookAt,
    fov: shot.fov,
    focusDist: shot.focusDist,
    aperture: shot.aperture,
    subFrames: shot.subFrames,
    harpTensions,
    harpsLocked,
    brakeEngaged,
    gondolaProgress,
    cableMoving,
    twilightFade,
    titleOpacity,
    veilOpacity,
    captionOpacity,
    captionText: shot.caption,
    letterbox: 0.045,
    fade,
    enclosure
  };
}
