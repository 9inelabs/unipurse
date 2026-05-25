// UniPurse typography — pulled from Figma
// Headings use Space Grotesk. Everything else uses Inter. Mono for numbers/codes.
// Weights are bumped one tier vs Figma to compensate for Android's lighter rendering.

export const fonts = {
  // Headings (Space Grotesk)
  heading: 'SpaceGrotesk_700Bold',
  headingMedium: 'SpaceGrotesk_500Medium',

  // Body text (Inter family) — each tier bumped one notch heavier
  bodyRegular: 'Inter_500Medium',        // was 400
  bodyMedium: 'Inter_600SemiBold',       // was 500
  bodySemiBold: 'Inter_700Bold',         // was 600
  bodyBold: 'Inter_800ExtraBold',        // was 700
  bodyBlack: 'Inter_900Black',           // NEW: for the heaviest emphasis

  // Monospaced (numbers, amounts, codes) — JetBrains Mono only ships 4/5/7
  monoRegular: 'JetBrainsMono_500Medium',  // was 400
  monoMedium: 'JetBrainsMono_700Bold',     // was 500
  monoBold: 'JetBrainsMono_700Bold',       // top tier (no 800)
};