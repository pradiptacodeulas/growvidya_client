import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Col, Container, Row } from 'react-bootstrap';
import logoDark from '../assets/logo_dark.png';
import PublicFooter from '../components/common/PublicFooter';
import '../styles/portalSelection.css';

const PORTAL_CARDS = [
  {
    id: 'admin',
    title: 'Admin',
    icon: 'ti ti-user-shield',
    description: 'School-wide administration, branches, roles & settings.',
    link: '/account/login/adminlogin',
  },
  {
    id: 'staff',
    title: 'Staff',
    icon: 'ti ti-id-badge-2',
    description: 'Role-based operations, fees, library, attendance & campus workflows.',
    link: '/account/login/stafflogin',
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
    <div className="portal-selection-page d-flex flex-column min-vh-100 pt-3 pt-md-4 pb-4">
      <Container fluid className="px-3 px-md-4 px-xxl-5">
        <Row className="justify-content-center text-center mb-4 mb-md-5">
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
            {/* <h2 className="portal-selection-heading mb-1">Access Here</h2> */}
          </Col>
        </Row>

        <div className="portal-selection-wrapper mx-auto pt-3 pt-md-4" style={{ maxWidth: '1560px' }}>
          <Row xs={1} sm={2} md={3} xl={5} className="g-3 justify-content-center align-items-stretch">
            {PORTAL_CARDS.map((card) => (
              <Col key={card.id} className="d-flex">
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
      </Container>

      <PublicFooter className="mt-auto pt-4 px-3 portal-selection-footer" />
    </div>
  );
};

export default PortalSelection;
