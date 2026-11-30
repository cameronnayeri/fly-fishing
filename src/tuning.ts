// Every number that changes how the game FEELS lives here, with a one-line note.
// Cameron: change a number, save, and the dev build reloads. Times are in seconds
// unless the name says otherwise. Screen positions are internal pixels (480x270).

export const TUNING = {
  screen: {
    width: 480, // internal resolution, scaled up by whole numbers
    height: 270,
  },

  music: {
    bpm: 100, // tempo of the built-in drum loop
    lookahead: 0.2, // how far ahead drum hits are scheduled (does not change timing)
    volume: 0.5, // master volume of the drum loop
  },

  timing: {
    perfect: 0.045, // +- seconds around the beat that count as perfect
    good: 0.1, // +- seconds that count as good; outside this is a miss
    miss: 0.22, // a press this close to a note but outside "good" counts as a miss; farther is ignored
    gradeBonus: 0.35, // a 100-grade fly widens the windows by this fraction (a 0-grade fly adds nothing)
    gradeBonusCap: 0.35, // the windows never widen more than this fraction
    calibrationTaps: 16, // taps collected on the calibration screen
    calibrationBpm: 90, // tempo of the calibration click
  },

  fight: {
    approach: 1.0, // seconds a note is visible before its beat (the shrinking ring)
    hitRadius: 14, // px: how close the cursor must be to a tap note
    followRadius: 20, // px: how close the cursor must stay to the fish during a run
    noteRadius: 9, // px: drawn size of a note
    maxSpeed: 260, // px per second the generator assumes a player can move the mouse
    startDelayBeats: 4, // beats of count-in before the first note
    hold: {
      start: 100, // hook hold at the start of a fight (it is also the max)
      tapMiss: 20, // lost on a missed tap
      tickMiss: 8, // lost per beat you are not following a run
      jumpMiss: 18, // lost if you are holding or pressing when the fish jumps
      perfect: 4, // regained on a perfect hit
      good: 2, // regained on a good hit
      tick: 1, // regained per beat you follow a run
    },
    waterMargin: 14, // px: notes stay this far inside the water edge
  },

  cast: {
    strokeKey: 'Space', // press on each beat: back, forward, back, forward
    deliverKey: 'KeyF', // press on a forward beat (or left click) to drop the fly
    startLine: 40, // px of reach before any false casting
    gainPerfect: 34, // px of reach added by a perfect back+forward pair
    gainGood: 20, // px of reach added by a good pair
    lossMiss: 24, // px of reach lost on a mistimed stroke or a skipped beat
    maxLine: 320, // px: longest reach
    minDeliver: 50, // px: shortest line you can deliver
    scatterPerfect: 5, // px: how far from the cursor a perfect delivery can land
    scatterGood: 14, // px: same, for a good delivery
    scatterMiss: 42, // px: same, for a mistimed delivery (and it slaps the water)
    shortSlack: 18, // px: reach may be this much short of the target and still get there
    spookRadius: 70, // px: a slapped delivery spooks fish this close
    spookTime: 9, // seconds a spooked fish refuses everything
  },

  drift: {
    maxTime: 9, // seconds a drift lasts before the line swings out of the current
    speedScale: 1.0, // multiplies every flow path's speed
  },

  take: {
    radius: 18, // px: a fish takes a fly that drifts this close
    rushTime: 0.35, // seconds from the fish noticing to the take
    reaction: 0.28, // seconds: the hookset beat is the first beat at least this long after the take
    missCooldown: 8, // seconds a fish ignores flies after you miss the hookset
    respawn: 6, // seconds before an empty spot gets a new fish
  },

  tying: {
    minRadius: 10, // px: circles smaller than this around the hook do not count as wraps
    reach: 90, // px: the mouse must stay this close above/below the hook for wraps to count
    centerFollow: 0.25, // seconds: how quickly the wrap point follows the mouse sideways
    threadWidth: 0.035, // shank fraction one turn of thread covers
    chenilleWidth: 0.07, // shank fraction one turn of chenille covers (touching turns)
    hackleSpacing: 0.15, // shank fraction between ideal hackle turns
    hackleTurns: [4, 7], // acceptable number of hackle turns
    tailTurns: 3, // turns needed to tie in the tail
    finishTurns: 3, // turns needed for the whip finish
    bodyEnd: 0.85, // shank fraction where the body should stop (room for the head)
    eyeCrowd: 0.95, // wraps past this shank fraction crowd the eye
    tailRatio: 1.0, // ideal tail length as a fraction of shank length
    ropeLinks: 14, // links in the thread rope
  },
} as const;

export type Judgement = 'perfect' | 'good' | 'miss';
