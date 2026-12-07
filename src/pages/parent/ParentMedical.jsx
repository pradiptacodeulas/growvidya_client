import { useState, useEffect, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { Badge, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import { fetchChildMedicalApi, fetchChildProfileApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';
import TablePaginationFooter from '../../components/common/TablePaginationFooter';

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return String(dateStr).slice(0, 10);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return String(dateStr).slice(0, 10);
  }
};

const getConditionBadge = (item) => {
  const condNum = Number(item.medical_condition);
  const name = String(item.condition_name || item.condition || '').toLowerCase();

  if (condNum === 1 || name.includes('good') || name.includes('fit')) {
    return (
      <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle px-2 py-1">
        <i className="ti ti-circle-check me-1"></i>Good (Fit)
      </Badge>
    );
  }
  if (condNum === 2 || name.includes('bad') || name.includes('ill') || name.includes('attention')) {
    return (
      <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle px-2 py-1">
        <i className="ti ti-alert-triangle me-1"></i>Requires Attention
      </Badge>
    );
  }
  return (
    <Badge bg="warning-subtle" text="warning-emphasis" className="border border-warning-subtle px-2 py-1">
      <i className="ti ti-info-circle me-1"></i>Other
    </Badge>
  );
};

const ParentMedical = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [medicalList, setMedicalList] = useState([]);
  const [childDetails, setChildDetails] = useState(null);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  useEffect(() => {
    let isMounted = true;
    const loadMedical = async () => {
      if (!activeChild?.id) return;
      try {
        const [medRes, profRes] = await Promise.allSettled([
          fetchChildMedicalApi(activeChild.id),
          fetchChildProfileApi(activeChild.id),
        ]);

        if (isMounted) {
          if (medRes.status === 'fulfilled' && Array.isArray(medRes.value?.data?.data)) {
            setMedicalList(medRes.value.data.data);
          } else if (medRes.status === 'fulfilled' && Array.isArray(medRes.value?.data)) {
            setMedicalList(medRes.value.data);
          }
          if (profRes.status === 'fulfilled' && profRes.value?.data?.data) {
            setChildDetails(profRes.value.data.data);
          }
          setPage(1);
        }
      } catch (err) {
        console.error('Failed to load medical records:', err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadMedical();
    return () => {
      isMounted = false;
    };
  }, [activeChild?.id]);

  const fullName =
    childDetails?.full_name ||
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(childDetails?.picture || activeChild?.picture);
  const admNo = childDetails?.admission_number || activeChild?.admission_number || '-';
  const className = childDetails?.class_name || activeChild?.class_name || '-';
  const sectionName = childDetails?.section_name || activeChild?.section_name || '-';
  const rollNumber = childDetails?.roll_number || activeChild?.roll_number || '-';

  const totalRecords = medicalList.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / limit));
  const safePage = Math.min(page, totalPages);
  const paginatedRecords = useMemo(
    () => medicalList.slice((safePage - 1) * limit, safePage * limit),
    [medicalList, safePage, limit]
  );

  return (
    <div className="content">
      {/* Student Profile Card */}
      <Card className="shadow-sm mb-4">
        <Card.Body className="p-3 p-md-4">
          <div className="d-md-flex align-items-center justify-content-between gap-3">
            <div className="d-flex align-items-center mb-3 mb-md-0">
              <Avatar
                src={photo}
                name={fullName}
                size={60}
                rounded={true}
                className="rounded-circle border border-2 border-primary border-opacity-25 flex-shrink-0 me-3"
              />
              <div>
                <div className="d-flex align-items-center gap-2 mb-1 flex-wrap">
                  <h5 className="fw-bold text-dark mb-0">{fullName}</h5>
                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                    <i className="ti ti-id-badge me-1"></i>Adm: {admNo}
                  </Badge>
                </div>
                <div className="d-flex align-items-center flex-wrap gap-3 small text-muted">
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-school me-1 text-primary"></i>
                    Class:{' '}
                    <strong className="text-dark ms-1">
                      {className} {sectionName !== '-' ? `(${sectionName})` : ''}
                    </strong>
                  </span>
                  <span className="text-muted opacity-50">&bull;</span>
                  <span className="d-inline-flex align-items-center">
                    <i className="ti ti-list-numbers me-1 text-info"></i>
                    Roll No: <strong className="text-dark ms-1">{rollNumber}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="d-flex gap-2">
              <Link
                to="/parent/dashboard"
                className="btn btn-outline-secondary btn-sm fw-semibold d-inline-flex align-items-center"
              >
                <i className="ti ti-arrow-left me-1"></i> Back to Dashboard
              </Link>
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Summary Health Cards */}
      <Row className="g-3 mb-4">
        <Col md={4}>
          <Card className="shadow-sm text-center h-100">
            <Card.Body className="p-3">
              <div
                className="rounded-circle bg-danger-subtle text-danger-emphasis mx-auto mb-2 d-inline-flex align-items-center justify-content-center"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-droplet fs-5"></i>
              </div>
              <small className="text-muted fw-semibold d-block mb-1">Blood Group</small>
              <h4 className="fw-bold text-danger mb-0">
                {childDetails?.blood_group_name ||
                  activeChild?.blood_group_name ||
                  (activeChild?.blood_group && !/^\d+$/.test(String(activeChild.blood_group))
                    ? activeChild.blood_group
                    : 'Not Specified')}
              </h4>
            </Card.Body>
          </Card>
        </Col>
        <Col md={4}>
          <Card className="shadow-sm text-center h-100">
            <Card.Body className="p-3">
              <div
                className="rounded-circle bg-primary-subtle text-primary-emphasis mx-auto mb-2 d-inline-flex align-items-center justify-content-center"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-heart-rate-monitor fs-5"></i>
              </div>
              <small className="text-muted fw-semibold d-block mb-1">Medical Records</small>
              <h4 className="fw-bold text-primary mb-0">{medicalList.length} Logged Entries</h4>
            </Card.Body>
          </Card>
        </Col>
        <Col md={4}>
          <Card className="shadow-sm text-center h-100">
            <Card.Body className="p-3">
              <div
                className="rounded-circle bg-success-subtle text-success-emphasis mx-auto mb-2 d-inline-flex align-items-center justify-content-center"
                style={{ width: '44px', height: '44px' }}
              >
                <i className="ti ti-shield-check fs-5"></i>
              </div>
              <small className="text-muted fw-semibold d-block mb-1">Health Status</small>
              <h4 className="fw-bold text-success mb-0">
                {medicalList.some((m) => Number(m.medical_condition) === 2)
                  ? 'Under Observation'
                  : 'Fit & Healthy'}
              </h4>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Medical History Table Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="mb-0 fw-bold text-dark d-flex align-items-center">
            <i className="ti ti-stethoscope me-2 text-danger fs-5"></i>
            Child Health &amp; Medical Examination History
          </Card.Title>
          <Badge bg="light" text="muted" className="border px-2 py-1 fw-normal">
            Total {medicalList.length} Record{medicalList.length !== 1 ? 's' : ''}
          </Badge>
        </Card.Header>

        <Card.Body className="p-0">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="fw-semibold">Loading medical records...</span>
            </div>
          ) : medicalList.length > 0 ? (
            <Table striped bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr>
                  <th className="px-4 py-3" style={{ width: '60px' }}>
                    #
                  </th>
                  <th className="py-3">Medical Condition</th>
                  <th className="py-3">Date</th>
                  <th className="py-3">Description / Clinical Notes</th>
                  <th className="py-3">Parent Informed</th>
                  <th className="py-3">Recorded On</th>
                </tr>
              </thead>
              <tbody>
                {paginatedRecords.map((item, idx) => (
                  <tr key={item.id || idx}>
                    <td className="px-4 text-muted fw-semibold">
                      {(safePage - 1) * limit + idx + 1}
                    </td>
                    <td>{getConditionBadge(item)}</td>
                    <td>
                      <span className="fw-semibold text-dark">
                        <i className="ti ti-calendar me-1 text-primary"></i>
                        {formatDate(item.medical_time || item.created_at)}
                      </span>
                    </td>
                    <td>
                      <span className="text-dark fw-medium">
                        {item.description || item.notes || item.remarks || '—'}
                      </span>
                    </td>
                    <td>
                      {item.is_informed == 1 ? (
                        <Badge
                          bg="success-subtle"
                          text="success-emphasis"
                          className="border border-success-subtle px-2 py-1"
                        >
                          <i className="ti ti-checks me-1"></i>Informed
                        </Badge>
                      ) : (
                        <Badge
                          bg="secondary-subtle"
                          text="secondary-emphasis"
                          className="border border-secondary-subtle px-2 py-1"
                        >
                          <i className="ti ti-file-text me-1"></i>School Record
                        </Badge>
                      )}
                    </td>
                    <td className="text-muted small">{formatDate(item.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : (
            <div className="text-center py-5 text-muted">
              <div
                className="mx-auto mb-3 d-inline-flex align-items-center justify-content-center rounded-circle bg-success-subtle text-success-emphasis"
                style={{ width: '64px', height: '64px' }}
              >
                <i className="ti ti-heart-rate-monitor fs-2"></i>
              </div>
              <p className="mb-0 text-muted fw-semibold">
                No medical ailments recorded. Normal health history.
              </p>
            </div>
          )}
        </Card.Body>

        {medicalList.length > 0 && (
          <TablePaginationFooter
            page={safePage}
            limit={limit}
            total={totalRecords}
            totalPages={totalPages}
            onPageChange={setPage}
            onLimitChange={(nextLimit) => {
              setLimit(nextLimit);
              setPage(1);
            }}
            itemLabel="records"
            loading={loading}
          />
        )}
      </Card>
    </div>
  );
};

export default ParentMedical;
