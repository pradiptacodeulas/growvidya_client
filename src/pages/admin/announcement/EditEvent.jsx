import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Breadcrumb, Button, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchEventByIdApi,
  createEventApi,
  updateEventApi,
} from '../../../api/adminAnnouncement.api';
import RichTextEditor from '../../../components/common/RichTextEditor';
import DateRangePicker from '../../../components/common/DateRangePicker';
import { clearRichTextDraft } from '../../../utils/richText.util';
import { decodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';

const EVENT_DRAFT_KEY = 'growvidya_draft_event';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

// Timezone-safe local Date parser & formatter (prevents UTC -1 day shift)
const parseLocalDate = (raw) => {
  if (!raw) return null;
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return new Date(raw.getFullYear(), raw.getMonth(), raw.getDate());
  }
  const str = String(raw).trim();
  const ymdMatch = str.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (ymdMatch) {
    return new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]));
  }
  const dmyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    return new Date(Number(dmyMatch[3]), Number(dmyMatch[2]) - 1, Number(dmyMatch[1]));
  }
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

const toLocalYmd = (raw) => {
  const d = parseLocalDate(raw);
  if (!d) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateSlash = (raw) => {
  const d = parseLocalDate(raw);
  if (!d) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const getTodayDateRange = () => {
  const todayStr = formatDateSlash(new Date());
  return `${todayStr} - ${todayStr}`;
};

const EditEvent = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);

  const todayYmd = toLocalYmd(new Date());

  const [formData, setFormData] = useState({
    title: '',
    daterange: getTodayDateRange(),
    from_date: todayYmd,
    to_date: todayYmd,
    details: '',
    status: 1,
  });

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isEdit) {
      const loadEvent = async () => {
        try {
          setLoading(true);
          const res = await fetchEventByIdApi(id);
          const ev = res?.data || res;
          if (ev) {
            const fromYmd = ev.from_ymd || toLocalYmd(ev.from_date);
            const toYmd = ev.to_ymd || toLocalYmd(ev.to_date) || fromYmd;
            const range =
              fromYmd && toYmd
                ? `${formatDateSlash(fromYmd)} - ${formatDateSlash(toYmd)}`
                : getTodayDateRange();

            setFormData({
              title: ev.title || '',
              daterange: range,
              from_date: fromYmd || todayYmd,
              to_date: toYmd || fromYmd || todayYmd,
              details: ev.details || '',
              status: Number(ev.status) === 2 || Number(ev.status) === 0 ? 2 : 1,
            });
          }
        } catch (err) {
          console.error('Error fetching event:', err);
          toast.error('Failed to load event details.');
        } finally {
          setLoading(false);
        }
      };
      loadEvent();
    }
  }, [id, isEdit, todayYmd]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'status' ? Number(value) : value,
    }));
  };

  const handleDateRangeChange = ({ startDateFormatted, endDateFormatted, rangeFormatted }) => {
    setFormData((prev) => ({
      ...prev,
      daterange: rangeFormatted,
      from_date: startDateFormatted,
      to_date: endDateFormatted || startDateFormatted,
    }));
  };

  const handleDetailsChange = (html) => {
    setFormData((prev) => ({ ...prev, details: html }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Please enter an event title.');
      return;
    }
    if (!formData.from_date) {
      toast.error('Please select an event date or date range.');
      return;
    }

    try {
      setSubmitting(true);
      const payload = {
        title: formData.title.trim(),
        daterange: formData.daterange.trim(),
        from_date: formData.from_date,
        to_date: formData.to_date || formData.from_date,
        details: formData.details,
        status: Number(formData.status) === 2 ? 2 : 1,
      };

      if (isEdit) {
        await updateEventApi(id, payload);
        toast.success('Event updated successfully.');
      } else {
        await createEventApi(payload);
        clearRichTextDraft(EVENT_DRAFT_KEY);
        toast.success('Event added successfully.');
      }
      navigate('/admin/announcement/event');
    } catch (err) {
      console.error('Error saving event:', err);
      toast.error(err?.response?.data?.message || 'Failed to save event.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="content">
        <Card className="shadow-sm border-0">
          <Card.Body className="text-center py-5">
            <Spinner animation="border" size="sm" variant="primary" className="me-2" />
            <span className="text-muted">Loading event details...</span>
          </Card.Body>
        </Card>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Event' : 'Add Event'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/announcement/event' }}>
              Events
            </Breadcrumb.Item>
            <Breadcrumb.Item active>{isEdit ? 'Edit Event' : 'Add Event'}</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Row>
        <Col xs={12}>
          <Form onSubmit={handleSubmit}>
            <Card className="shadow-sm">
              <Card.Header className="bg-white border-bottom">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Event Information
                </Card.Title>
              </Card.Header>
              <Card.Body className="p-4">
                <Row className="g-3">
                  {/* Title */}
                  <Col md={5}>
                    <Form.Group controlId="title">
                      <Form.Label className="fw-semibold">
                        Event Title <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="text"
                        name="title"
                        required
                        placeholder="e.g. Annual Sports Meet 2026"
                        value={formData.title}
                        onChange={handleChange}
                      />
                    </Form.Group>
                  </Col>

                  {/* Dual Date Range Selection */}
                  <Col md={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">
                        Event Date / Range <span className="text-danger">*</span>
                      </Form.Label>
                      <DateRangePicker
                        value={formData.daterange}
                        startDate={formData.from_date}
                        endDate={formData.to_date}
                        onChange={handleDateRangeChange}
                        required
                        placeholder="DD/MM/YYYY - DD/MM/YYYY"
                      />
                    </Form.Group>
                  </Col>

                  {/* Status */}
                  <Col md={3}>
                    <Form.Group controlId="eventStatus">
                      <Form.Label className="fw-semibold">Status</Form.Label>
                      <AppSelect
                        id="eventStatus"
                        name="status"
                        options={STATUS_OPTIONS}
                        value={
                          STATUS_OPTIONS.find((opt) => opt.value === Number(formData.status)) ||
                          STATUS_OPTIONS[0]
                        }
                        onChange={(opt) =>
                          handleChange({
                            target: { name: 'status', value: opt ? opt.value : 1 },
                          })
                        }
                        isSearchable={false}
                        isClearable={false}
                        isDisabled={submitting}
                      />
                    </Form.Group>
                  </Col>

                  {/* Details with Rich Text Editor */}
                  <Col xs={12}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Details</Form.Label>
                      <RichTextEditor
                        value={formData.details}
                        onChange={handleDetailsChange}
                        placeholder="Write detailed event information, schedule, guidelines, etc..."
                        disabled={submitting}
                        draftKey={!isEdit ? EVENT_DRAFT_KEY : null}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </Card.Body>

              {/* Form Footer Action Buttons */}
              <Card.Footer className="bg-white border-top d-flex justify-content-end gap-2 py-3 px-4">
                <Button
                  type="button"
                  variant="outline-secondary"
                  className="px-4"
                  onClick={() => navigate('/admin/announcement/event')}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  className="px-4 d-inline-flex align-items-center"
                  disabled={submitting}
                >
                  {submitting ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Saving...
                    </>
                  ) : (
                    'Submit'
                  )}
                </Button>
              </Card.Footer>
            </Card>
          </Form>
        </Col>
      </Row>
    </div>
  );
};

export default EditEvent;
