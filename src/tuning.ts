// Every number that changes how the game FEELS lives here, with a one-line note.
// Cameron: change a number, save, and the dev build reloads. Times are in seconds
// unless the name says otherwise. Screen positions are internal pixels (480x270).
// Tying sizes are in "hook units": the hook shank is 3.2 units long.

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
    gainPerfect: 40, // px of line added by a perfect stroke
    gainGood: 28, // px of line added by a good stroke
    lossMiss: 30, // px of line lost on a mistimed or skipped stroke
    maxLine: 345, // px: the longest cast
    slack: 10, // px: the line may be this much short of the target and still get there
    missesToCollapse: 2, // this many bad strokes in a row and the cast falls in a heap
    scatterPerfect: 4, // px: how far from the target a perfect final stroke can land
    scatterGood: 12, // px: same for a good final stroke
    landSpookPerfect: 10, // px: a perfect landing only spooks a fish it lands right on top of
    landSpookGood: 24, // px: a good landing spooks fish this close
    collapseSpook: 80, // px: a collapsed cast spooks fish this close
    shootTime: 0.24, // seconds the line takes to shoot out and land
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
  },

  take: {
    beatsAfter: 1.5, // the strike lands this many beats after the strip that triggered it (x.5 = off the beat)
  },

  fight: {
    approach: 0.85, // seconds a note is visible before its beat (the shrinking ring)
    hitRadius: 13, // px: how close the cursor must be to a note
    followRadius: 17, // px: how close the cursor must stay to the fish during a run
    noteRadius: 10, // px: drawn size of a note
    maxSpeed: 250, // px per second the generator assumes a player can move the mouse
    startDelayBeats: 4, // beats of count-in before the first note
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
    ringMin: 0.5, // inside this distance from the hook the thread is slack (loose wraps)
    ringMax: 0.9, // outer edge of the good tension band
    ringSnap: 1.35, // pull this far and the thread snaps
    ringDead: 0.16, // closer than this to the hook, movement is ignored
    turns: { thread: 3, tailLock: 2, body: 4, hackle: 4, whip: 3 }, // circles per step
    hackleShrink: 0.6, // the hackle ring shrinks to this fraction as the feather runs out
    whipTime: 2.6, // seconds allowed for the whip finish
    plumeLen: 1.25, // marabou plume length, as a fraction of the shank
    tailSpot: 0.08, // tail length error (fraction of shank) that still counts as spot on
    tailZero: 0.5, // tail length error that scores zero
    snapPenalty: 6, // grade points lost per snapped thread
    trimClose: 0.15, // snip within this of the head for full marks
    trimFar: 0.9, // snip this far out for zero
  },
} as const;

export type Judgement = 'perfect' | 'good' | 'miss';
