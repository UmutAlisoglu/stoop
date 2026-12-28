// The eight dive runs: where each one starts, the rings to fly through and what earns a medal. Plain data, checked by tools/runtest.mjs.
//   from   place, direction and speed at the start         rings   x, y, z and, if it is not 7, the radius
//   medals bronze, silver, gold in points
export const LINES = [
  { id: 'drop', name: 'First Drop', about: 'Straight down the avenue, into the sun.', from: [[2, 292, -262], [0, -.12, -1], 22],
    rings: [[1, 268, -330, 9], [0, 205, -388, 8], [0, 128, -440, 8], [0, 58, -500, 8], [0, 20, -572, 8], [0, 13, -680, 8], [0, 15, -800, 9]], medals: [3300, 4300, 4900] },
  { id: 'slot', name: 'The Slot', about: 'Two glass towers, eight metres apart. Go between them.', from: [[-2, 470, 88], [0, -.25, -1], 24],
    rings: [[-2, 448, 44, 8], [-1, 372, 2, 7], [0, 288, -40, 4.2], [-0.1, 206, -76, 3.6], [0, 118, -112, 4.4], [0, 48, -160, 7], [0, 14, -226, 7], [0, 10, -330, 7]], medals: [4100, 5400, 6200] },
  { id: 'spire', name: 'Round the Spire', about: 'One full turn round the steel needle, losing height all the way.', from: [[208, 330, -330], [0, -.05, -1], 24],
    rings: [[208, 314, -420, 9], [213, 288, -590, 9], [262, 262, -604, 9], [313, 232, -560, 9], [310, 200, -486, 9], [262, 170, -474, 9], [209, 136, -512, 8], [207, 92, -590, 8], [208, 44, -668, 7], [208, 16, -760, 7]], medals: [3300, 4250, 4700] },
  { id: 'alley', name: 'Side Street', about: 'Eighteen metres from wall to wall, then a hard left.', from: [[-104, 252, -20], [0, -.2, -1], 22],
    rings: [[-104, 226, -84, 8], [-104, 158, -138, 7], [-104, 84, -192, 6.5], [-104, 28, -256, 6], [-103, 11, -340, 6], [-103, 12, -436, 6], [-142, 14, -481, 9], [-240, 12, -480, 7], [-380, 14, -480, 8]], medals: [3700, 4900, 5700] },
  { id: 'mast', name: 'The Mast', about: 'The tallest tower in the city, straight down its face.', from: [[-208, 640, -700], [-.05, -.1, -1], 24],
    rings: [[-210, 616, -770, 9], [-210, 540, -828, 9], [-209, 430, -858, 8], [-208, 310, -882, 7], [-208, 190, -908, 7], [-208, 88, -950, 7], [-208, 26, -1026, 7], [-208, 13, -1140, 7]], medals: [3700, 4950, 5700] },
  { id: 'roofs', name: 'Rooftops', about: 'Over tanks and chimneys, one drop into the street, and out again.', from: [[-60, 122, -985], [0, -.15, -1], 22],
    rings: [[-60, 100, -1070, 9], [-60, 64, -1180, 7], [-58, 60, -1290, 7], [-50, 74, -1385, 7], [-12, 56, -1441, 8], [0, 22, -1522, 7], [0, 12, -1620, 7], [1, 18, -1700, 7], [16, 50, -1790, 8], [56, 66, -1880, 8], [60, 62, -1980, 8]], medals: [3100, 3950, 4300] },
  { id: 'cross', name: 'Crosstown', about: 'Four corners at full speed. Brake late, turn hard.', from: [[208, 210, -930], [0, -.2, -1], 24],
    rings: [[208, 176, -990, 8], [208, 84, -1080, 7], [208, 20, -1190, 7], [208, 14, -1284, 6], [160, 14, -1321, 9], [50, 14, -1320, 8], [2, 14, -1362, 9], [0, 13, -1450, 8], [0, 14, -1522, 9], [50, 14, -1560, 8], [160, 14, -1560, 8], [208, 14, -1602, 6], [208, 16, -1700, 7]], medals: [4300, 5700, 6600] },
  { id: 'light', name: 'Last Light', about: 'From the clouds to the road markings in one breath.', from: [[0, 668, -180], [0, -.15, -1], 26],
    rings: [[0, 640, -240, 10], [0, 540, -322, 9], [0, 420, -386, 8], [0, 300, -450, 8], [0, 180, -515, 8], [0, 78, -580, 8], [0, 20, -668, 7], [0, 8, -790, 6], [0, 7, -940, 6], [0, 8, -1100, 6], [0, 9, -1250, 7]], medals: [4500, 5800, 6600] },
];
