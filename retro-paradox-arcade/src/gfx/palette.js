export const PALETTE = [
  '#0b0b13', // 0  BG_DEEP
  '#1a1a2e', // 1  BG_DARK
  '#24243b', // 2  BG_PANEL
  '#35355a', // 3  BG_PANEL_HI
  '#4a4a6a', // 4  GRAY_DARK
  '#7a7a99', // 5  GRAY_MID
  '#b8b8cf', // 6  GRAY_LIGHT
  '#f4f4f8', // 7  WHITE
  '#7a1028', // 8  RED_DARK
  '#d02c3f', // 9  RED
  '#ff6b6b', // 10 RED_LIGHT
  '#f08030', // 11 ORANGE
  '#b08000', // 12 YELLOW_DARK
  '#ffd83d', // 13 YELLOW
  '#1a6b2a', // 14 GREEN_DARK
  '#3ec24f', // 15 GREEN
  '#8ef07a', // 16 GREEN_LIGHT
  '#1a6b7a', // 17 CYAN_DARK
  '#3ec2d8', // 18 CYAN
  '#1a3a8a', // 19 BLUE_DARK
  '#3a6bd8', // 20 BLUE
  '#7ab8ff', // 21 BLUE_LIGHT
  '#4a1a7a', // 22 PURPLE_DARK
  '#9b4ad8', // 23 PURPLE
  '#f078c8', // 24 PINK
  '#5a3a1a', // 25 BROWN_DARK
  '#9b6b3a', // 26 BROWN
  '#d8b088', // 27 TAN
  '#6b7a1a', // 28 OLIVE
  '#2a9b8a', // 29 TEAL
  '#d83a9b', // 30 MAGENTA
  '#000000', // 31 BLACK
];

export const C = {
  BG_DEEP: 0,
  BG_DARK: 1,
  BG_PANEL: 2,
  BG_PANEL_HI: 3,
  GRAY_DARK: 4,
  GRAY_MID: 5,
  GRAY_LIGHT: 6,
  WHITE: 7,
  RED_DARK: 8,
  RED: 9,
  RED_LIGHT: 10,
  ORANGE: 11,
  YELLOW_DARK: 12,
  YELLOW: 13,
  GREEN_DARK: 14,
  GREEN: 15,
  GREEN_LIGHT: 16,
  CYAN_DARK: 17,
  CYAN: 18,
  BLUE_DARK: 19,
  BLUE: 20,
  BLUE_LIGHT: 21,
  PURPLE_DARK: 22,
  PURPLE: 23,
  PINK: 24,
  BROWN_DARK: 25,
  BROWN: 26,
  TAN: 27,
  OLIVE: 28,
  TEAL: 29,
  MAGENTA: 30,
  BLACK: 31,
};

export const ROLE = {
  BOX_CLOSED: C.BLUE,
  BOX_CLOSED_EDGE: C.BLUE_DARK,
  BOX_OPEN: C.BLUE_LIGHT,
  BOX_CURRENT: C.YELLOW,
  BOX_VISITED: C.CYAN_DARK,
  BOX_TARGET: C.GREEN,
  CHAIN_LINE: C.CYAN,
  PAPER: C.TAN,
  SUCCESS: C.GREEN,
  SUCCESS_TEXT: C.GREEN_LIGHT,
  FAIL: C.RED,
  FAIL_TEXT: C.RED_LIGHT,
  COOPERATE: C.GREEN,
  DEFECT: C.RED,
  CUTOFF: C.ORANGE,
  TEXT: C.GRAY_LIGHT,
  TEXT_DIM: C.GRAY_MID,
  TEXT_BRIGHT: C.WHITE,
};

export const CYCLE_PALETTE = [
  C.CYAN, C.PURPLE, C.PINK, C.TEAL,
  C.YELLOW, C.ORANGE, C.GREEN, C.BLUE_LIGHT,
];

export function hex(colorIndex) {
  return PALETTE[colorIndex];
}
