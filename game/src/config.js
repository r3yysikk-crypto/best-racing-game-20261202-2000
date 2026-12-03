// Ember Circuit GP — every tuning number lives here, so balancing is one edit.
// The whole circuit fits one screen: the renderer scales the logical world to
// the window, so every screenshot shows the full track, the cars, and the HUD.
export const CONFIG = {
  worldWidth: 1600,
  worldHeight: 1000,

  // The circuit: control points for the centreline, clockwise. Long main straight
  // along the bottom, a hairpin at the right, esses through the middle, and a
  // fast sweeper across the top. Start/finish sits on the main straight.
  trackPoints: [
    [300, 880],
    [700, 880],
    [1150, 880],
    [1400, 830],
    [1470, 650],
    [1380, 480],
    [1150, 420],
    [950, 500],
    [800, 380],
    [600, 300],
    [380, 320],
    [220, 480],
    [180, 680],
    [220, 850],
  ],
  trackHalfWidth: 48,
  trackSamples: 720,

  race: {
    laps: 3,
    aiCount: 3,
    countdownMs: 3000,
    // km/h shown at this many px/s of car speed.
    kmhPerPx: 0.9,
    maxSpeedKmh: 248,
  },

  car: {
    length: 30,
    width: 16,
    // Engine force along the nose, px/s^2.
    accel: 620,
    brake: 900,
    reverseAccel: 320,
    maxForward: 275,
    maxReverse: 90,
    // How fast the nose turns, rad/s at full lock, scaled by speed.
    steerRate: 2.6,
    // Grip: how much of the velocity is kept along the nose each second.
    grip: 6.0,
    offTrackGrip: 2.2,
    drag: 0.35,
    offTrackDrag: 1.6,
    // Off-track top speed factor.
    offTrackSpeedCap: 0.45,
  },

  ai: {
    lookahead: 130,
    // Per-car pace spread (fraction of player top speed).
    paceMin: 0.86,
    paceMax: 0.97,
    // How much an AI car is allowed to catch up when behind (rubber band).
    catchup: 0.06,
    lateral: 26,
  },

  // Points for the podium screen, shown in the results.
  colors: {
    player: '#ffb020',
    rivals: ['#e5484d', '#3e9bff', '#8b5cf6'],
  },
};
