import React from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Col, Row } from 'react-bootstrap';
import ChatBox from '../../../components/chat/ChatBox';

const TeacherMessages = () => {
  const { teacher } = useSelector((state) => state.teacherAuth);

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 text-dark fw-bold">Teacher Messages</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Messages
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      <ChatBox
        currentUserRole="teacher"
        currentUserId={teacher?.id}
        title="Teacher Communication Center"
      />
    </div>
  );
};

export default TeacherMessages;
