import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { Link } from 'react-router-dom';
import { toast } from '../../utils/toast';
import { Badge, Button, Card, Form, InputGroup, ListGroup, Spinner } from 'react-bootstrap';
import { fetchChildActivitiesApi } from '../../api/parentChild.api';
import { resolveImageUrl } from '../../utils/url.util';
import Avatar from '../../components/common/Avatar';
import ImagePreviewModal from '../../components/common/ImagePreviewModal';
import NoData from '../../components/common/NoData';

const ParentActivities = () => {
  const { activeChild } = useSelector((state) => state.parentAuth);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activities, setActivities] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [previewModal, setPreviewModal] = useState({
    show: false,
    imageUrl: '',
    title: 'Activity Photo',
    subtitle: '',
  });

  const loadActivities = useCallback(
    async (isManualRefresh = false) => {
      if (!activeChild?.id) {
        setLoading(false);
        return;
      }
      try {
        if (isManualRefresh) {
          setRefreshing(true);
        } else {
          setLoading(true);
        }
        const res = await fetchChildActivitiesApi(activeChild.id);
        const list = Array.isArray(res?.data?.data)
          ? res.data.data
          : Array.isArray(res?.data)
          ? res.data
          : [];
        setActivities(list);
        if (isManualRefresh) {
          toast.success('Latest student activities refreshed.');
        }
      } catch (err) {
        console.error('Failed to load child activities:', err);
        if (!isManualRefresh) {
          setActivities([]);
        } else {
          toast.error('Failed to refresh activities.');
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [activeChild?.id]
  );

  useEffect(() => {
    loadActivities(false);

    const handleRealtimeActivity = () => {
      loadActivities(false);
    };
    window.addEventListener('growvidya:new_activity', handleRealtimeActivity);
    return () => {
      window.removeEventListener('growvidya:new_activity', handleRealtimeActivity);
    };
  }, [loadActivities]);

  const filteredActivities = useMemo(() => {
    if (!searchTerm.trim()) return activities;
    const q = searchTerm.toLowerCase().trim();
    return activities.filter((act) => {
      const desc = String(
        act.activity_description || act.title || act.description || ''
      ).toLowerCase();
      const dt = String(act.date || '').toLowerCase();
      return desc.includes(q) || dt.includes(q);
    });
  }, [activities, searchTerm]);

  const fullName =
    activeChild?.full_name ||
    `${activeChild?.first_name || ''} ${activeChild?.last_name || ''}`.trim() ||
    'Student';
  const photo = resolveImageUrl(activeChild?.picture);
  const admNo = activeChild?.admission_number || '-';
  const className = activeChild?.class_name || '-';
  const sectionName = activeChild?.section_name || '-';
  const rollNumber = activeChild?.roll_number || '-';

  const formatDate = (dateVal) => {
    if (!dateVal) return '-';
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return dateVal;
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateVal;
    }
  };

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

            <div className="d-flex gap-2 flex-wrap">
              <Button
                variant="outline-primary"
                size="sm"
                onClick={() => loadActivities(true)}
                disabled={loading || refreshing}
                className="fw-semibold d-inline-flex align-items-center"
                title="Refresh Latest Activities"
              >
                {refreshing ? (
                  <Spinner animation="border" size="sm" className="me-1" />
                ) : (
                  <i className="ti ti-refresh me-1"></i>
                )}
                {refreshing ? 'Refreshing...' : 'Refresh Latest'}
              </Button>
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

      {/* Student Activities & Log Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
          <Card.Title as="h5" className="fw-bold text-dark mb-0">
            Student Activities &amp; Log ({filteredActivities.length} Recorded)
          </Card.Title>

          <div style={{ minWidth: '240px' }}>
            <InputGroup>
              <InputGroup.Text className="bg-white">
                <i className="ti ti-search text-muted"></i>
              </InputGroup.Text>
              <Form.Control
                type="text"
                placeholder="Search activities..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </InputGroup>
          </div>
        </Card.Header>

        <Card.Body className="p-4">
          {loading ? (
            <div className="text-center py-5 text-muted">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              <span className="fw-semibold">Loading student activities...</span>
            </div>
          ) : filteredActivities.length === 0 ? (
            <NoData
              title="No Activities Recorded"
              message={
                searchTerm
                  ? 'No activities match your search query.'
                  : 'No extracurricular or behavioral activities have been logged for this student yet.'
              }
              imageHeight={120}
              py={4}
            />
          ) : (
            <ListGroup variant="flush">
              {filteredActivities.map((act) => {
                const activityPhotoUrl = act.activity_image
                  ? resolveImageUrl(act.activity_image)
                  : null;
                const desc =
                  act.activity_description || act.title || act.description || 'Student Activity';
                return (
                  <ListGroup.Item
                    key={act.id}
                    className="p-3 border rounded mb-2 bg-white"
                  >
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                      <div className="d-flex align-items-center">
                        <div
                          className="bg-info-subtle text-info-emphasis rounded-circle me-3 flex-shrink-0 d-inline-flex align-items-center justify-content-center"
                          style={{ width: '42px', height: '42px' }}
                        >
                          <i className="ti ti-star fs-5"></i>
                        </div>
                        <div>
                          <h6 className="fw-bold text-dark mb-1">{desc}</h6>
                          <small className="text-muted">
                            <i className="ti ti-clock me-1"></i>Logged Activity
                          </small>
                        </div>
                      </div>
                      <Badge bg="light" text="dark" className="border px-3 py-2 fw-normal">
                        <i className="ti ti-calendar-event me-1 text-primary"></i>
                        {formatDate(act.date || act.created_at)}
                      </Badge>
                    </div>
                    {activityPhotoUrl && (
                      <div className="mt-3 pt-2 border-top">
                        <img
                          src={activityPhotoUrl}
                          alt={desc}
                          onClick={() =>
                            setPreviewModal({
                              show: true,
                              imageUrl: activityPhotoUrl,
                              title: `${fullName} — Activity Photo`,
                              subtitle: `${formatDate(act.date || act.created_at)} • ${desc}`,
                            })
                          }
                          className="rounded border"
                          style={{
                            maxWidth: '240px',
                            maxHeight: '160px',
                            objectFit: 'cover',
                            cursor: 'pointer',
                          }}
                        />
                      </div>
                    )}
                  </ListGroup.Item>
                );
              })}
            </ListGroup>
          )}
        </Card.Body>
      </Card>

      <ImagePreviewModal
        show={previewModal.show}
        onHide={() => setPreviewModal((prev) => ({ ...prev, show: false }))}
        imageUrl={previewModal.imageUrl}
        title={previewModal.title}
        subtitle={previewModal.subtitle}
      />
    </div>
  );
};

export default ParentActivities;
