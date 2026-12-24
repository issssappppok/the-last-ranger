/** The authored valley. Everything here is hand-placed; the seed only roughens, plants and populates it. */
export const HALF = 1024;
export const LIMIT = 992;

/** River Senn, north to south: x, z, bed elevation, half width, bank steepness (m rise per m), extra wall height. */
export const RIVER: number[][] = [
  [238, -1040, 101, 4.5, 0.9, 6], [226, -960, 97, 4.5, 1.2, 8], [222, -925, 90, 6, 1.4, 9], [234, -850, 77, 6, 0.6, 3], [244, -760, 71, 8, 0.35, 0],
  [240, -700, 68.6, 13, 0.35, 0], [235, -648, 67.6, 13, 0.6, 3], [232, -628, 62.5, 6.5, 1.1, 8], [215, -560, 55, 5, 1.6, 12], [182, -470, 45, 5, 1.7, 13],
  [154, -372, 35, 5.5, 1.1, 8], [132, -270, 26, 7.5, 0.5, 2], [112, -182, 20.2, 12, 0.22, 0], [78, -92, 14.4, 8, 0.35, 0], [57, -5, 10.4, 7.5, 0.45, 0],
  [78, 104, 6.6, 8, 0.3, 0], [122, 208, 3.0, 9, 0.22, 0], [170, 298, 0.2, 11, 0.16, 0], [226, 380, -2.4, 15, 0.12, 0], [275, 440, -5, 18, 0.12, 0],
];
/** Outflow: a gorge nobody walks out of. */
export const OUTLET: number[][] = [
  [520, 690, -4.5, 15, 0.12, 0], [566, 742, -1.9, 11, 0.3, 2], [612, 812, -2.6, 7, 0.9, 8], [655, 890, -7, 6, 1.6, 14], [700, 970, -14, 6, 1.9, 16], [730, 1040, -22, 6, 1.9, 16],
];
export const LAKE = { x: 330, z: 560, depth: 15 };
/** The Mere is several drowned hollows: x, z, rx, rz, rotation. */
export const LAKE_LOBES: number[][] = [[372, 556, 236, 172, -0.2], [168, 562, 122, 112, 0.35], [470, 672, 110, 88, 0.5], [496, 432, 86, 62, -0.5], [228, 420, 70, 74, 0.3]];
/** Small streams: same columns as the river. They dry up in a drought. */
export const STREAMS: { id: string; name: string; pts: number[][] }[] = [
  { id: 'nave', name: 'Nave Beck', pts: [[-152, -572, 104, 0.9, 0.5, 0], [-128, -470, 76, 0.9, 0.5, 0], [-150, -372, 57, 1.0, 0.5, 0], [-96, -286, 41, 1.0, 0.45, 0], [-30, -206, 28, 1.1, 0.45, 0], [22, -132, 19, 1.2, 0.4, 0], [74, -96, 14.9, 1.4, 0.4, 0]] },
  { id: 'soak', name: 'Soak Brook', pts: [[-352, 446, 5.3, 1.3, 0.3, 0], [-268, 470, 4.6, 1.3, 0.3, 0], [-180, 452, 3.7, 1.4, 0.3, 0], [-92, 486, 2.4, 1.4, 0.35, 0], [-10, 520, 1.2, 1.5, 0.35, 0], [70, 536, -0.4, 1.7, 0.3, 0]] },
  { id: 'ash', name: 'Ash Gill', pts: [[928, 150, 98, 0.9, 0.5, 0], [838, 186, 66, 1.0, 0.5, 0], [742, 236, 40, 1.0, 0.45, 0], [650, 320, 19, 1.2, 0.4, 0], [566, 392, 3, 1.4, 0.35, 0], [530, 420, -0.6, 1.5, 0.3, 0]] },
];
export const ISLAND = { x: 398, z: 590, r: 30, h: 5.2 };
export const BOG = { x: -560, z: 420, rx: 230, rz: 170, y: 6.2 };
export const CHAR = { x: 690, z: 70, rx: 220, rz: 270 };

/** Ridge lines: x, z, crest elevation, inner width, cliffness. Listed so that the valley lies on the inner side. */
export const RIDGES: { name: string; pts: number[][] }[] = [
  { name: 'comb', pts: [[-1060, -560, 168, 330, 0.2], [-840, -660, 196, 340, 0.5], [-600, -700, 214, 330, 0.9], [-420, -752, 236, 350, 1], [-262, -742, 228, 340, 1], [-80, -800, 212, 330, 0.8], [80, -880, 186, 300, 0.5], [170, -960, 168, 220, 0.3]] },
  { name: 'northeast', pts: [[300, -960, 160, 200, 0.3], [430, -900, 172, 290, 0.5], [640, -800, 176, 330, 0.4], [860, -700, 182, 340, 0.3], [1060, -560, 178, 330, 0.3]] },
  { name: 'east', pts: [[1050, -600, 176, 300, 0.3], [1020, -380, 158, 300, 0.3], [1004, -180, 134, 250, 0.2], [1000, -62, 117, 200, 0], [1010, 60, 136, 280, 0.2], [1010, 300, 132, 320, 0.3], [990, 560, 118, 330, 0.4], [940, 780, 104, 300, 0.4], [860, 960, 96, 250, 0.4]] },
  { name: 'south', pts: [[800, 1010, 92, 190, 0.6], [640, 1000, 74, 150, 0.8], [480, 960, 78, 190, 0.4], [280, 965, 86, 220, 0.3], [60, 960, 84, 260, 0.2], [-150, 985, 74, 270, 0.1], [-350, 1006, 52, 230, 0], [-540, 985, 74, 240, 0.2], [-740, 930, 88, 260, 0.3]] },
  { name: 'west', pts: [[-740, 930, 88, 260, 0.3], [-930, 740, 100, 280, 0.3], [-1000, 480, 112, 300, 0.4], [-1010, 200, 126, 310, 0.5], [-1000, -60, 140, 300, 0.8], [-1010, -300, 152, 320, 0.5], [-1060, -560, 168, 330, 0.3]] },
];
/** Spurs that come down off the ridges and make side valleys. Same columns as RIDGES. */
export const SPURS: number[][][] = [
  [[-520, -700, 200, 90], [-486, -560, 140, 95], [-452, -430, 96, 85], [-440, -330, 78, 60]],
  [[-60, -790, 196, 95], [-44, -640, 128, 90], [-52, -500, 86, 80], [-30, -390, 58, 60]],
  [[650, -780, 172, 100], [700, -620, 118, 95], [716, -480, 86, 80], [690, -380, 66, 60]],
  [[400, -880, 160, 90], [410, -720, 104, 85], [380, -620, 84, 60]],
  [[-980, 520, 108, 100], [-840, 612, 58, 90], [-690, 676, 34, 80], [-590, 700, 22, 60]],
  [[1000, 260, 128, 90], [880, 290, 92, 90], [770, 330, 58, 80], [680, 380, 30, 60]],
  [[80, 960, 82, 90], [40, 870, 54, 80], [30, 790, 30, 70]],
  [[-560, 985, 74, 80], [-530, 880, 46, 66], [-500, 800, 32, 54]],
  [[-300, 1000, 58, 80], [-342, 890, 42, 60], [-352, 800, 31, 50]],
  [[-990, 60, 128, 90], [-880, 110, 84, 80], [-770, 130, 48, 70]],
];
/** Hand-set knolls, shelves and hollows: x, z, radius, height change. */
export const BUMPS: number[][] = [
  [-60, 126, 95, 7], [-330, -190, 150, 6], [-200, -60, 170, 5], [560, -430, 190, 4], [-430, 790, 110, 9], [-250, 330, 170, 6],
  [420, 160, 160, 6], [-650, -395, 150, -8], [-500, -300, 120, 10], [230, 160, 110, 4], [-780, 160, 160, 12], [560, 330, 160, 8], [-90, 760, 200, 8],
  [-888, -96, 24, 11], [-509, -308, 19, 7],
];

export interface Place { id: string; name: string; x: number; z: number; yaw: number; pad?: number; blend?: number; sink?: number; }
/** yaw: the way the front of the thing faces (0 = north). */
export const PLACES: Place[] = [
  { id: 'cabin', name: 'the Post', x: -44, z: 118, yaw: -1.9, pad: 11, blend: 12 },
  { id: 'landing', name: 'the Landing', x: 108, z: -16, yaw: 1.4, pad: 9, blend: 9 },
  { id: 'bridge', name: 'the footbridge', x: 57, z: -5, yaw: 0 },
  { id: 'fordshelter', name: 'the overhang', x: 74, z: -206, yaw: -1.35, pad: 4, blend: 5 },
  { id: 'ford', name: "Johan's Ford", x: 112, z: -182, yaw: 0 },
  { id: 'queen', name: 'the Old Queen', x: 158, z: -170, yaw: 1.2, pad: 3, blend: 7 },
  { id: 'chair', name: 'the chair', x: 160, z: -476, yaw: -1.57, pad: 4, blend: 5 },
  { id: 'chaireast', name: 'the chair, east side', x: 205, z: -462, yaw: 1.57, pad: 4, blend: 5 },
  { id: 'dam', name: 'the Splash', x: 235, z: -640, yaw: 0 },
  { id: 'nave', name: 'the Nave shelter', x: -330, z: -172, yaw: 2.6, pad: 6, blend: 8 },
  { id: 'kilns', name: 'the Kilns', x: -640, z: -430, yaw: -2.5, pad: 17, blend: 12, sink: 8 },
  { id: 'cellars', name: 'the Cellars', x: -872, z: -96, yaw: -1.57, pad: 5, blend: 6 },
  { id: 'den', name: 'the den rocks', x: -500, z: -300, yaw: -2.3, pad: 4, blend: 5 },
  { id: 'tower', name: 'Comb Lookout', x: -262, z: -736, yaw: 3.14, pad: 9, blend: 12 },
  { id: 'camp', name: 'Camp No. 4', x: 560, z: -430, yaw: 2.2, pad: 34, blend: 22, sink: 2 },
  { id: 'boathouse', name: 'the boathouse', x: 92, z: 469, yaw: -1.57, pad: 4, blend: 6, sink: 0.3 },
  { id: 'coat', name: 'the ribbon post', x: 57, z: 622, yaw: -1.4 },
  { id: 'island', name: 'the island', x: ISLAND.x, z: ISLAND.z, yaw: 0, pad: 8, blend: 6 },
  { id: 'gate', name: 'the Gate', x: 962, z: -62, yaw: 1.57, pad: 8, blend: 10 },
  { id: 'pellcamp', name: 'the ravine camp', x: -432, z: 806, yaw: 0.4, pad: 6, blend: 7 },
  { id: 'saddle', name: 'the south saddle', x: -350, z: 985, yaw: 3.14 },
  { id: 'cachepine', name: 'the split pine', x: -168, z: 22, yaw: 0 },
  { id: 'saltlog', name: 'the salt log', x: -296, z: -222, yaw: 0 },
  { id: 'burrow', name: 'the root plate', x: -74, z: -262, yaw: 0 },
  { id: 'plot', name: 'the plot by the bog', x: -742, z: 300, yaw: 0, pad: 6, blend: 8 },
  { id: 'burnorigin', name: 'the slash line', x: 792, z: -118, yaw: 0 },
  { id: 'meadow', name: 'the Long Meadow', x: -190, z: 560, yaw: 0 },
  { id: 'field', name: "Hedda's Field", x: 400, z: 248, yaw: 0 },
  { id: 'soak', name: 'the Soak', x: BOG.x, z: BOG.z, yaw: 0 },
  { id: 'mere', name: 'the Mere', x: LAKE.x, z: LAKE.z, yaw: 0 },
  { id: 'char', name: 'the Char', x: CHAR.x, z: CHAR.z, yaw: 0 },
  { id: 'falls', name: 'the Veil', x: 224, z: -938, yaw: 0 },
  { id: 'gauge', name: 'the gauge stone', x: 94.6, z: -184.5, yaw: -1.57 },
  { id: 'boat', name: 'the west shallows', x: 64.5, z: 598, yaw: 0.5 },
];
export const PLACE: Record<string, Place> = Object.fromEntries(PLACES.map((p) => [p.id, p]));

export interface Trail { id: string; w: number; wear: number; pts: number[][]; blaze?: boolean; }
export const TRAILS: Trail[] = [
  { id: 'yard', w: 1.3, wear: 0.9, pts: [[-36, 121], [-14, 96], [8, 50], [26, 14], [40, -3]] },
  { id: 'haul', w: 2.6, wear: 1, pts: [[74, -6], [108, -16], [180, -58], [292, -128], [420, -232], [520, -330], [600, -330], [724, -258], [850, -150], [930, -76], [975, -62]] },
  { id: 'camproad', w: 2.4, wear: 0.9, pts: [[540, -332], [556, -372], [560, -420]] },
  { id: 'lake', w: 1.0, wear: 0.7, blaze: true, pts: [[-36, 128], [-6, 190], [30, 280], [58, 370], [80, 456], [36, 530], [30, 580], [44, 624], [10, 690], [-80, 700]] },
  { id: 'nave', w: 1.0, wear: 0.75, blaze: true, pts: [[-52, 108], [-120, 60], [-200, -20], [-272, -110], [-322, -164]] },
  { id: 'kilns', w: 1.0, wear: 0.7, blaze: true, pts: [[-334, -178], [-420, -220], [-478, -340], [-560, -396], [-624, -416]] },
  { id: 'tower', w: 0.9, wear: 0.65, blaze: true, pts: [[-334, -186], [-372, -300], [-300, -420], [-352, -500], [-262, -556], [-346, -606], [-250, -642], [-320, -690], [-272, -716], [-264, -727]] },
  { id: 'bog', w: 0.9, wear: 0.6, blaze: true, pts: [[-54, 130], [-150, 190], [-290, 250], [-400, 262], [-560, 218], [-700, 170], [-790, 20], [-856, -88]] },
  { id: 'river', w: 0.9, wear: 0.6, blaze: true, pts: [[36, -8], [36, -80], [62, -150], [74, -196], [92, -262], [118, -350], [148, -440], [156, -470], [176, -540], [200, -612], [214, -642]] },
  { id: 'dameast', w: 1.2, wear: 0.55, pts: [[540, -440], [470, -500], [380, -560], [300, -610], [258, -642]] },
  { id: 'pell', w: 0.7, wear: 0.35, pts: [[-350, 985], [-400, 900], [-428, 812], [-420, 700], [-470, 600], [-420, 520], [-300, 540], [-210, 600]] },
  { id: 'east', w: 1.0, wear: 0.55, blaze: true, pts: [[120, -20], [190, 70], [300, 190], [396, 240], [520, 230], [610, 150], [690, 60], [770, -60], [796, -118]] },
  { id: 'queen', w: 0.7, wear: 0.3, pts: [[190, -62], [178, -110], [162, -160], [132, -178]] },
  { id: 'southloop', w: 0.8, wear: 0.4, pts: [[-80, 700], [-190, 640], [-250, 520], [-230, 400], [-170, 290], [-90, 200], [-50, 136]] },
];
/** Old flume ditch from the Splash; opened in a fire it becomes a wet line. */
export const FLUME: number[][] = [[258, -652], [330, -630], [420, -560], [486, -470], [500, -360], [470, -240], [452, -110], [456, 20], [470, 130], [462, 220]];
export const place = (id: string) => PLACE[id];
