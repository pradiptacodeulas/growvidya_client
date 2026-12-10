import { useState, useEffect } from 'react';
import { fetchFooterSettingApi } from '../../api/schoolConfig.api';

// Session-level cache so navigating between Portal Selection and Login forms
// renders the dynamic DB footer immediately without duplicate requests.
let cachedFooterText = null;
let inFlightFooterPromise = null;

const loadPlatformFooterText = () => {
  if (cachedFooterText !== null) {
    return Promise.resolve(cachedFooterText);
  }
  if (!inFlightFooterPromise) {
    inFlightFooterPromise = fetchFooterSettingApi()
      .then((res) => {
        const data = res?.data || res;
        const text = data?.footer_text ? String(data.footer_text).trim() : '';
        cachedFooterText = text;
        return text;
      })
      .catch(() => '')
      .finally(() => {
        inFlightFooterPromise = null;
      });
  }
  return inFlightFooterPromise;
};

/**
 * Shared dynamic footer for public screens (Portal Selection & Portal Login forms).
 * Reads `saas_footer_settings.footer_text` via `GET /api/v1/saas/footer` with zero hardcoded fallbacks.
 */
const PublicFooter = ({ className = '' }) => {
  const [footerText, setFooterText] = useState(() => cachedFooterText || '');

  useEffect(() => {
    let isMounted = true;
    loadPlatformFooterText().then((text) => {
      if (isMounted) {
        setFooterText(text);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  if (!footerText) return null;

  return (
    <footer className={`text-center ${className}`.trim()}>
      <p className="mb-0 text-muted small">{footerText}</p>
    </footer>
  );
};

export default PublicFooter;
