import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Button, ButtonGroup, Card, Col, Form, Row, Spinner } from 'react-bootstrap';
import {
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
  fetchTeacherDaysApi,
  fetchTeacherRoutineApi,
} from '../../../api/teacherAcademic.api';
import { toast } from 'react-toastify';
import NoData from '../../../components/common/NoData';
import AppSelect from '../../../components/common/AppSelect';
import { openTimetablePdfInTab } from '../../../pdf/academicAndNoticePdf';

const TeacherRoutine = () => {
  const { teacher } = useSelector((state) => state.teacherAuth);

  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [days, setDays] = useState([]);
  const [selectedClass, setSelectedClass] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [appliedClass, setAppliedClass] = useState('');
  const [appliedSection, setAppliedSection] = useState('');

  const [routines, setRoutines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'calendar'

  const todayDayName = new Date().toLocaleDateString('en-US', { weekday: 'long' });

  const classOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || cls.name || `Class ${cls.id}`,
      })),
    [classes]
  );

  const sectionOptions = useMemo(
    () =>
      sections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || sec.name || `Section ${sec.id}`,
      })),
    [sections]
  );

  const selectedClassOption = useMemo(
    () => classOptions.find((opt) => String(opt.value) === String(selectedClass)) || null,
    [classOptions, selectedClass]
  );

  const selectedSectionOption = useMemo(
    () => sectionOptions.find((opt) => String(opt.value) === String(selectedSection)) || null,
    [sectionOptions, selectedSection]
  );

  // Load Classes & Active Days
  useEffect(() => {
    const loadInitialMeta = async () => {
      try {
        const [clsRes, daysRes] = await Promise.all([
          fetchTeacherClassesApi().catch(() => null),
          fetchTeacherDaysApi().catch(() => null),
        ]);
        const clsData = Array.isArray(clsRes?.data)
          ? clsRes.data
          : Array.isArray(clsRes?.data?.classes)
          ? clsRes.data.classes
          : Array.isArray(clsRes)
          ? clsRes
          : [];
        setClasses(clsData);

        const daysData = Array.isArray(daysRes?.data)
          ? daysRes.data
          : Array.isArray(daysRes?.data?.days)
          ? daysRes.data.days
          : Array.isArray(daysRes)
          ? daysRes
          : [];
        setDays(daysData.filter((d) => Number(d.status) === 1));
      } catch (err) {
        console.error('Failed to load classes or days:', err);
      }
    };
    loadInitialMeta();
  }, []);

  // Load Sections when selectedClass changes (for dropdown options only)
  useEffect(() => {
    if (!selectedClass) {
      setSections([]);
      setSelectedSection('');
      return;
    }
    const loadSections = async () => {
      try {
        const res = await fetchTeacherSectionsApi(selectedClass);
        const data = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.sections)
          ? res.data.sections
          : Array.isArray(res)
          ? res
          : [];
        setSections(data);
      } catch (err) {
        console.error('Failed to load sections:', err);
        setSections([]);
      }
    };
    loadSections();
  }, [selectedClass]);

  // Load Routines from Server
  const loadRoutines = useCallback(
    async (classId, sectionId) => {
      try {
        setLoading(true);
        const params = {};
        if (classId) {
          params.class_id = classId;
          if (sectionId) params.section_id = sectionId;
        }

        const res = await fetchTeacherRoutineApi(params);
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray(res?.data?.routines)
          ? res.data.routines
          : Array.isArray(res)
          ? res
          : [];
        setRoutines(list);
      } catch (err) {
        console.error('Failed to load routines:', err);
        setRoutines([]);
      } finally {
        setLoading(false);
      }
    },
    [teacher]
  );

  // Initial load: Default to personal routine on mount
  useEffect(() => {
    loadRoutines('', '');
  }, [loadRoutines]);

  // Apply Filter only when form is submitted by clicking Apply button
  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setAppliedClass(selectedClass);
    setAppliedSection(selectedSection);
    loadRoutines(selectedClass, selectedSection);
  };

  // Reset filters
  const handleReset = (e) => {
    e.preventDefault();
    setSelectedClass('');
    setSelectedSection('');
    setAppliedClass('');
    setAppliedSection('');
    setSections([]);
    loadRoutines('', '');
  };

  const handleClassChange = (selectedOpt) => {
    const classVal = selectedOpt ? String(selectedOpt.value) : '';
    setSelectedClass(classVal);
    setSelectedSection('');
  };

  // Helper to format time (e.g. 08:00:00 -> 08:00 AM)
  const formatTime = (timeStr) => {
    if (!timeStr) return '';
    if (timeStr.includes('AM') || timeStr.includes('PM')) return timeStr;
    const parts = timeStr.split(':');
    if (parts.length < 2) return timeStr;
    let hour = parseInt(parts[0], 10);
    const min = parts[1];
    const ampm = hour >= 12 ? 'PM' : 'AM';
    hour = hour % 12;
    hour = hour ? hour : 12;
    const formattedHour = hour < 10 ? `0${hour}` : hour;
    return `${formattedHour}:${min} ${ampm}`;
  };

  const formatPeriodTime = (start, end) => {
    if (!start && !end) return 'Time TBA';
    const formattedStart = formatTime(start);
    const formattedEnd = formatTime(end);
    if (formattedStart && formattedEnd) return `${formattedStart} - ${formattedEnd}`;
    return formattedStart || formattedEnd;
  };

  // Group routines by dynamic day from days_master
  const getPeriodsForDay = (dayObj) => {
    const targetName = String(dayObj?.day_name || '').trim().toLowerCase();
    const targetId = Number(dayObj?.id);
    return routines.filter((r) => {
      if (r.day !== undefined && r.day !== null && Number(r.day) === targetId) return true;
      if (r.day_id !== undefined && r.day_id !== null && Number(r.day_id) === targetId) return true;
      if (targetName && r.day_name && String(r.day_name).trim().toLowerCase() === targetName) return true;
      return false;
    });
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Class Routine &amp; Timetable</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/teacher/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Academic</li>
              <li className="breadcrumb-item active" aria-current="page">
                Class Routine
              </li>
            </ol>
          </nav>
        </Col>

        <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
          <Button
            type="button"
            variant="outline-primary"
            className="d-inline-flex align-items-center"
            disabled={loading || routines.length === 0}
            onClick={async () => {
              try {
                await openTimetablePdfInTab({
                  title: 'Teacher Weekly Routine',
                  subtitle: teacher?.full_name || teacher?.name || '',
                  schoolName: teacher?.school_name || 'Growvidya School',
                  routines,
                  days,
                });
              } catch (err) {
                console.error('Teacher timetable PDF error:', err);
                toast.error('Failed to open timetable PDF.');
              }
            }}
          >
            <i className="ti ti-file-type-pdf me-1"></i> Timetable PDF
          </Button>
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => loadRoutines(selectedClass, selectedSection)}
            title="Refresh Schedule"
          >
            <i className="ti ti-refresh"></i>
          </Button>

          {/* View Mode Switcher Buttons */}
          <ButtonGroup role="group" aria-label="Routine View Modes">
            <Button
              type="button"
              variant={viewMode === 'grid' ? 'primary' : 'outline-primary'}
              onClick={() => setViewMode('grid')}
            >
              <i className="ti ti-layout-grid me-1"></i> Timetable Grid
            </Button>
            <Button
              type="button"
              variant={viewMode === 'calendar' ? 'primary' : 'outline-primary'}
              className="d-none"
              onClick={() => setViewMode('calendar')}
            >
              <i className="ti ti-calendar me-1"></i> Interactive Calendar
            </Button>
          </ButtonGroup>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* Filter Card */}
      <Card className="mb-4 shadow-sm border-0">
        <Card.Header className="bg-white border-bottom d-flex align-items-center justify-content-between py-3">
          <Card.Title as="h5" className="mb-0 d-flex align-items-center fw-semibold">
            <i className="ti ti-filter text-primary me-2 fs-5"></i>
            Filter Routine Schedule
          </Card.Title>
          <Badge bg="light" text="dark" className="border">
            Mode: {appliedClass ? 'Class Schedule' : 'My Personal Schedule'}
          </Badge>
        </Card.Header>
        <Card.Body>
          <Form onSubmit={handleFilterSubmit} id="routineFilterForm">
            <Row className="g-3 align-items-end">
              {/* Class Select */}
              <Col md={4}>
                <Form.Group controlId="routine_class_id">
                  <Form.Label className="fw-medium text-dark small">Class</Form.Label>
                  <AppSelect
                    id="routine_class_id"
                    options={classOptions}
                    value={selectedClassOption}
                    onChange={handleClassChange}
                    placeholder="My Personal Routine (Teacher)"
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Section Select */}
              <Col md={4}>
                <Form.Group controlId="routine_section_id">
                  <Form.Label className="fw-medium text-dark small">Section</Form.Label>
                  <AppSelect
                    id="routine_section_id"
                    options={sectionOptions}
                    value={selectedSectionOption}
                    onChange={(opt) => setSelectedSection(opt ? String(opt.value) : '')}
                    placeholder="All Sections"
                    isDisabled={!selectedClass}
                    isClearable
                  />
                </Form.Group>
              </Col>

              {/* Action Buttons */}
              <Col md={4} className="d-flex gap-2">
                <Button type="submit" variant="primary" className="w-100">
                  <i className="ti ti-filter me-1"></i> Apply Filter
                </Button>
                <Button
                  type="button"
                  variant="outline-secondary"
                  onClick={handleReset}
                  className="w-100"
                  title="Reset Filters"
                >
                  <i className="ti ti-rotate me-1"></i> Reset
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>
      {/* /Filter Card */}

      {/* GRID TIMETABLE VIEW CONTAINER */}
      <div id="grid-view-container">
        <Card className="shadow-sm border-0">
          <Card.Header className="bg-white border-bottom py-3 d-flex align-items-center justify-content-between">
            <Card.Title as="h5" className="mb-0 fw-bold text-dark">
              <i className="ti ti-clock text-primary me-2"></i>
              {appliedClass ? 'Weekly Class Routine Schedule' : 'My Weekly Routine Schedule'}
            </Card.Title>
            <span className="small text-muted">Showing all active days</span>
          </Card.Header>
          <Card.Body className="p-3">
            {loading ? (
              <div className="text-center py-5">
                <Spinner animation="border" variant="primary" role="status">
                  <span className="visually-hidden">Loading...</span>
                </Spinner>
                <p className="mt-2 text-muted small">Loading timetable routine...</p>
              </div>
            ) : routines.length === 0 || days.length === 0 ? (
              <NoData
                title="No Routine Scheduled"
                message="No timetable periods have been assigned to your routine."
                imageHeight={120}
                py={4}
              />
            ) : (
              <div className="d-flex flex-nowrap overflow-auto pb-2 gap-3">
                {days.map((day) => {
                  const dayLabel = day.day_name;
                  const isToday =
                    dayLabel && todayDayName.toLowerCase() === String(dayLabel).trim().toLowerCase();
                  const dayPeriods = getPeriodsForDay(day);

                  return (
                    <div
                      key={day.id}
                      className={`d-flex flex-column flex-fill border rounded-3 p-2 bg-light-subtle ${
                        isToday ? 'border-primary shadow-sm' : ''
                      }`}
                      style={{ minWidth: '220px' }}
                    >
                      {/* Day Header */}
                      {isToday ? (
                        <div className="p-2 mb-2 rounded text-center bg-primary text-white">
                          <h6 className="mb-0 fw-bold text-white">
                            {dayLabel}
                            <Badge bg="white" text="primary" className="ms-1">
                              TODAY
                            </Badge>
                          </h6>
                        </div>
                      ) : (
                        <div className="p-2 mb-2 rounded text-center bg-light text-dark fw-bold border">
                          <h6 className="mb-0 fw-bold text-dark">{dayLabel}</h6>
                        </div>
                      )}

                      {/* Periods List */}
                      <div className="d-flex flex-column gap-2">
                        {dayPeriods.length === 0 ? (
                          <Card className="border-0 shadow-sm rounded-3 p-3 bg-white text-center text-muted small">
                            No classes scheduled
                          </Card>
                        ) : (
                          dayPeriods.map((item, idx) => {
                            const periodLabel = item.period_name || `Period ${idx + 1}`;
                            const subjectLabel = item.subject_name || '-';
                            const classLabel = item.class_name || '-';
                            const sectionLabel = item.section_name ? `(${item.section_name})` : '';
                            const timeLabel = formatPeriodTime(item.start_time, item.end_time);

                            return (
                              <Card
                                key={item.id || idx}
                                className="border-0 shadow-sm rounded-3 p-3 bg-white"
                              >
                                <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
                                  <Badge
                                    bg="primary-subtle"
                                    text="primary"
                                    className="fw-semibold px-2 py-1 d-inline-flex align-items-center"
                                  >
                                    <i
                                      className="ti ti-circle-filled me-1"
                                      style={{ fontSize: '0.45rem' }}
                                    ></i>
                                    {periodLabel}
                                  </Badge>
                                </div>

                                <h6 className="fw-bold text-dark mb-1">
                                  {subjectLabel}
                                </h6>

                                <div className="small text-muted mb-1">
                                  <i className="ti ti-school me-1 text-secondary"></i>
                                  <strong>Class:</strong> {classLabel} {sectionLabel}
                                </div>

                                {appliedClass && item.teacher_name && (
                                  <div className="small text-muted mb-1">
                                    <i className="ti ti-user me-1 text-secondary"></i>
                                    <strong>Teacher:</strong> {item.teacher_name}
                                  </div>
                                )}

                                <div className="small text-primary fw-medium bg-light p-2 rounded text-center mt-1">
                                  <i className="ti ti-clock me-1"></i>
                                  {timeLabel}
                                </div>
                              </Card>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card.Body>
        </Card>
      </div>
      {/* /GRID TIMETABLE VIEW CONTAINER */}
    </div>
  );
};

export default TeacherRoutine;
