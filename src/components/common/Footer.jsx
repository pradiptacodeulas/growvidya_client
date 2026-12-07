import { useState, useEffect } from 'react';
import { Container } from 'react-bootstrap';
import { fetchFooterSettingApi } from '../../api/schoolConfig.api';

const Footer = () => {
  const [footerText, setFooterText] = useState('');

  useEffect(() => {
    let isMounted = true;

    const loadFooterSetting = async () => {
      try {
        const res = await fetchFooterSettingApi();
        const data = res?.data || res;
        if (isMounted) {
          setFooterText(data?.footer_text ? String(data.footer_text).trim() : '');
        }
      } catch (err) {
        console.error('Failed to load platform footer setting:', err);
      }
    };

    loadFooterSetting();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleLinkClick = (e) => {
    e.preventDefault();
  };

  return (
    <footer className="py-3 px-2 mt-4 border-top">
      <Container fluid className="px-0">
        <div className="d-flex flex-column flex-md-row align-items-center justify-content-between gap-2 text-center text-md-start">
          <div className="text-muted small">
            <span>{footerText}</span>
          </div>

          <div className="d-flex align-items-center flex-wrap justify-content-center gap-3 small">
            <a
              href="#"
              onClick={handleLinkClick}
              className="link-secondary text-decoration-none"
              title="License"
            >
              License
            </a>
            <a
              href="#"
              onClick={handleLinkClick}
              className="link-secondary text-decoration-none"
              title="More Themes"
            >
              More Themes
            </a>
            <a
              href="#"
              onClick={handleLinkClick}
              className="link-secondary text-decoration-none"
              title="Documentation"
            >
              Documentation
            </a>
            <a
              href="#"
              onClick={handleLinkClick}
              className="link-secondary text-decoration-none"
              title="Support"
            >
              Support
            </a>
          </div>
        </div>
      </Container>
    </footer>
  );
};

export default Footer;
