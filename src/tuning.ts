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
    fadeBars: 2, // how many bars one area's music takes to fade into the next (island)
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
    rollPerBeat: 3, // drumrolls: hits a beat for a perfect (half that is good)
    spinPerBeat: 0.5, // whirlpools: turns of the mouse round the fish a beat for a perfect (half that is good)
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

  // ---------------------------------------------------------------- Pond Monsters
  // One world unit is about one screen pixel in the bird's eye fight view.

  juice: {
    amount: 2, // how exaggerated everything is: splashes, shake, lurches, leaps. 1 is the first build, 2 is twice that
  },

  boat: {
    accel: 170, // units per second per second at full throttle
    reverse: 80, // same, backing up
    maxSpeed: 130, // top speed
    drag: 1.1, // how quickly it coasts to a stop (higher = stops sooner)
    turn: 1.7, // radians per second it can turn at speed
    turnAtRest: 0.8, // radians per second it can pivot when barely moving
    radius: 16, // how big it is for bumping into things
    castSpeed: 26, // it must be slower than this to cast
    castDrag: 3.5, // extra drag while you are casting or fishing, so it settles
    surge: 0.45, // how much the throttle pulses with the beat (0 = steady)
    bob: 1.6, // units the boat dips on each beat
    boostMode: 'triple' as 'triple' | 'sling', // which boost you start with (B switches in the game). See src/lake/boost.ts
    boostLevels: 4, // (older gear model, kept for its tests)
    boostSpeed: 470, // the fastest any boost can make the boat go
    boostAccel: 3, // (older gear model)
    boostKick: 85, // (older gear model)
    tripleHop: [45, 75], // TRIPLE: speed added by the first and second taps
    tripleBoost: 210, // TRIPLE: speed added by the third tap, the boost
    tripleGrow: 0.15, // TRIPLE: each triple in a row is this much bigger than the first (0.15 = 15% per step)
    tripleCap: 4, // TRIPLE: the streak stops growing here. Four triples is once round the music's four chords
    tripleCoast: 0.6, // TRIPLE: how quickly the speed fades between boosts (per second)
    slingMax: 4, // SLING: the most beats you can wind up
    slingBase: 60, // SLING: speed of the weakest launch, on top of
    slingPer: 80, // SLING: this much per beat wound up
    slingCoast: 0.75, // SLING: how quickly a launch fades (per second)
    coast: 2.5, // how quickly any speed above cruising fades with no boost at all
    hop: 150, // how hard the boat jumps on a nitro or a big launch
  },

  camera: {
    back: 150, // behind the angler while driving
    up: 112, // above the water while driving
    ahead: 150, // how far ahead of the boat it looks while driving
    fov: 50, // degrees, driving
    boostFov: 16, // degrees the view widens in the top gear of boost
    kick: 9, // units the overhead camera is shoved by each tug in a fight (times juice)
    castBack: 70, // how much farther back the camera sits while you cast, so the back cast is in view
    castUp: 34, // and how much higher
    fightAhead: 80, // how far ahead of the boat the overhead camera looks, which puts the boat at the bottom of the screen
    castLean: 0.12, // how far the casting stroke leans out to the side, so the loop can be seen from behind (radians)
    fightHeight: 392, // above the boat in a fight (392 shows about 480 units across)
    fightBack: 60, // how far off straight down it sits (0 = true bird's eye)
    fightFov: 38, // degrees, fight
    swoopBeats: 1.25, // how long the move from behind to overhead takes
    follow: 9, // how tightly the fight camera follows the boat (lower = the boat lurches more on screen)
    pump: 0.045, // how much the picture punches in on each beat of a fight
    pumpDecay: 0.22, // how quickly each punch relaxes, in beats
  },

  tow: {
    tug: 230, // boat speed added on every note of a fight, in the direction the fish goes next
    run: 70, // the same, for each half beat of a hold, along the track
    jump: 380, // on the note where it jumps
    miss: 110, // extra, toward the fish, when you miss
    damp: 3.6, // how quickly the boat stops between tugs (higher = each tug is its own lurch)
    turn: 5, // how quickly the bow swings round to the fish
    bounce: 0.5, // how much speed it keeps bouncing off a rock or the shore
  },

  pond: {
    vision: { small: 62, medium: 72, large: 84 }, // units: how close the fly must land to be noticed
    cruise: 8, // units per second a fish idles along between beats
    cruiseKick: 62, // extra speed right on its beat
    respawn: 10, // seconds before an empty spot gets a new fish
    shadowScale: 1.6, // how much bigger than life the shadows are drawn, so they read from the boat
    showScale: { common: 3, rare: 2.3, monster: 2.8 }, // how much bigger than life a hooked creature is drawn
    minLine: 55, // the shortest cast
    maxLine: 165, // the longest first cast (about half the first build)
    recastExtra: 110, // casting again with the line already on the water reaches this much farther than the line that is out
    maxLineFar: 340, // and this is as far as recasts can take it
    swingSpeed: 430, // px per second the fight assumes you can move the mouse (higher = bigger swings between notes)
    swingMin: 95, // px: a swing crosses to the other side of the boat by at least this much
    noteScale: 1.6, // how much bigger than the river's the fight notes are, to suit the big swings
  },

  jump: {
    minSpeed: 90, // a ramp only launches the boat at this speed or more
    perBeat: 100, // every this much speed above that is another beat in the air
    maxBeats: 4, // the most beats a jump can last
    fill: 0.8, // a jump lasts at least this fraction of its beats, then lands on the next beat
    gravity: 500, // how high it goes for its airtime (higher = a flatter, faster arc)
    rampLen: 44, // how long a ramp is, along the way it points
    rampWidth: 36, // and how wide
    rampHeight: 11, // how high its far end is
    landKick: 45, // speed added per clean trick on landing
    chainBonus: 0.25, // each clean trick jump straight after another adds this much to the next landing kick
    chainBeats: 4, // beats you have to launch again for it to count as a chain
    wipeout: 0.3, // what is left of your speed after a sloppy landing
  },

  lure: {
    toughHook: 0.5, // FLY: misses cost this much of the usual HOOK
    bigCircles: 1.45, // POPPER: notes and hold rings this many times bigger
    tightSwings: 0.55, // SPINNER: notes this much of the usual distance apart
    slowmo: 0.75, // JIG: fights play at this fraction of the tempo (0.75 of 110 is about 82)
  },

  day: {
    bars: 112, // bars of music in a whole day and night (112 bars at 110 bpm is about four minutes)
    start: 0.3, // where in the day you start the first time (0 midnight, 0.25 dawn, 0.5 noon, 0.75 dusk)
    nightFrom: 0.8, // night falls here (dusk is just before it)
    nightTo: 0.2, // and lifts here (dawn is just after it)
    fade: 0.05, // how long dusk and dawn take, as a part of the day
    lampRadius: 130, // how far the boat's lantern lights the water at night
  },

  quick: {
    miniBeats: 8, // how long an ordinary fish's little fight is (a big one gets a bar more, with a jump)
    miniSpeed: 300, // how far apart its notes may be (px per second). Gentler than the big fights
    startBeats: 3, // beats between setting the hook and the first note of a small fish's little fight
    bigAt: 0.7, // a fish in the top part of its size range fights a bar longer, with a jump
    toast: 2.6, // seconds the little catch banner stays up
  },

  island: {
    square: 50, // game units per square of the island map (the boat is about 40 long)
    heightStep: 40, // game units per height step (the summit, 120 steps, is 4800 up)
    climb: 1500, // how fast the boat rides up a waterfall while you drive into it (units per second)
    gravity: 900, // how fast it drops off a ledge or comes down from a jump
    rampMin: 60, // the slowest you can hit a ramp and still take off
    fogNear: 5000, // fog starts this far away in bright areas (each area has its own; see island-world.ts)
    fogFar: 34000, // and hides everything past here
    camBack: 175, // camera distance behind the boat
    camUp: 58, // and above it (low, so the boat and the scenery ahead are both in the picture)
    camBoatFrame: 0.4, // the boat always stays in the picture: at most this far from the middle to the bottom edge (0 middle, 1 bottom)
    camAhead: 260, // how far ahead of the boat it looks
    camLift: 75, // how far above the water it looks (higher tips the view up toward the cliffs and peak)
    camTilt: 0.45, // radians: the most the camera tips up to show something tall ahead
    areaBpm: [100, 100, 112, 106, 94, 118, 126, 120, 60], // each area's tempo (sea, cove, canyon, gorge, swamp, town, falls, mountain, sky): faster further in
    mountainTopBpm: 144, // the mountain's tempo climbs with height up to this...
    summitBpm: 72, // ...then drops right down at the summit, slow and hard in its own way
    summitHeight: 104,
    omarTempo: 1.75, // Omar mode: every area's tempo times this...
    omarMin: 160, // ...but never slower than this, or faster than omarMax
    omarMax: 230,
    // Omar boss rush: the hardest fish of each zone in turn, each at its zone's Omar tempo.
    rush: [
      ['glassray', 1], ['emberfin', 2], ['lumenmoth', 3], ['bogwump', 4], ['bellringer', 5],
      ['spraywing', 6], ['bluefin', 0], ['halcyon', 8], ['frostjaw', 9], // 9: the mountain top, fastest of all
    ] as [string, number][],
    rushCard: 5, // seconds the catch card stays up in a boss rush before the next boss // height steps from which the summit's slow music plays
    fishSpeed: 120, // with the fishing on: below this speed the camera eases down to look at the water, so you can aim
    trees: 2, // one tree for every this many forest squares (fewer = quicker to draw)
    mapSize: 96, // px: the little map in the corner
    worldScale: 2, // how big the world is next to the boat (0.5 = half size: everything twice as close)
    worldScales: [0.25, 0.35, 0.5, 0.7, 1, 1.4, 2, 3], // the steps - and = go through in the game
    boatSpeed: 1.5, // how many times its normal distance the boat covers (the boost and its feel stay the same)
    boostPace: 2.5 / 1.5, // the boat speed above climbs to this many times itself as the boost reaches its top (x1.5 becomes x2.5)
    boatSpeeds: [0.5, 0.75, 1, 1.5, 2, 2.5, 3, 4, 6, 8, 12, 16], // the steps , and . go through in the game
  },

  islandFx: {
    sunIntensity: 1.25, // the sun, with effects on (times the area's light)
    skyLight: 1.0, // the soft light from the sky above (times the area's light)
    ambient: 0.25, // light that reaches everywhere, even in shadow
    shadowSize: 2600, // units: how far round the boat shadows reach
    waterGlow: 0.15, // how much the water glows by itself (so it stays bright in shadow and in the dark areas)
    bloom: 0.35, // how strong the glow round bright things is
    bloomRadius: 0.45, // how far that glow spreads
    bloomThreshold: 0.9, // how bright something must be to glow (0-1)
    saturation: 1.15, // colour boost (1 = none)
    contrast: 1.06, // (1 = none)
    pixelSize: 3, // how many screen pixels make one world pixel with effects on (P cycles pixelSizes)
    pixelSizes: [1, 2, 3, 4],
    colourSteps: 12, // brightness snaps to this many flat steps (fewer = bolder bands; no dithering)
    outline: 0.55, // how dark the outlines are (0 = none, 1 = black)
    outlineEdge: 0.15, // how sharp an edge must be to get an outline (lower = more outlines)
    outlineFar: 9000, // units: outlines fade out by this distance
    rim: 0.6, // how bright the light rim on the top edge of a shape against the sky (0 = a dark outline there too)
    coolShadows: 0.7, // how much the dark parts lean blue (0 = not at all)
  },

  islandCam: {
    swingSpeed: 2.2, // radians a second that Q and E swing the camera round the boat
    dragSwing: 0.012, // radians per screen pixel of mouse drag, sideways
    dragTilt: 0.008, // radians per screen pixel of mouse drag, up and down
    tiltMin: -0.45, // radians: lowest the camera goes (below the usual height, looking along the water)
    tiltMax: 1.0, // radians: highest it goes (nearly overhead)
    zoomMin: 0.4, // closest, times the usual distance
    zoomMax: 5, // furthest
    zoomStep: 1.15, // each wheel notch or [ ] press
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
