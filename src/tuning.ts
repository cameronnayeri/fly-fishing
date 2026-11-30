// Every number that changes how the game FEELS lives here, with a one-line note.
// Cameron: change a number, save, and the dev build reloads. Times are in seconds
// unless the name says otherwise. Screen positions are internal pixels (480x270).
// Tying sizes are in "hook units": the hook shank is 3.2 units long. How thick each
// material is, and how many turns of thread tie something on, live in src/tying/model.ts.

export const TUNING = {
  screen: {
    width: 480, // internal resolution, scaled up by whole numbers
    height: 270,
  },

  music: {
    bpm: 110, // tempo of the built-in drum loop
    lookahead: 0.2, // how far ahead drum hits are scheduled (does not change timing)
    volume: 0.5, // master volume of the drum loop
  },

  timing: {
    perfect: 0.04, // +- seconds around the beat that count as perfect
    good: 0.085, // +- seconds that count as good; outside this is a miss
    miss: 0.2, // a press this close but outside "good" counts as a miss; farther away is ignored
    gradeBonus: 0.3, // a 100-grade fly widens the fight and hookset windows by this fraction
    gradeBonusCap: 0.3, // the windows never widen more than this fraction
    calibrationTaps: 16, // taps collected on the calibration screen
    calibrationBpm: 90, // tempo of the calibration click
  },

  cast: {
    startLine: 50, // px of line out before any false casting
    gainPerfect: 56, // px of line added by a perfect stroke
    gainGood: 40, // px of line added by a good stroke
    haulPerfect: 26, // px of line added by a perfect haul (line hand, halfway between strokes)
    haulGood: 16, // px of line added by a good haul
    lossMiss: 30, // px of line lost on a mistimed or skipped stroke
    maxLine: 345, // px: the longest cast
    slack: 10, // px: the line may be this much short of the target and still get there
    missesToCollapse: 2, // this many bad strokes in a row and the cast falls in a heap
    scatterPerfect: 4, // px: how far from the target a perfect final stroke can land
    scatterGood: 12, // px: same for a good final stroke
    landSpookPerfect: 10, // px: a perfect landing only spooks a fish it lands right on top of
    landSpookGood: 24, // px: a good landing spooks fish this close
    collapseSpook: 80, // px: a collapsed cast spooks fish this close
    shootBeats: 0.5, // the fly lands this many beats after the final stroke (0.5 = on the "and", an eighth note later)
    loopTime: 0.86, // fraction of a beat the loop takes to unroll (under 1 = it snaps straight just before the beat)
  },

  swing: {
    stripDist: 13, // px the fly darts toward you per strip
    stripSpeed: 95, // px per second of that dart
    pickup: 46, // px: when the line is this short it is lifted for the next cast
    maxTime: 45, // seconds before an untouched fly is lifted automatically
  },

  fishAI: {
    vision: { small: 46, medium: 52, large: 58 }, // px: how close the fly must come to be noticed
    followFar: 24, // px a mildly curious fish trails behind the fly
    followNear: 6, // px a fish about to strike trails behind the fly
    followSpeed: 85, // px per second a following fish can swim
    leash: 150, // px from its spot before a fish loses interest and goes home
    gainPerfect: 0.42, // interest added by a perfect strip (1.0 = strike)
    gainGood: 0.3, // interest added by a good strip
    lossMiss: 0.35, // interest lost on an off-beat strip (below zero the fish bolts)
    decay: 0.05, // interest lost per second with no strips
    sizeGain: { small: 1.2, medium: 0.9, large: 0.7 }, // bigger fish need more convincing
    spookTime: 10, // seconds a spooked fish refuses everything
    missCooldown: 9, // seconds a fish sulks after a missed hookset
    respawn: 8, // seconds before an empty spot gets a new fish
    kick: 3, // px a holding fish surges forward on its beat
    kickDecay: 0.3, // how quickly that surge dies away, in beats
  },

  take: {
    beatsAfter: 2, // the strike lands this many beats after the strip that triggered it (whole numbers = on the beat)
    stripSets: false, // false: only the rod hand (click, Z, X) sets the hook. true: SPACE sets it too
  },

  water: {
    pulse: 0.8, // how strongly the current moves in spurts on the beat (0 = steady flow, 1 = all spurt)
    pulseDecay: 0.18, // how quickly each spurt dies away, as a fraction of a beat
    pulseFloor: 0.25, // how much the water still moves between spurts
  },

  fight: {
    approach: 0.85, // seconds a note is visible before its beat (the shrinking ring)
    hitRadius: 13, // px: how close the cursor must be to a note
    followRadius: 17, // px: how close the cursor must stay to the fish during a run
    noteRadius: 10, // px: drawn size of a note
    maxSpeed: 250, // px per second the generator assumes a player can move the mouse
    startDelayBeats: 2, // whole beats between setting the hook and the first note. 1 is almost instant, 4 is a full bar of breathing room
    releaseLate: 0.12, // seconds after the jump beat you may still be letting go
    waterMargin: 12, // px: notes stay this far inside the water edge
    anchorStart: 100, // px: how far the fish ranges at the start of the fight
    anchorEnd: 55, // px: how far it ranges near the net
    hold: {
      start: 100, // hook hold at the start of a fight (also the max)
      tapMiss: 16, // lost on a missed note
      tickMiss: 5, // lost per half beat you are not following a run
      jumpMiss: 20, // lost if you are holding or pressing when the fish jumps
      perfect: 3, // regained on a perfect hit
      good: 1.5, // regained on a good hit
      tick: 0.5, // regained per half beat you follow a run
    },
  },

  tying: {
    ringMin: 0.5, // closer to the hook than this and the thread is slack (loose wraps)
    ringMax: 0.9, // outer edge of the good tension band
    ringSnap: 1.35, // pull thread this far and it snaps
    reach: 1.25, // how far a material can be pulled out from the hook while winding
    grab: 15, // px: how close a click must be to a loose end to pick it up
    dropNear: 18, // px: how close to the hook a material must be let go to stay there
    hang: 0.7, // how far below the hook the bobbin hangs (inside the good tension band)
    swing: 40, // how hard a let-go bobbin is pulled to its hanging spot (higher = snappier)
    damp: 8, // how quickly it stops swinging
    wheelTurn: 0.0026, // vise rotation per unit of mouse wheel
    keyTurn: 2.4, // vise rotation per second with Q / E
    follow: 0.35, // how quickly the wrapping ring settles on where you are circling (0..1 per mouse sample)
  },
} as const;

export type Judgement = 'perfect' | 'good' | 'miss';
