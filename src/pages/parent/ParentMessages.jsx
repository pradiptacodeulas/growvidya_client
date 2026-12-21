import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Col, Row } from 'react-bootstrap';
import ChatBox from '../../components/chat/ChatBox';

const ParentMessages = () => {
  const { parent, activeSchool, activeChild } = useSelector((state) => state.parentAuth || {});

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 text-dark fw-bold">Teacher Chat</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/parent/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Messages
              </li>
            </ol>
          </nav>
        </Col>
      </Row>

      <ChatBox
        key={`${activeSchool?.schoolId || ''}:${activeChild?.branch_id || ''}:${activeChild?.id || ''}`}
        currentUserRole="parent"
        currentUserId={parent?.schoolProfileId || parent?.id}
        title="Messages"
      />
    </div>
  );
};

export default ParentMessages;
