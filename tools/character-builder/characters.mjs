// Fighter body + outfit specifications for the character builder.
//
// Every fighter here is an ORIGINAL design. Bodies are produced from the CC0 MakeHuman/MPFB
// parametric base mesh (macro sliders + a few facial shape targets), so no face or body is
// scanned from, traced from, or modelled on any real person.
//
// Units in region rules are MakeHuman decimetres in the rest pose (before the T-pose bake).

export const CHARACTERS = {
  phantom: {
    label: 'The Phantom',
    macro: { gender: 1, muscle: 0.62, weight: 0.42, height: 0.5, proportions: 0.8, african: 0.85, asian: 0.0, caucasian: 0.15 },
    // Small original facial shape choices (MPFB target name -> weight).
    shape: {
      'cheek/l-cheek-bones-incr': 0.5, 'cheek/r-cheek-bones-incr': 0.5,
      'chin/chin-prominent-incr': 0.35, 'chin/chin-width-incr': 0.2,
      'head/head-oval': 0.4, 'nose/nose-scale-vert-incr': 0.25, 'nose/nose-flaring-incr': 0.3,
      'mouth/mouth-lowerlip-volume-incr': 0.3, 'eyebrows/eyebrows-trans-down': 0.25,
    },
    skin: { tone: [0.17, 0.075, 0.036], lips: [0.07, 0.022, 0.017], brow: [0.008, 0.005, 0.004], browStrength: 0.85, beard: 0.55 },
    hair: { style: 'crop', thickness: 0.06 },
    outfit: [
      { name: 'shirt', region: 'torso', offset: 0.04, sleeves: 'none', bottom: 'waist', smooth: 6 },
      { name: 'pants', region: 'legs', offset: 0.07, smooth: 5 },
      { name: 'accent', region: 'belt', offset: 0.1, smooth: 3 },
      { name: 'jacket', region: 'torso', offset: 0.13, sleeves: 'long', bottom: 'hip', openFront: 0.45, openFrom: 'waist', smooth: 8 },
      { name: 'shoes', region: 'feet', offset: 0.12, smooth: 30, smoothEdges: true, sole: true },
    ],
    accessories: [],
  },
  empress: {
    label: 'The Empress',
    macro: { gender: 0, muscle: 0.6, weight: 0.5, height: 0.5, proportions: 0.85, african: 0.9, asian: 0.0, caucasian: 0.1, cupsize: 0.55, firmness: 0.6 },
    shape: {
      'cheek/l-cheek-bones-incr': 0.6, 'cheek/r-cheek-bones-incr': 0.6,
      'mouth/mouth-upperlip-volume-incr': 0.4, 'mouth/mouth-lowerlip-volume-incr': 0.45,
      'chin/chin-prominent-incr': 0.2, 'head/head-oval': 0.5, 'nose/nose-flaring-incr': 0.25,
      'eyebrows/eyebrows-angle-up': 0.3,
    },
    skin: { tone: [0.13, 0.055, 0.027], lips: [0.075, 0.02, 0.018], brow: [0.006, 0.004, 0.003], browStrength: 0.9, beard: 0 },
    hair: { style: 'updo', thickness: 0.05 },
    outfit: [
      { name: 'top', region: 'torso', offset: 0.045, sleeves: 'none', bottom: 'waist', smooth: 4 },
      { name: 'pants', region: 'legs', offset: 0.06, smooth: 5 },
      { name: 'boots', region: 'boots', offset: 0.1, smooth: 25, sole: true },
      { name: 'coat', region: 'torso', offset: 0.15, sleeves: 'long', bottom: 'hip', openFront: 0.6, openFrom: 'hip', smooth: 8 },
      { name: 'coat', region: 'coatTail', offset: 0.14 },
    ],
    accessories: ['circlet'],
  },
  // ---------------- R&B Legends roster (original designs from the approved concept sheets; generic faces)
  'moon-phantom': {
    label: 'Moon Phantom',
    macro: { gender: 1, muscle: 0.55, weight: 0.35, height: 0.55, proportions: 0.85, african: 0.55, asian: 0.05, caucasian: 0.4 },
    shape: { 'chin/chin-prominent-incr': 0.25, 'head/head-oval': 0.5, 'nose/nose-scale-vert-incr': 0.15, 'cheek/l-cheek-bones-incr': 0.35, 'cheek/r-cheek-bones-incr': 0.35 },
    skin: { tone: [0.24, 0.13, 0.075], lips: [0.11, 0.045, 0.035], brow: [0.008, 0.005, 0.004], browStrength: 0.8, beard: 0 },
    hair: { style: 'curls', thickness: 0.08, volume: 0.18, color: [0.01, 0.007, 0.005] },
    outfit: [
      { name: 'shirt', region: 'torso', offset: 0.04, sleeves: 'long', bottom: 'waist', smooth: 6 },
      { name: 'pants', region: 'legs', offset: 0.06, smooth: 5 },
      { name: 'accent', region: 'belt', offset: 0.1, smooth: 3 },
      { name: 'gloves', region: 'hands', offset: 0.03, smooth: 1 },
      { name: 'jacket', region: 'torso', offset: 0.13, sleeves: 'long', bottom: 'hip', openFront: 0.4, openFrom: 'waist', smooth: 8 },
      { name: 'tails', region: 'coatTail', offset: 0.12 },
      { name: 'boots', region: 'boots', offset: 0.09, smooth: 25, sole: true },
    ],
    accessories: [],
  },
  'gravity-x': {
    label: 'Gravity X',
    macro: { gender: 1, muscle: 0.7, weight: 0.4, height: 0.45, proportions: 0.8, african: 0.9, asian: 0.0, caucasian: 0.1 },
    shape: { 'chin/chin-width-incr': 0.3, 'nose/nose-flaring-incr': 0.35, 'mouth/mouth-lowerlip-volume-incr': 0.25, 'eyebrows/eyebrows-trans-down': 0.2 },
    skin: { tone: [0.12, 0.052, 0.026], lips: [0.06, 0.02, 0.016], brow: [0.006, 0.004, 0.003], browStrength: 0.85, beard: 0.35 },
    hair: { style: 'locs', thickness: 0.07, length: 2.6, color: [0.012, 0.008, 0.006] },
    outfit: [
      { name: 'shirt', region: 'torso', offset: 0.04, sleeves: 'short', bottom: 'waist', smooth: 6 },
      { name: 'pants', region: 'legs', offset: 0.13, smooth: 9 },
      { name: 'accent', region: 'belt', offset: 0.16, smooth: 3 },
      { name: 'gloves', region: 'hands', offset: 0.03, smooth: 1, fingerless: true },
      { name: 'jacket', region: 'torso', offset: 0.12, sleeves: 'none', bottom: 'hip', openFront: 0.35, openFrom: 'waist', smooth: 8 },
      { name: 'shoes', region: 'feet', offset: 0.14, smooth: 30, smoothEdges: true, sole: true },
    ],
    accessories: ['headphones'],
  },
  'titan-soul': {
    label: 'Titan Soul',
    macro: { gender: 1, muscle: 0.95, weight: 0.75, height: 0.62, proportions: 0.7, african: 0.95, asian: 0.0, caucasian: 0.05 },
    shape: { 'chin/chin-width-incr': 0.45, 'chin/chin-prominent-incr': 0.3, 'nose/nose-flaring-incr': 0.4, 'head/head-square': 0.4, 'eyebrows/eyebrows-trans-down': 0.3 },
    skin: { tone: [0.1, 0.042, 0.022], lips: [0.055, 0.018, 0.015], brow: [0.005, 0.003, 0.002], browStrength: 0.9, beard: 0.8 },
    hair: { style: 'crop', thickness: 0.1, color: [0.01, 0.007, 0.005] },
    outfit: [
      { name: 'shirt', region: 'torso', offset: 0.05, sleeves: 'long', bottom: 'waist', smooth: 6 },
      { name: 'pants', region: 'legs', offset: 0.12, smooth: 9 },
      { name: 'accent', region: 'belt', offset: 0.15, smooth: 3 },
      { name: 'coat', region: 'torso', offset: 0.17, sleeves: 'long', bottom: 'hip', openFront: 0.55, openFrom: 'hip', smooth: 8 },
      { name: 'coat', region: 'coatTail', offset: 0.16 },
      { name: 'shoes', region: 'feet', offset: 0.13, smooth: 30, smoothEdges: true, sole: true },
    ],
    accessories: [],
  },
  'queen-solara': {
    label: 'Queen Solara',
    macro: { gender: 0, muscle: 0.55, weight: 0.5, height: 0.55, proportions: 0.9, african: 0.6, asian: 0.0, caucasian: 0.4, cupsize: 0.55, firmness: 0.6 },
    shape: { 'cheek/l-cheek-bones-incr': 0.5, 'cheek/r-cheek-bones-incr': 0.5, 'mouth/mouth-upperlip-volume-incr': 0.3, 'head/head-oval': 0.5, 'eyebrows/eyebrows-angle-up': 0.25 },
    skin: { tone: [0.2, 0.1, 0.055], lips: [0.1, 0.035, 0.03], brow: [0.01, 0.006, 0.004], browStrength: 0.8, beard: 0 },
    hair: { style: 'long', curly: true, thickness: 0.08, volume: 0.32, length: 2.6, color: [0.03, 0.016, 0.008] },
    outfit: [
      { name: 'top', region: 'torso', offset: 0.045, sleeves: 'none', bottom: 'waist', smooth: 4 },
      { name: 'pants', region: 'legs', offset: 0.05, smooth: 5 },
      { name: 'boots', region: 'boots', offset: 0.09, smooth: 20, sole: true, high: 1.3 },
      { name: 'coat', region: 'torso', offset: 0.15, sleeves: 'long', bottom: 'hip', openFront: 0.6, openFrom: 'hip', smooth: 8 },
      { name: 'coat', region: 'coatTail', offset: 0.14 },
    ],
    accessories: ['sunCrown'],
  },
  'shadow-angel': {
    label: 'Shadow Angel',
    macro: { gender: 0, muscle: 0.6, weight: 0.4, height: 0.5, proportions: 0.85, african: 0.4, asian: 0.3, caucasian: 0.3, cupsize: 0.45, firmness: 0.65 },
    shape: { 'cheek/l-cheek-bones-incr': 0.4, 'cheek/r-cheek-bones-incr': 0.4, 'chin/chin-prominent-incr': 0.15, 'head/head-oval': 0.4 },
    skin: { tone: [0.22, 0.12, 0.07], lips: [0.09, 0.035, 0.03], brow: [0.006, 0.004, 0.003], browStrength: 0.85, beard: 0 },
    hair: { style: 'bob', thickness: 0.07, volume: 0.16, length: -0.05, color: [0.006, 0.005, 0.005] },
    outfit: [
      { name: 'top', region: 'torso', offset: 0.04, sleeves: 'none', bottom: 1.3, smooth: 4 },
      { name: 'pants', region: 'legs', offset: 0.12, smooth: 9 },
      { name: 'accent', region: 'belt', offset: 0.15, smooth: 3 },
      { name: 'jacket', region: 'torso', offset: 0.19, sleeves: 'long', bottom: 'hip', openFront: 0.7, openFrom: 'hip', smooth: 10 },
      { name: 'shoes', region: 'feet', offset: 0.13, smooth: 30, smoothEdges: true, sole: true },
    ],
    accessories: ['shades'],
  },
  'miss-voltage': {
    label: 'Miss Voltage',
    macro: { gender: 0, muscle: 0.62, weight: 0.38, height: 0.55, proportions: 0.9, african: 0.3, asian: 0.2, caucasian: 0.5, cupsize: 0.45, firmness: 0.7 },
    shape: { 'cheek/l-cheek-bones-incr': 0.45, 'cheek/r-cheek-bones-incr': 0.45, 'mouth/mouth-upperlip-volume-incr': 0.25, 'eyebrows/eyebrows-angle-up': 0.35 },
    skin: { tone: [0.3, 0.17, 0.11], lips: [0.13, 0.04, 0.06], brow: [0.008, 0.005, 0.004], browStrength: 0.85, beard: 0 },
    hair: { style: 'ponytail', braid: true, thickness: 0.06, volume: 0.05, color: [0.008, 0.006, 0.006] },
    outfit: [
      { name: 'top', region: 'torso', offset: 0.04, sleeves: 'none', bottom: 1.4, smooth: 4 },
      { name: 'pants', region: 'legs', offset: 0.06, smooth: 5 },
      { name: 'accent', region: 'belt', offset: 0.1, smooth: 3 },
      { name: 'gloves', region: 'hands', offset: 0.03, smooth: 1, fingerless: true },
      { name: 'boots', region: 'boots', offset: 0.09, smooth: 20, sole: true, high: 1.3 },
      { name: 'jacket', region: 'torso', offset: 0.13, sleeves: 'long', bottom: 1.2, openFront: 0.8, openFrom: 'hip', smooth: 8 },
    ],
    accessories: [],
  },
};

// Animation clips taken from the CC0 Mesh2Motion human library. Each clip may be a composite:
// `lower` supplies the pelvis + legs, `upper` supplies spine, arms and head.
// `effector` marks the striking limb so the builder can find the moment of full extension.
export const CLIPS = [
  { id: 'idle', src: 'fighting-idle', loop: true },
  { id: 'walkF', lower: 'walk-cautious', upper: 'fighting-idle', loop: true },
  { id: 'walkB', lower: 'walk-backwards', upper: 'fighting-idle', loop: true },
  { id: 'crouch', lower: 'crouch-idle', upper: 'fighting-idle', loop: true },
  { id: 'block', src: 'defend', hold: true },
  { id: 'crouchBlock', lower: 'crouch-idle', upper: 'defend', hold: true, drive: 'upper' },
  { id: 'jumpStart', src: 'jump-start' },
  { id: 'jumpAir', src: 'jump-air', loop: true },
  { id: 'land', src: 'jump-land' },
  { id: 'dashF', src: 'roll', range: [0.1, 0.6] },
  { id: 'dashB', src: 'dodge-back' },
  { id: 'jab', src: 'punch-jab', effector: 'hand_l' },
  { id: 'cross', src: 'punch-cross', effector: 'hand_r' },
  // the hook and the grab keep most of the fighting stance under them: the sources lunge so far forward they read as a fall
  { id: 'hook', src: 'melee-hook', lowerBlend: { src: 'fighting-idle', amount: 0.6 }, effector: 'hand_r' },
  { id: 'kickFront', src: 'kick-front', effector: 'ball_r' },
  { id: 'kickSide', src: 'kick-side', effector: 'ball_r' },
  { id: 'kickRound', src: 'kick-roundhouse', effector: 'ball_r' },
  { id: 'kickSpin', src: 'kick-spin', effector: 'ball_r' },
  { id: 'crJab', lower: 'crouch-idle', upper: 'punch-jab', effector: 'hand_l' },
  { id: 'crHook', lower: 'crouch-idle', upper: 'punch-cross', effector: 'hand_r' },
  // low kicks: stay in the crouch (hips square to the opponent) and only the front (left) leg kicks;
  // the Mesh2Motion front kick is a left-leg kick that peaks near 0.44 s
  { id: 'crKick', lower: 'crouch-idle', upper: 'fighting-idle', overlay: { src: 'kick-front', bones: ['thigh_l', 'calf_l', 'foot_l', 'ball_l'], scale: 0.7, peak: 0.44 }, effector: 'ball_l' },
  { id: 'crSweep', lower: 'crouch-idle', upper: 'fighting-idle', overlay: { src: 'kick-front', bones: ['thigh_l', 'calf_l', 'foot_l', 'ball_l'], scale: 1, peak: 0.44 }, effector: 'ball_l' },
  // knee strike: the front kick's hip lift with the shin kept folded under it
  { id: 'knee', lower: 'fighting-idle', upper: 'fighting-idle', overlay: { src: 'kick-front', bones: ['thigh_l'], scale: 1.1, peak: 0.44 }, effector: 'calf_l' },
  // elbows: the hook's shoulder turn with the forearm kept folded, standing and from the crouch
  { id: 'elbow', src: 'melee-hook', lowerBlend: { src: 'fighting-idle', amount: 0.6 }, blend: [{ src: 'fighting-idle', bones: ['lowerarm_r', 'hand_r'], amount: 0.85 }], effector: 'lowerarm_r' },
  { id: 'crElbow', lower: 'crouch-idle', upper: 'melee-hook', drive: 'upper', blend: [{ src: 'fighting-idle', bones: ['lowerarm_r', 'hand_r'], amount: 0.85 }], effector: 'lowerarm_r' },
  { id: 'airPunch', lower: 'jump-air', upper: 'punch-cross', effector: 'hand_r' },
  { id: 'airKick', src: 'kick-front', effector: 'ball_r' },
  { id: 'overhead', src: 'jump-attack', effector: 'hand_r' },
  { id: 'blast', src: 'two-hand-blast', effector: 'hand_r' },
  { id: 'powerBurst', src: 'power-burst' },
  { id: 'powerUp', src: 'power-up' },
  { id: 'throw', src: 'push', lowerBlend: { src: 'fighting-idle', amount: 0.3 }, effector: 'hand_r' },
  { id: 'hitHigh', src: 'hit-head' },
  { id: 'hitMid', src: 'hit-chest' },
  { id: 'hitBack', src: 'hit-knockback' },
  { id: 'knockdown', src: 'death-b', hold: true },
  { id: 'wakeup', src: 'laytoidle' },
  { id: 'ko', src: 'death-a', hold: true },
  { id: 'dizzy', src: 'dizzy', loop: true },
  { id: 'victory', src: 'victory-fist-pump', hold: true },
  { id: 'victory2', src: 'victory', hold: true },
  { id: 'sing', src: 'singing', loop: true },
  { id: 'dance', src: 'dance-body-roll', loop: true },
  { id: 'intro', src: 'idle-foldarms', loop: true },
  // Final Note cinematics
  { id: 'greet', src: 'greeting', hold: true },
  { id: 'sitEnter', src: 'sitting-enter', hold: true },
  { id: 'sit', src: 'sitting-idle', loop: true },
];
