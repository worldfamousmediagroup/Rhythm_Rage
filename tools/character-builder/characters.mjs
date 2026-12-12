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
  { id: 'hook', src: 'melee-hook', effector: 'hand_r' },
  { id: 'kickFront', src: 'kick-front', effector: 'ball_r' },
  { id: 'kickSide', src: 'kick-side', effector: 'ball_r' },
  { id: 'kickRound', src: 'kick-roundhouse', effector: 'ball_r' },
  { id: 'kickSpin', src: 'kick-spin', effector: 'ball_r' },
  { id: 'crJab', lower: 'crouch-idle', upper: 'punch-jab', effector: 'hand_l' },
  { id: 'crHook', lower: 'crouch-idle', upper: 'melee-hook', effector: 'hand_r' },
  { id: 'crKick', lower: 'kick-side', upper: 'crouch-idle', effector: 'ball_r', lowerScale: 0.55 },
  { id: 'airPunch', lower: 'jump-air', upper: 'punch-cross', effector: 'hand_r' },
  { id: 'airKick', src: 'kick-front', effector: 'ball_r' },
  { id: 'overhead', src: 'jump-attack', effector: 'hand_r' },
  { id: 'blast', src: 'two-hand-blast', effector: 'hand_r' },
  { id: 'powerBurst', src: 'power-burst' },
  { id: 'powerUp', src: 'power-up' },
  { id: 'throw', src: 'push', effector: 'hand_r' },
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
