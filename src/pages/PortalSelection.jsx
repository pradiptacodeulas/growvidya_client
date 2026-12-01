import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import logoDark from '../assets/logo_dark.png';
import { fetchFooterSettingApi } from '../api/schoolConfig.api';
import '../styles/portalSelection.css';

const PortalSelection = () => {
  const [activeCard, setActiveCard] = useState('admin');
  const [footerText, setFooterText] = useState('');

  useEffect(() => {
    let isMounted = true;
    fetchFooterSettingApi().then((res) => {
      const data = res?.data || res;
      if (isMounted) {
        setFooterText(data?.footer_text ? String(data.footer_text).trim() : '');
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  const cards = [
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

  const getCardClasses = (cardId) => {
    if (activeCard === cardId) {
      return 'attendance-card is-active';
    }

    const activeIndex = cards.findIndex((c) => c.id === activeCard);
    const currentIndex = cards.findIndex((c) => c.id === cardId);

    if (currentIndex < activeIndex && currentIndex === 0) {
      return 'attendance-card open-right';
    } else if (currentIndex > activeIndex && currentIndex === activeIndex + 1) {
      return 'attendance-card open-right';
    } else {
      return 'attendance-card open-left';
    }
  };

  return (
    <div className="main-wrapper bg-light min-vh-100 d-flex flex-column justify-content-start align-items-center pt-3 pt-md-4 pb-4">
      <div className="container">
        <div className="row justify-content-center align-items-center">
          {/* Header Section */}
          <div className="col-12 col-md-8 col-lg-6 mx-auto text-center mb-3">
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
            <div className="text-center">
              <h2 className="mb-1 fw-bold" style={{ color: '#0a2d52', fontSize: '28px' }}>
                Access Here
              </h2>
            </div>
          </div>

          {/* Cards Section */}
          <div className="col-12 mx-auto">
            <div className="attendance-wrap">
              <div className="row g-3 justify-content-center align-items-stretch">
                {cards.map((card) => (
                  <div key={card.id} className="col-12 col-sm-6 col-md-6 col-lg-3 d-flex">
                    <Link className="attendance-link w-100" to={card.link}>
                      <div
                        className={getCardClasses(card.id)}
                        onMouseEnter={() => setActiveCard(card.id)}
                      >
                        <div className="ico">
                          <i className={card.icon}></i>
                        </div>
                        <h5>{card.title}</h5>
                        <p>{card.description}</p>
                      </div>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Footer Section */}
          {footerText && (
            <div className="col-12 text-center mt-4">
              <p className="mb-0 text-muted" style={{ fontSize: '13px' }}>
                {footerText}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PortalSelection;
