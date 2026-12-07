const convertedCache = new Map();

/**
 * Converts a WebP/SVG data URI or remote image URL to a PNG data URI via an offscreen canvas.
 * @react-pdf/renderer <Image> only accepts JPG and PNG inputs.
 */
const rasterizeToPngDataUri = (src) =>
  new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve('');
      return;
    }

    const img = new window.Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!width || !height) {
          resolve('');
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve('');
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve('');
      }
    };

    img.onerror = () => resolve('');
    img.src = src;
  });

/**
 * Ensures an image source is safe for @react-pdf/renderer <Image>.
 * - Passes through JPG / PNG data URIs untouched
 * - Converts WebP / SVG data URIs (or remote WebP/SVG URLs) to PNG data URIs
 */
export const normalizeImageForReactPdf = async (src) => {
  if (!src || typeof src !== 'string') return '';
  const trimmed = src.trim();
  if (!trimmed) return '';

  // Native JPG/PNG data URIs work directly in @react-pdf/renderer
  if (/^data:image\/(png|jpe?g);base64,/i.test(trimmed)) {
    return trimmed;
  }

  if (convertedCache.has(trimmed)) {
    return convertedCache.get(trimmed);
  }

  // Convert unsupported WebP/SVG data URIs or URLs to PNG
  const needsConversion =
    /^data:image\/(webp|svg\+xml|avif|gif)/i.test(trimmed) ||
    /\.(webp|svg|avif)(\?.*)?$/i.test(trimmed);

  if (!needsConversion) {
    return trimmed;
  }

  const pngUri = await rasterizeToPngDataUri(trimmed);
  if (pngUri) {
    convertedCache.set(trimmed, pngUri);
  }
  return pngUri;
};

export default normalizeImageForReactPdf;
