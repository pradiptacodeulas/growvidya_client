import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Col, Container, Row } from 'react-bootstrap';
import logoDark from '../assets/logo_dark.png';
import { fetchFooterSettingApi } from '../api/schoolConfig.api';
import '../styles/portalSelection.css';

const PORTAL_CARDS = [
  {
    id: 'admin',
    title: 'Admin / Staff',
    icon: 'ti ti-user-shield',
    description: 'Smart administrative portal & management tracking.',
    link: '/account/login/adminlogin',
  },
  {
    id: 'teacher',
    title: 'Teacher',
    icon: 'ti ti-user-star',
    description: 'Reliable academic & class management for dedicated educators.',
    link: '/teacheraccount/teacherlogin',
  },
  {
    id: 'parent',
    title: 'Parent',
    icon: 'ti ti-users',
    description: 'Streamlined portal for parents and guardians.',
    link: '/parentaccount/parentlogin',
  },
  {
    id: 'student',
    title: 'Student',
    icon: 'ti ti-school',
    description: 'Easy access for student assignments, results, and portal.',
    link: '/studentaccount/studentlogin',
  },
];

const PortalSelection = () => {
  const [activeCard, setActiveCard] = useState('admin');
  const [footerText, setFooterText] = useState('');

  useEffect(() => {
    let isMounted = true;
    fetchFooterSettingApi()
      .then((res) => {
        const data = res?.data || res;
        if (isMounted) {
          setFooterText(data?.footer_text ? String(data.footer_text).trim() : '');
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  const getCardClasses = (cardId) => {
    if (activeCard === cardId) {
      return 'portal-card is-active';
    }

    const activeIndex = PORTAL_CARDS.findIndex((c) => c.id === activeCard);
    const currentIndex = PORTAL_CARDS.findIndex((c) => c.id === cardId);

    if (currentIndex < activeIndex && currentIndex === 0) {
      return 'portal-card open-right';
    }
    if (currentIndex > activeIndex && currentIndex === activeIndex + 1) {
      return 'portal-card open-right';
    }
    return 'portal-card open-left';
  };

  return (
    <div className="portal-selection-page d-flex flex-column justify-content-start align-items-center pt-3 pt-md-4 pb-4">
      <Container>
        <Row className="justify-content-center text-center mb-3">
          <Col xs={12} md={8} lg={6}>
            <div className="mb-2 mt-3 mt-md-4 pt-2">
              <img
                src={logoDark}
                className="img-fluid"
                alt="Growvidya Logo"
                style={{
                  maxHeight: '145px',
                  maxWidth: '100%',
                  height: 'auto',
                  objectFit: 'contain',
                }}
              />
            </div>
            <h2 className="portal-selection-heading mb-1">Access Here</h2>
          </Col>
        </Row>

        <div className="portal-selection-wrap">
          <Row className="g-3 justify-content-center align-items-stretch">
            {PORTAL_CARDS.map((card) => (
              <Col key={card.id} xs={12} sm={6} md={6} lg={3} className="d-flex">
                <Link
                  to={card.link}
                  className="portal-card-link"
                  onFocus={() => setActiveCard(card.id)}
                >
                  <div
                    className={getCardClasses(card.id)}
                    onMouseEnter={() => setActiveCard(card.id)}
                  >
                    <div className="portal-card-ico" aria-hidden="true">
                      <i className={card.icon}></i>
                    </div>
                    <h5 className="portal-card-title">{card.title}</h5>
                    <p className="portal-card-desc">{card.description}</p>
                  </div>
                </Link>
              </Col>
            ))}
          </Row>
        </div>

        {footerText && (
          <Row className="mt-4">
            <Col className="text-center">
              <p className="mb-0 text-muted portal-selection-footer">{footerText}</p>
            </Col>
          </Row>
        )}
      </Container>
    </div>
  );
};

export default PortalSelection;
