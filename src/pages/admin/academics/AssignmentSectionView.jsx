import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Card, Col, Row, Spinner } from 'react-bootstrap';
import { toast } from 'react-toastify';
import {
  fetchClassByIdApi,
  fetchClassesApi,
  fetchSectionsApi,
} from '../../../api/adminAcademic.api';
import NoData from '../../../components/common/NoData';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const AssignmentSectionView = () => {
  const { classId: rawClassId } = useParams();
  const classId = decodeParam(rawClassId);

  const [classInfo, setClassInfo] = useState(null);
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadClassAndSections();
  }, [rawClassId]);

  const loadClassAndSections = async () => {
    try {
      setLoading(true);
      const [clsRes, secRes] = await Promise.all([
        fetchClassByIdApi(classId).catch(() => null),
        fetchSectionsApi().catch(() => ({ data: [] })),
      ]);

      let clsData = clsRes?.data || clsRes;
      if (!clsData) {
        const allClasses = await fetchClassesApi();
        const list = Array.isArray(allClasses?.data) ? allClasses.data : Array.isArray(allClasses) ? allClasses : [];
        clsData = list.find((c) => String(c.id) === String(classId));
      }
      setClassInfo(clsData);

      const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
      const classSections = secList.filter(
        (s) => String(s.class_id) === String(classId) && s.status !== 4
      );
      setSections(classSections);
    } catch (err) {
      toast.error('Failed to load class sections.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Class Assignment</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/academics/assignments">Class Assignment</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                Class Assignment
              </li>
            </ol>
          </nav>
        </div>
        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Link
            to="/admin/academics/assignments"
            className="btn btn-outline-secondary d-flex align-items-center"
          >
            <i className="ti ti-arrow-left me-1"></i> Back to Classes
          </Link>
        </div>
      </div>
      {/* /Page Header */}

      {/* Sections List */}
      <div className="py-2">
        {loading ? (
          <Card className="p-5 text-center shadow-sm">
            <Spinner animation="border" variant="primary" className="mx-auto mb-3" role="status" />
            <p className="text-muted mb-0">Loading class sections...</p>
          </Card>
        ) : (
          <Card className="mb-4 shadow-sm">
            <Card.Header className="bg-white py-3">
              <Card.Title as="h5" className="mb-0 fw-bold d-flex align-items-center">
                <i className="ti ti-school me-2 text-primary fs-5"></i>
                Class : {classInfo?.class_name || classId}
              </Card.Title>
            </Card.Header>

            <Card.Body className="p-4">
              {sections.length === 0 ? (
                <NoData
                  title="No Active Sections Found"
                  message={`No active sections are configured for Class ${classInfo?.class_name || classId}.`}
                  imageHeight={110}
                  py={3}
                  action={
                    <Link to="/admin/academics/sections" className="btn btn-primary btn-sm">
                      <i className="ti ti-plus me-1"></i> Add Section
                    </Link>
                  }
                />
              ) : (
                <Row className="g-3">
                  {sections.map((sec) => (
                    <Col key={sec.id} xl={3} lg={4} md={6}>
                      <Link
                        to={`/admin/academics/assignments/subject/${encodeParam(classId)}/${encodeParam(sec.id)}`}
                        className="text-decoration-none d-block h-100"
                      >
                        <Card className="h-100 text-center border shadow-sm">
                          <Card.Body className="p-4">
                            <div
                              className="mb-3 mx-auto bg-primary-subtle text-primary rounded-circle d-flex align-items-center justify-content-center"
                              style={{ width: '56px', height: '56px' }}
                            >
                              <i className="ti ti-grid-dots fs-4"></i>
                            </div>
                            <h6 className="mb-0 text-dark fw-bold fs-6">
                              {sec.section_name}
                            </h6>
                          </Card.Body>
                        </Card>
                      </Link>
                    </Col>
                  ))}
                </Row>
              )}
            </Card.Body>
          </Card>
        )}
      </div>
    </div>
  );
};

export default AssignmentSectionView;
