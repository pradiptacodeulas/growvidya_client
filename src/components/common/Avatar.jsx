import React, { useState, useEffect } from 'react';
import { getServerBaseUrl, appendAuthToken } from '../../utils/url.util';

const getAvatarColors = (name) => {
  const palette = [
    { bg: '#bfdbfe', color: '#1d4ed8', border: '#93c5fd' }, // Blue
    { bg: '#bbf7d0', color: '#15803d', border: '#86efac' }, // Green
    { bg: '#fde68a', color: '#92400e', border: '#fcd34d' }, // Amber
    { bg: '#fecaca', color: '#b91c1c', border: '#fca5a5' }, // Red
    { bg: '#e9d5ff', color: '#6b21a8', border: '#d8b4fe' }, // Purple
    { bg: '#bae6fd', color: '#0369a1', border: '#7dd3fc' }, // Cyan
    { bg: '#fed7aa', color: '#9a3412', border: '#fdba74' }, // Orange
    { bg: '#cbd5e1', color: '#1e293b', border: '#94a3b8' }, // Slate
  ];
  if (!name || typeof name !== 'string') return palette[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return palette[Math.abs(hash) % palette.length];
};

const getInitials = (name) => {
  if (!name || typeof name !== 'string') return 'U';
  const clean = name.trim().replace(/[^a-zA-Z\s]/g, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  if (parts.length === 1 && parts[0].length >= 2) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0]?.[0] || 'U').toUpperCase();
};

export const resolveImageUrl = (pic) => {
  if (!pic || String(pic).trim() === '' || pic === 'null' || pic === 'undefined' || String(pic).startsWith('blob:')) {
    return null;
  }
  const clean = String(pic).trim();
  if (clean.includes('female-user.png')) return null; // Falls back to crisp initials or fallback
  if (clean.includes('male-user.png')) return null;
  if (clean.startsWith('data:')) {
    return clean;
  }
  if (clean.startsWith('http://') || clean.startsWith('https://')) {
    return clean.includes('/upload/') ? appendAuthToken(clean) : clean;
  }
  const baseUrl = getServerBaseUrl();
  let fullUrl = '';
  if (clean.startsWith('/upload/')) fullUrl = `${baseUrl}${clean}`;
  else if (clean.startsWith('upload/')) fullUrl = `${baseUrl}/${clean}`;
  else if (clean.startsWith('/vidya_assets/')) fullUrl = `${baseUrl}${clean.replace('/vidya_assets/', '/upload/')}`;
  else if (clean.startsWith('vidya_assets/')) fullUrl = `${baseUrl}/${clean.replace('vidya_assets/', 'upload/')}`;
  else if (clean.startsWith('/')) fullUrl = `${baseUrl}${clean}`;
  else fullUrl = `${baseUrl}/upload/${clean}`;

  return appendAuthToken(fullUrl);
};

/**
 * Universal High-Resolution Avatar Component
 * - Renders crisp image with base URL resolution
 * - Falls back to a clean vector/initials badge if image is missing or fails to load
 * - Never shows pixelated, blurry, or distorted placeholders
 */
const Avatar = ({
  src,
  name = '',
  size = 32,
  className = '',
  rounded = true,
  alt = 'Avatar',
  fontSize,
  style = {},
}) => {
  const [imgError, setImgError] = useState(false);
  useEffect(() => {
    setImgError(false);
  }, [src]);

  const resolvedUrl = resolveImageUrl(src);
  const colors = getAvatarColors(name);
  const initials = getInitials(name);
  const calculatedFontSize = fontSize || (size <= 28 ? '10px' : size <= 36 ? '12px' : size <= 48 ? '14px' : '18px');
  const radiusValue = rounded ? '50%' : '8px';

  const containerStyle = {
    position: 'relative',
    width: typeof size === 'number' ? `${size}px` : size,
    height: typeof size === 'number' ? `${size}px` : size,
    minWidth: typeof size === 'number' ? `${size}px` : size,
    minHeight: typeof size === 'number' ? `${size}px` : size,
    borderRadius: radiusValue,
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
    ...style,
  };

  if (resolvedUrl && !imgError) {
    return (
      <span className={className} style={{ ...containerStyle, backgroundColor: colors.bg }}>
        <img
          src={resolvedUrl}
          alt={alt || name}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
            borderRadius: radiusValue,
          }}
          onError={() => setImgError(true)}
        />
      </span>
    );
  }

  return (
    <span
      className={`fw-bold ${className}`.trim()}
      style={{
        ...containerStyle,
        backgroundColor: colors.bg,
        color: colors.color,
        border: `1px solid ${colors.border}`,
        fontSize: calculatedFontSize,
        letterSpacing: '0.5px',
        userSelect: 'none',
      }}
      title={name || alt}
    >
      {initials}
    </span>
  );
};

export default Avatar;
