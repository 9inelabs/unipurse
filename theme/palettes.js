// theme/palettes.js
//
// Two palettes sharing the SAME token names. `light` is the existing, approved
// theme (values unchanged — must stay pixel-identical). `dark` is the new
// warm near-black palette with neon green kept as the accent.
//
// Screens read these via useTheme(); see theme/ThemeProvider.js.
//
// Notes on a few semantic tokens added for dark mode:
//   onGreen  — text/icons that sit ON the bright green accent. Green stays
//              bright in BOTH themes, so this must be DARK in both (otherwise
//              ink would flip to near-white and vanish on the green).
//   posText  — the saturated success-green used as TEXT/icons (e.g. '#1a7a4f').
//              Brightened on dark for contrast.
//   *Sub     — pastel tint fills become low-opacity overlays on dark so they
//              read correctly over the dark surface.
//   *B       — tint borders.

export const lightColors = {
  // Backgrounds
  bg: '#fafafa',
  surface: '#ffffff',
  elev: '#f1f1ee',

  // Text
  ink: '#2a2a2a',
  ink2: '#6c6c6c',
  ink3: '#9b9b9b',

  // Brand greens
  green: '#74ff5e',
  greenD: '#3aa82a',
  greenSub: '#e9fff4',
  greenB: '#c9e6c4',

  // Amber
  amber: '#ffb423',
  amberD: '#a06f00',
  amberSub: '#fff8db',
  amberB: '#ece0c2',

  // Blue
  blue: '#339dff',
  blueD: '#1568cc',
  blueSub: '#eaf3ff',

  // Red
  red: '#e74545',
  redD: '#c2272c',
  redSub: '#ffeded',
  redB: '#f3d6d6',

  // Borders
  border: '#ededed',
  borderS: '#d9d9d9',

  // Semantic
  onGreen: '#2a2a2a',   // text/icons on the green accent
  posText: '#1a7a4f',   // saturated success-green text

  // Hairline border width. Kept at 0.5 in light; dropped to 0 in dark where
  // faint hairlines read poorly (cards separate by surface-vs-bg contrast).
  hairline: 0.5,

  isDark: false,
};

export const darkColors = {
  // Backgrounds
  bg: '#0f0f0d',
  surface: '#18181a',
  elev: '#232320',

  // Text
  ink: '#f4f4f1',
  ink2: '#a9a9a4',
  ink3: '#6f6f6a',

  // Brand greens — accent identical; darker shade brightened for text/borders
  green: '#74ff5e',
  greenD: '#56e04a',
  greenSub: 'rgba(116,255,94,0.14)',
  greenB: 'rgba(116,255,94,0.30)',

  // Amber
  amber: '#ffb423',
  amberD: '#ffce5e',
  amberSub: 'rgba(255,180,35,0.15)',
  amberB: 'rgba(255,180,35,0.32)',

  // Blue
  blue: '#4aa8ff',
  blueD: '#6cb6ff',
  blueSub: 'rgba(51,157,255,0.16)',

  // Red
  red: '#ff5a5a',
  redD: '#ff7a7a',
  redSub: 'rgba(231,69,69,0.18)',
  redB: 'rgba(231,69,69,0.36)',

  // Borders
  border: '#2a2a27',
  borderS: '#3a3a36',

  // Semantic
  onGreen: '#1a1a1a',   // dark text on the bright green accent
  posText: '#56e04a',   // brightened success-green text

  // No faint hairlines in dark — cards separate by surface-vs-bg contrast.
  hairline: 0,

  isDark: true,
};

export const palettes = { light: lightColors, dark: darkColors };
