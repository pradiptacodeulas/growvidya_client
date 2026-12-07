let fontsRegistered = false;

/**
 * Resolves a public font asset path against Vite's configured base URL.
 */
const resolvePublicFontUrl = (fileName) => {
  const base = (import.meta.env?.BASE_URL || '/').replace(/\/+$/, '');
  return `${base}/fonts/${fileName}`;
};

/**
 * Registers bundled local TTF fonts once per browser session.
 * NotoSans includes full Unicode coverage for the Indian Rupee symbol (₹ / U+20B9).
 */
export const ensurePdfFontsRegistered = (Font) => {
  if (fontsRegistered || !Font) return;

  Font.register({
    family: 'NotoSans',
    fonts: [
      {
        src: resolvePublicFontUrl('NotoSans-Regular.ttf'),
        fontWeight: 400,
        fontStyle: 'normal',
      },
      {
        src: resolvePublicFontUrl('NotoSans-Medium.ttf'),
        fontWeight: 500,
        fontStyle: 'normal',
      },
      {
        src: resolvePublicFontUrl('NotoSans-SemiBold.ttf'),
        fontWeight: 600,
        fontStyle: 'normal',
      },
      {
        src: resolvePublicFontUrl('NotoSans-Bold.ttf'),
        fontWeight: 700,
        fontStyle: 'normal',
      },
      {
        src: resolvePublicFontUrl('NotoSans-Bold.ttf'),
        fontWeight: 800,
        fontStyle: 'normal',
      },
      {
        src: resolvePublicFontUrl('NotoSans-Italic.ttf'),
        fontWeight: 400,
        fontStyle: 'italic',
      },
      {
        src: resolvePublicFontUrl('NotoSans-Italic.ttf'),
        fontWeight: 600,
        fontStyle: 'italic',
      },
      {
        src: resolvePublicFontUrl('NotoSans-Italic.ttf'),
        fontWeight: 700,
        fontStyle: 'italic',
      },
    ],
  });

  // Prevent unexpected mid-word hyphenation on names, receipt numbers, and IDs
  Font.registerHyphenationCallback((word) => [word]);

  fontsRegistered = true;
};

export default ensurePdfFontsRegistered;
