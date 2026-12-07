import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Card, Col, Container, Row } from 'react-bootstrap';
import logoDark from '../assets/logo_dark.png';
import { fetchFooterSettingApi } from '../api/schoolConfig.api';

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

  return (
    <div className="bg-light min-vh-100 d-flex flex-column justify-content-center py-5">
      <Container>
        <Row className="justify-content-center text-center mb-4">
          <Col xs={12} md={8} lg={6}>
            <div className="mb-3">
              <img
                src={logoDark}
                className="img-fluid"
                alt="Growvidya Logo"
                style={{ maxHeight: '120px', objectFit: 'contain' }}
              />
            </div>
            <h2 className="fw-bold mb-1">Access Here</h2>
            <p className="text-muted mb-0">Choose your portal to sign in</p>
          </Col>
        </Row>

        <Row className="g-4 justify-content-center">
          {PORTAL_CARDS.map((card) => {
            const isActive = activeCard === card.id;
            return (
              <Col key={card.id} xs={12} sm={6} lg={3}>
                <Link to={card.link} className="text-decoration-none d-block h-100">
                  <Card
                    bg={isActive ? 'primary' : 'white'}
                    text={isActive ? 'white' : 'dark'}
                    className={`h-100 shadow-sm border ${isActive ? 'border-primary' : ''}`}
                    onMouseEnter={() => setActiveCard(card.id)}
                    style={{ transition: 'all 0.2s ease' }}
                  >
                    <Card.Body className="d-flex flex-column p-4">
                      <div
                        className={`d-inline-flex align-items-center justify-content-center rounded-3 mb-3 ${
                          isActive
                            ? 'bg-white bg-opacity-25 text-white'
                            : 'bg-primary-subtle text-primary'
                        }`}
                        style={{ width: '56px', height: '56px' }}
                      >
                        <i className={`${card.icon} fs-2`}></i>
                      </div>
                      <Card.Title as="h5" className="fw-bold mb-2">
                        {card.title}
                      </Card.Title>
                      <Card.Text className={isActive ? 'text-white-50 mb-4' : 'text-muted mb-4'}>
                        {card.description}
                      </Card.Text>
                      <div
                        className={`mt-auto fw-semibold small d-inline-flex align-items-center gap-1 ${
                          isActive ? 'text-white' : 'text-primary'
                        }`}
                      >
                        <span>Continue</span>
                        <i className="ti ti-arrow-right"></i>
                      </div>
                    </Card.Body>
                  </Card>
                </Link>
              </Col>
            );
          })}
        </Row>

        {footerText && (
          <Row className="mt-5">
            <Col className="text-center">
              <p className="mb-0 text-muted small">{footerText}</p>
            </Col>
          </Row>
        )}
      </Container>
    </div>
  );
};

export default PortalSelection;
