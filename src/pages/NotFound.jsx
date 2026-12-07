import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Button, Col, Container, Row } from 'react-bootstrap';
import logoDark from '../assets/logo_dark.png';
import error404Svg from '../assets/error-404.svg';
import { fetchFooterSettingApi } from '../api/schoolConfig.api';

const NotFound = () => {
  const { isAuthenticated: isAdmin, user: adminUser } = useSelector((state) => state.auth);
  const { isAuthenticated: isTeacher } = useSelector((state) => state.teacherAuth);
  const { isAuthenticated: isParent } = useSelector((state) => state.parentAuth);
  const { isAuthenticated: isStudent } = useSelector((state) => state.studentAuth);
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

  let homePath = '/account/login';
  let buttonText = 'Back to Home';

  if (isAdmin || adminUser) {
    homePath = '/admin/dashboard';
    buttonText = 'Back to Dashboard';
  } else if (isTeacher) {
    homePath = '/teacher/dashboard';
    buttonText = 'Back to Dashboard';
  } else if (isParent) {
    homePath = '/parent/dashboard';
    buttonText = 'Back to Dashboard';
  } else if (isStudent) {
    homePath = '/student/dashboard';
    buttonText = 'Back to Dashboard';
  }

  return (
    <div className="bg-light min-vh-100">
      <Container>
        <Row className="justify-content-center">
          <Col xxl={6} xl={7} md={8} xs={12}>
            <div className="d-flex flex-column justify-content-between min-vh-100 py-4">
              <div className="text-center">
                <Link to={homePath}>
                  <img
                    src={logoDark}
                    alt="Growvidya Logo"
                    className="img-fluid"
                    style={{ maxHeight: '100px', maxWidth: '220px', objectFit: 'contain' }}
                  />
                </Link>
              </div>

              <div className="d-flex flex-column justify-content-center align-items-center text-center my-auto py-4">
                <div className="mb-4">
                  <img
                    src={error404Svg}
                    className="img-fluid"
                    alt="404 Page Not Found"
                    style={{ maxHeight: '280px', objectFit: 'contain' }}
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                </div>
                <h2 className="fw-bold mb-2">Oops, Page Not Found!</h2>
                <p className="text-muted mb-4" style={{ maxWidth: '460px' }}>
                  The page you are looking for doesn&apos;t exist, has been removed, or is
                  temporarily unavailable.
                </p>
                <Button as={Link} to={homePath} variant="primary" className="px-4 py-2 fw-semibold">
                  <i className="ti ti-arrow-left me-2"></i>
                  {buttonText}
                </Button>
              </div>

              {footerText && (
                <div className="text-center pt-3">
                  <p className="mb-0 text-muted small">{footerText}</p>
                </div>
              )}
            </div>
          </Col>
        </Row>
      </Container>
    </div>
  );
};

export default NotFound;
