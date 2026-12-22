import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  getReligionsApi,
  createReligionApi,
  updateReligionApi,
  deleteReligionApi,
  getMotherTonguesApi,
  createMotherTongueApi,
  updateMotherTongueApi,
  deleteMotherTongueApi,
  getGendersApi,
  getCategoriesApi,
  createCategoryApi,
  updateCategoryApi,
  deleteCategoryApi,
} from '../../../api/adminMiscSetting.api';
import AppSelect from '../../../components/common/AppSelect';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import NoData from '../../../components/common/NoData';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const MiscManagement = () => {
  // ==================== RELIGION STATE ====================
  const [religions, setReligions] = useState([]);
  const [religionTotal, setReligionTotal] = useState(0);
  const [religionPage, setReligionPage] = useState(1);
  const [religionLimit, setReligionLimit] = useState(10);
  const [religionSearch, setReligionSearch] = useState('');
  const [religionLoading, setReligionLoading] = useState(false);

  // Religion Modal
  const [showReligionModal, setShowReligionModal] = useState(false);
  const [religionEditItem, setReligionEditItem] = useState(null);
  const [religionFormData, setReligionFormData] = useState({ religion: '', sort_order: 1, status: 1 });
  const [submittingReligion, setSubmittingReligion] = useState(false);

  // ==================== MOTHER TONGUE STATE ====================
  const [motherTongues, setMotherTongues] = useState([]);
  const [tongueTotal, setTongueTotal] = useState(0);
  const [tonguePage, setTonguePage] = useState(1);
  const [tongueLimit, setTongueLimit] = useState(10);
  const [tongueSearch, setTongueSearch] = useState('');
  const [tongueLoading, setTongueLoading] = useState(false);

  // Mother Tongue Modal
  const [showTongueModal, setShowTongueModal] = useState(false);
  const [tongueEditItem, setTongueEditItem] = useState(null);
  const [tongueFormData, setTongueFormData] = useState({ mother_tongue: '', sort_order: 1, status: 1 });
  const [submittingTongue, setSubmittingTongue] = useState(false);

  // ==================== GENDER STATE ====================
  const [genders, setGenders] = useState([]);
  const [genderTotal, setGenderTotal] = useState(0);
  const [genderPage, setGenderPage] = useState(1);
  const [genderLimit, setGenderLimit] = useState(10);
  const [genderSearch, setGenderSearch] = useState('');
  const [genderLoading, setGenderLoading] = useState(false);

  // ==================== CATEGORY STATE ====================
  const [categories, setCategories] = useState([]);
  const [categoryTotal, setCategoryTotal] = useState(0);
  const [categoryPage, setCategoryPage] = useState(1);
  const [categoryLimit, setCategoryLimit] = useState(10);
  const [categorySearch, setCategorySearch] = useState('');
  const [categoryLoading, setCategoryLoading] = useState(false);

  // Category Modal
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [categoryEditItem, setCategoryEditItem] = useState(null);
  const [categoryFormData, setCategoryFormData] = useState({ category: '', sort_order: 1, status: 1 });
  const [submittingCategory, setSubmittingCategory] = useState(false);

  // ==================== DELETE CONFIRMATION MODAL ====================
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState({ type: '', id: null, name: '' });
  const [deleting, setDeleting] = useState(false);

  // ==================== FETCH HANDLERS ====================

  const fetchReligions = async () => {
    try {
      setReligionLoading(true);
      const res = await getReligionsApi({
        page: religionPage,
        limit: religionLimit,
        search: religionSearch,
      });
      if (res && res.data) {
        const filteredReligions = (res.data.religions || []).filter(
          (item) => Number(item.status) !== 4
        );
        setReligions(filteredReligions);
        setReligionTotal(res.data.pagination?.total || 0);
      }
    } catch (err) {
      console.error('Error fetching religions:', err);
    } finally {
      setReligionLoading(false);
    }
  };

  const fetchMotherTongues = async () => {
    try {
      setTongueLoading(true);
      const res = await getMotherTonguesApi({
        page: tonguePage,
        limit: tongueLimit,
        search: tongueSearch,
      });
      if (res && res.data) {
        const filteredTongues = (res.data.motherTongues || []).filter(
          (item) => Number(item.status) !== 4
        );
        setMotherTongues(filteredTongues);
        setTongueTotal(res.data.pagination?.total || 0);
      }
    } catch (err) {
      console.error('Error fetching mother tongues:', err);
    } finally {
      setTongueLoading(false);
    }
  };

  const fetchGenders = async () => {
    try {
      setGenderLoading(true);
      const res = await getGendersApi({
        page: genderPage,
        limit: genderLimit,
        search: genderSearch,
      });
      if (res && res.data) {
        setGenders(res.data.genders || []);
        setGenderTotal(res.data.pagination?.total || 0);
      }
    } catch (err) {
      console.error('Error fetching genders:', err);
    } finally {
      setGenderLoading(false);
    }
  };

  const fetchCategories = async () => {
    try {
      setCategoryLoading(true);
      const res = await getCategoriesApi({
        page: categoryPage,
        limit: categoryLimit,
        search: categorySearch,
      });
      if (res && res.data) {
        const filteredCategories = (res.data.categories || []).filter(
          (item) => Number(item.status) !== 4
        );
        setCategories(filteredCategories);
        setCategoryTotal(res.data.pagination?.total || 0);
      }
    } catch (err) {
      console.error('Error fetching categories:', err);
    } finally {
      setCategoryLoading(false);
    }
  };

  useEffect(() => {
    fetchReligions();
  }, [religionPage, religionLimit, religionSearch]);

  useEffect(() => {
    fetchMotherTongues();
  }, [tonguePage, tongueLimit, tongueSearch]);

  useEffect(() => {
    fetchGenders();
  }, [genderPage, genderLimit, genderSearch]);

  useEffect(() => {
    fetchCategories();
  }, [categoryPage, categoryLimit, categorySearch]);

  // ==================== RELIGION CRUD ====================

  const handleOpenAddReligion = () => {
    setReligionEditItem(null);
    setReligionFormData({ religion: '', sort_order: (religions.length + 1) || 1, status: 1 });
    setShowReligionModal(true);
  };

  const handleEditReligion = (item) => {
    setReligionEditItem(item);
    setReligionFormData({
      religion: item.religion,
      sort_order: item.sort_order || 1,
      status: Number(item.status) === 1 ? 1 : 2,
    });
    setShowReligionModal(true);
  };

  const handleSaveReligion = async (e) => {
    e.preventDefault();
    if (!religionFormData.religion.trim()) {
      toast.error('Please enter religion name.');
      return;
    }
    try {
      setSubmittingReligion(true);
      if (religionEditItem) {
        await updateReligionApi(religionEditItem.id, religionFormData);
        toast.success('Religion updated successfully.');
      } else {
        await createReligionApi(religionFormData);
        toast.success('Religion added successfully.');
      }
      setShowReligionModal(false);
      fetchReligions();
    } catch (err) {
      console.error('Error saving religion:', err);
      toast.error(err.response?.data?.message || 'Failed to save religion.');
    } finally {
      setSubmittingReligion(false);
    }
  };

  // ==================== MOTHER TONGUE CRUD ====================

  const handleOpenAddTongue = () => {
    setTongueEditItem(null);
    setTongueFormData({ mother_tongue: '', sort_order: (motherTongues.length + 1) || 1, status: 1 });
    setShowTongueModal(true);
  };

  const handleEditTongue = (item) => {
    setTongueEditItem(item);
    setTongueFormData({
      mother_tongue: item.mother_tongue,
      sort_order: item.sort_order || 1,
      status: Number(item.status) === 1 ? 1 : 2,
    });
    setShowTongueModal(true);
  };

  const handleSaveTongue = async (e) => {
    e.preventDefault();
    if (!tongueFormData.mother_tongue.trim()) {
      toast.error('Please enter mother tongue name.');
      return;
    }
    try {
      setSubmittingTongue(true);
      if (tongueEditItem) {
        await updateMotherTongueApi(tongueEditItem.id, tongueFormData);
        toast.success('Mother tongue updated successfully.');
      } else {
        await createMotherTongueApi(tongueFormData);
        toast.success('Mother tongue added successfully.');
      }
      setShowTongueModal(false);
      fetchMotherTongues();
    } catch (err) {
      console.error('Error saving mother tongue:', err);
      toast.error(err.response?.data?.message || 'Failed to save mother tongue.');
    } finally {
      setSubmittingTongue(false);
    }
  };

  // ==================== CATEGORY CRUD ====================

  const handleOpenAddCategory = () => {
    setCategoryEditItem(null);
    setCategoryFormData({ category: '', sort_order: (categories.length + 1) || 1, status: 1 });
    setShowCategoryModal(true);
  };

  const handleEditCategory = (item) => {
    setCategoryEditItem(item);
    setCategoryFormData({
      category: item.category,
      sort_order: item.sort_order || 1,
      status: Number(item.status) === 1 ? 1 : 2,
    });
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!categoryFormData.category.trim()) {
      toast.error('Please enter category name.');
      return;
    }
    try {
      setSubmittingCategory(true);
      if (categoryEditItem) {
        await updateCategoryApi(categoryEditItem.id, categoryFormData);
        toast.success('Category updated successfully.');
      } else {
        await createCategoryApi(categoryFormData);
        toast.success('Category added successfully.');
      }
      setShowCategoryModal(false);
      fetchCategories();
    } catch (err) {
      console.error('Error saving category:', err);
      toast.error(err.response?.data?.message || 'Failed to save category.');
    } finally {
      setSubmittingCategory(false);
    }
  };

  // ==================== DELETE ACTION ====================

  const confirmDelete = (type, item) => {
    setDeleteTarget({
      type,
      id: item.id,
      name: item.religion || item.mother_tongue || item.category || 'this item',
    });
    setShowDeleteModal(true);
  };

  const handleExecuteDelete = async () => {
    if (!deleteTarget.id) return;
    try {
      setDeleting(true);
      if (deleteTarget.type === 'religion') {
        await deleteReligionApi(deleteTarget.id);
        toast.success('Religion deleted successfully.');
        fetchReligions();
      } else if (deleteTarget.type === 'mother_tongue') {
        await deleteMotherTongueApi(deleteTarget.id);
        toast.success('Mother tongue deleted successfully.');
        fetchMotherTongues();
      } else if (deleteTarget.type === 'category') {
        await deleteCategoryApi(deleteTarget.id);
        toast.success('Category deleted successfully.');
        fetchCategories();
      }
      setShowDeleteModal(false);
    } catch (err) {
      console.error('Error deleting item:', err);
      toast.error(err.response?.data?.message || 'Failed to delete item.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Misc Management</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item text-muted">Settings</li>
              <li className="breadcrumb-item active" aria-current="page">
                Misc Management
              </li>
            </ol>
          </nav>
        </Col>
      </Row>
      {/* /Page Header */}

      {/* ROW 1: RELIGION & MOTHER TONGUE */}
      <Row className="g-4 mb-4">
        {/* RELIGION CARD */}
        <Col lg={6}>
          <Card className="h-100 shadow-sm border-0">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Religion
              </Card.Title>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <InputGroup className="datatable-search-input-compact">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="search"
                    placeholder="Search..."
                    value={religionSearch}
                    onChange={(e) => {
                      setReligionSearch(e.target.value);
                      setReligionPage(1);
                    }}
                  />
                </InputGroup>
                <Button
                  type="button"
                  variant="primary"
                  className="d-inline-flex align-items-center"
                  onClick={handleOpenAddReligion}
                >
                  <i className="ti ti-plus me-1"></i>Add
                </Button>
              </div>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0" id="religionTable">
                <thead className="table-light">
                  <tr>
                    <th className="text-center text-nowrap" style={{ width: '14%' }}>Sl No.</th>
                    <th className="text-center text-nowrap" style={{ width: '36%' }}>Religion</th>
                    <th className="text-center text-nowrap" style={{ width: '18%' }}>Sort Order</th>
                    <th className="text-center text-nowrap" style={{ width: '16%' }}>Status</th>
                    <th className="text-center text-nowrap" style={{ width: '16%' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {religionLoading ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />Loading religions...
                      </td>
                    </tr>
                  ) : religions.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4">
                        <NoData title="No Religions Found" message="No religion records found." imageHeight={80} py={2} />
                      </td>
                    </tr>
                  ) : (
                    religions.map((item, idx) => (
                      <tr key={item.id} id={`religionTableRow_${item.id}`}>
                        <td className="text-center text-nowrap">{(religionPage - 1) * religionLimit + idx + 1}</td>
                        <td className="text-center fw-medium text-dark" id={`religion_${item.id}`}>{item.religion}</td>
                        <td className="text-center text-nowrap" id={`sort_order_${item.id}`}>{item.sort_order}</td>
                        <td className="text-center text-nowrap" id={`status_${item.id}`}>
                          {Number(item.status) === 1 ? (
                            <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                              Active
                            </Badge>
                          ) : (
                            <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle">
                              Inactive
                            </Badge>
                          )}
                        </td>
                        <td className="text-center text-nowrap">
                          <TableActionMenu
                            items={[
                              {
                                label: 'Edit',
                                icon: 'ti ti-edit-circle text-primary',
                                onClick: () => handleEditReligion(item),
                              },
                              {
                                label: 'Delete',
                                icon: 'ti ti-trash-x',
                                variant: 'danger',
                                onClick: () => confirmDelete('religion', item),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={religionPage}
              limit={religionLimit}
              total={religionTotal}
              totalPages={Math.ceil(religionTotal / religionLimit) || 1}
              onPageChange={setReligionPage}
              onLimitChange={(val) => {
                setReligionLimit(val);
                setReligionPage(1);
              }}
              itemLabel="entries"
              loading={religionLoading}
            />
          </Card>
        </Col>

        {/* MOTHER TONGUE CARD */}
        <Col lg={6}>
          <Card className="h-100 shadow-sm border-0">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Mother Tongue
              </Card.Title>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <InputGroup className="datatable-search-input-compact">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="search"
                    placeholder="Search..."
                    value={tongueSearch}
                    onChange={(e) => {
                      setTongueSearch(e.target.value);
                      setTonguePage(1);
                    }}
                  />
                </InputGroup>
                <Button
                  type="button"
                  variant="primary"
                  className="d-inline-flex align-items-center"
                  onClick={handleOpenAddTongue}
                >
                  <i className="ti ti-plus me-1"></i>Add
                </Button>
              </div>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0" id="motherTongueTable">
                <thead className="table-light">
                  <tr>
                    <th className="text-center text-nowrap" style={{ width: '14%' }}>Sl No.</th>
                    <th className="text-center text-nowrap" style={{ width: '36%' }}>Mother Tongue</th>
                    <th className="text-center text-nowrap" style={{ width: '18%' }}>Sort Order</th>
                    <th className="text-center text-nowrap" style={{ width: '16%' }}>Status</th>
                    <th className="text-center text-nowrap" style={{ width: '16%' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {tongueLoading ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />Loading mother tongues...
                      </td>
                    </tr>
                  ) : motherTongues.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4">
                        <NoData title="No Mother Tongues Found" message="No mother tongue records found." imageHeight={80} py={2} />
                      </td>
                    </tr>
                  ) : (
                    motherTongues.map((item, idx) => (
                      <tr key={item.id} id={`motherTongueTablerow_${item.id}`}>
                        <td className="text-center text-nowrap">{(tonguePage - 1) * tongueLimit + idx + 1}</td>
                        <td className="text-center fw-medium text-dark" id={`mother_tongue_${item.id}`}>{item.mother_tongue}</td>
                        <td className="text-center text-nowrap" id={`sort_order_tongue_${item.id}`}>{item.sort_order}</td>
                        <td className="text-center text-nowrap" id={`status_tongue_${item.id}`}>
                          {Number(item.status) === 1 ? (
                            <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                              Active
                            </Badge>
                          ) : (
                            <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle">
                              Inactive
                            </Badge>
                          )}
                        </td>
                        <td className="text-center text-nowrap">
                          <TableActionMenu
                            items={[
                              {
                                label: 'Edit',
                                icon: 'ti ti-edit-circle text-primary',
                                onClick: () => handleEditTongue(item),
                              },
                              {
                                label: 'Delete',
                                icon: 'ti ti-trash-x',
                                variant: 'danger',
                                onClick: () => confirmDelete('mother_tongue', item),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={tonguePage}
              limit={tongueLimit}
              total={tongueTotal}
              totalPages={Math.ceil(tongueTotal / tongueLimit) || 1}
              onPageChange={setTonguePage}
              onLimitChange={(val) => {
                setTongueLimit(val);
                setTonguePage(1);
              }}
              itemLabel="entries"
              loading={tongueLoading}
            />
          </Card>
        </Col>
      </Row>

      {/* ROW 2: GENDER & CATEGORY */}
      <Row className="g-4">
        {/* GENDER CARD */}
        <Col lg={6}>
          <Card className="h-100 shadow-sm border-0">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Gender
              </Card.Title>
              <InputGroup className="datatable-search-input-compact">
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search..."
                  value={genderSearch}
                  onChange={(e) => {
                    setGenderSearch(e.target.value);
                    setGenderPage(1);
                  }}
                />
              </InputGroup>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0" id="genderTable">
                <thead className="table-light">
                  <tr>
                    <th className="text-center text-nowrap" style={{ width: '30%' }}>Sl No.</th>
                    <th className="text-center text-nowrap" style={{ width: '70%' }}>Gender</th>
                  </tr>
                </thead>
                <tbody>
                  {genderLoading ? (
                    <tr>
                      <td colSpan="2" className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />Loading genders...
                      </td>
                    </tr>
                  ) : genders.length === 0 ? (
                    <tr>
                      <td colSpan="2" className="text-center py-4">
                        <NoData title="No Genders Found" message="No gender records found." imageHeight={80} py={2} />
                      </td>
                    </tr>
                  ) : (
                    genders.map((item, idx) => (
                      <tr key={item.id}>
                        <td className="text-center text-nowrap">{(genderPage - 1) * genderLimit + idx + 1}</td>
                        <td className="text-center fw-medium text-dark">{item.gender}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={genderPage}
              limit={genderLimit}
              total={genderTotal}
              totalPages={Math.ceil(genderTotal / genderLimit) || 1}
              onPageChange={setGenderPage}
              onLimitChange={(val) => {
                setGenderLimit(val);
                setGenderPage(1);
              }}
              itemLabel="entries"
              loading={genderLoading}
            />
          </Card>
        </Col>

        {/* CATEGORY CARD */}
        <Col lg={6}>
          <Card className="h-100 shadow-sm border-0">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2 py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Category
              </Card.Title>
              <div className="d-flex align-items-center gap-2 flex-wrap">
                <InputGroup className="datatable-search-input-compact">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="search"
                    placeholder="Search..."
                    value={categorySearch}
                    onChange={(e) => {
                      setCategorySearch(e.target.value);
                      setCategoryPage(1);
                    }}
                  />
                </InputGroup>
                <Button
                  type="button"
                  variant="primary"
                  className="d-inline-flex align-items-center"
                  onClick={handleOpenAddCategory}
                >
                  <i className="ti ti-plus me-1"></i>Add
                </Button>
              </div>
            </Card.Header>

            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0" id="categoryTable">
                <thead className="table-light">
                  <tr>
                    <th className="text-center text-nowrap" style={{ width: '14%' }}>Sl No.</th>
                    <th className="text-center text-nowrap" style={{ width: '36%' }}>Category</th>
                    <th className="text-center text-nowrap" style={{ width: '18%' }}>Sort Order</th>
                    <th className="text-center text-nowrap" style={{ width: '16%' }}>Status</th>
                    <th className="text-center text-nowrap" style={{ width: '16%' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryLoading ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />Loading categories...
                      </td>
                    </tr>
                  ) : categories.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4">
                        <NoData title="No Categories Found" message="No category records found." imageHeight={80} py={2} />
                      </td>
                    </tr>
                  ) : (
                    categories.map((item, idx) => (
                      <tr key={item.id} id={`categoryTableRow_${item.id}`}>
                        <td className="text-center text-nowrap">{(categoryPage - 1) * categoryLimit + idx + 1}</td>
                        <td className="text-center fw-medium text-dark" id={`category_${item.id}`}>{item.category}</td>
                        <td className="text-center text-nowrap" id={`sort_order_cat_${item.id}`}>{item.sort_order}</td>
                        <td className="text-center text-nowrap" id={`status_cat_${item.id}`}>
                          {Number(item.status) === 1 ? (
                            <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                              Active
                            </Badge>
                          ) : (
                            <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle">
                              Inactive
                            </Badge>
                          )}
                        </td>
                        <td className="text-center text-nowrap">
                          <TableActionMenu
                            items={[
                              {
                                label: 'Edit',
                                icon: 'ti ti-edit-circle text-primary',
                                onClick: () => handleEditCategory(item),
                              },
                              {
                                label: 'Delete',
                                icon: 'ti ti-trash-x',
                                variant: 'danger',
                                onClick: () => confirmDelete('category', item),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>

            <TablePaginationFooter
              page={categoryPage}
              limit={categoryLimit}
              total={categoryTotal}
              totalPages={Math.ceil(categoryTotal / categoryLimit) || 1}
              onPageChange={setCategoryPage}
              onLimitChange={(val) => {
                setCategoryLimit(val);
                setCategoryPage(1);
              }}
              itemLabel="entries"
              loading={categoryLoading}
            />
          </Card>
        </Col>
      </Row>

      {/* ==================== RELIGION MODAL ==================== */}
      <Modal show={showReligionModal} onHide={() => setShowReligionModal(false)} centered>
        <Form onSubmit={handleSaveReligion}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold text-dark">
              {religionEditItem ? 'Edit Religion' : 'Add Religion'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="religionNameInput">
              <Form.Label className="text-dark fw-medium small">
                Religion Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Hinduism, Islam, Christianity"
                value={religionFormData.religion}
                onChange={(e) => setReligionFormData({ ...religionFormData, religion: e.target.value })}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="religionSortOrder">
              <Form.Label className="text-dark fw-medium small">Sort Order</Form.Label>
              <Form.Control
                type="number"
                min="1"
                value={religionFormData.sort_order}
                onChange={(e) => setReligionFormData({ ...religionFormData, sort_order: Number(e.target.value) })}
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="religionStatus">
              <Form.Label className="text-dark fw-medium small">Status</Form.Label>
              <AppSelect
                inputId="religionStatus"
                options={STATUS_OPTIONS}
                value={
                  STATUS_OPTIONS.find((o) => Number(o.value) === Number(religionFormData.status)) ||
                  STATUS_OPTIONS[0]
                }
                onChange={(opt) =>
                  setReligionFormData({ ...religionFormData, status: opt ? Number(opt.value) : 1 })
                }
                isClearable={false}
                isSearchable={false}
                isDisabled={submittingReligion}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button type="button" variant="outline-secondary" size="sm" onClick={() => setShowReligionModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submittingReligion}>
              {submittingReligion ? 'Saving...' : religionEditItem ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ==================== MOTHER TONGUE MODAL ==================== */}
      <Modal show={showTongueModal} onHide={() => setShowTongueModal(false)} centered>
        <Form onSubmit={handleSaveTongue}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold text-dark">
              {tongueEditItem ? 'Edit Mother Tongue' : 'Add Mother Tongue'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="tongueNameInput">
              <Form.Label className="text-dark fw-medium small">
                Mother Tongue Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. Bengali, English, Hindi"
                value={tongueFormData.mother_tongue}
                onChange={(e) => setTongueFormData({ ...tongueFormData, mother_tongue: e.target.value })}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="tongueSortOrder">
              <Form.Label className="text-dark fw-medium small">Sort Order</Form.Label>
              <Form.Control
                type="number"
                min="1"
                value={tongueFormData.sort_order}
                onChange={(e) => setTongueFormData({ ...tongueFormData, sort_order: Number(e.target.value) })}
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="tongueStatus">
              <Form.Label className="text-dark fw-medium small">Status</Form.Label>
              <AppSelect
                inputId="tongueStatus"
                options={STATUS_OPTIONS}
                value={
                  STATUS_OPTIONS.find((o) => Number(o.value) === Number(tongueFormData.status)) ||
                  STATUS_OPTIONS[0]
                }
                onChange={(opt) =>
                  setTongueFormData({ ...tongueFormData, status: opt ? Number(opt.value) : 1 })
                }
                isClearable={false}
                isSearchable={false}
                isDisabled={submittingTongue}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button type="button" variant="outline-secondary" size="sm" onClick={() => setShowTongueModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submittingTongue}>
              {submittingTongue ? 'Saving...' : tongueEditItem ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ==================== CATEGORY MODAL ==================== */}
      <Modal show={showCategoryModal} onHide={() => setShowCategoryModal(false)} centered>
        <Form onSubmit={handleSaveCategory}>
          <Modal.Header closeButton>
            <Modal.Title as="h5" className="fw-bold text-dark">
              {categoryEditItem ? 'Edit Category' : 'Add Category'}
            </Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form.Group className="mb-3" controlId="categoryNameInput">
              <Form.Label className="text-dark fw-medium small">
                Category Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. General, SC, ST, OBC"
                value={categoryFormData.category}
                onChange={(e) => setCategoryFormData({ ...categoryFormData, category: e.target.value })}
                required
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="categorySortOrder">
              <Form.Label className="text-dark fw-medium small">Sort Order</Form.Label>
              <Form.Control
                type="number"
                min="1"
                value={categoryFormData.sort_order}
                onChange={(e) => setCategoryFormData({ ...categoryFormData, sort_order: Number(e.target.value) })}
              />
            </Form.Group>
            <Form.Group className="mb-3" controlId="categoryStatus">
              <Form.Label className="text-dark fw-medium small">Status</Form.Label>
              <AppSelect
                inputId="categoryStatus"
                options={STATUS_OPTIONS}
                value={
                  STATUS_OPTIONS.find((o) => Number(o.value) === Number(categoryFormData.status)) ||
                  STATUS_OPTIONS[0]
                }
                onChange={(opt) =>
                  setCategoryFormData({ ...categoryFormData, status: opt ? Number(opt.value) : 1 })
                }
                isClearable={false}
                isSearchable={false}
                isDisabled={submittingCategory}
              />
            </Form.Group>
          </Modal.Body>
          <Modal.Footer>
            <Button type="button" variant="outline-secondary" size="sm" onClick={() => setShowCategoryModal(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submittingCategory}>
              {submittingCategory ? 'Saving...' : categoryEditItem ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* ==================== DELETE CONFIRMATION MODAL ==================== */}
      <Modal show={showDeleteModal} onHide={() => setShowDeleteModal(false)} centered size="sm">
        <Modal.Body className="text-center py-4">
          <i className="ti ti-alert-triangle text-danger fs-1 d-block mb-3"></i>
          <h5 className="text-dark fw-bold mb-2">Delete Confirmation</h5>
          <p className="text-muted small mb-4">
            Are you sure you want to delete <strong className="text-dark">{deleteTarget.name}</strong>? This action cannot be undone.
          </p>
          <div className="d-flex justify-content-center gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              size="sm"
              className="px-3"
              onClick={() => setShowDeleteModal(false)}
              disabled={deleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              size="sm"
              className="px-3"
              onClick={handleExecuteDelete}
              disabled={deleting}
            >
              {deleting ? 'Deleting...' : 'Delete'}
            </Button>
          </div>
        </Modal.Body>
      </Modal>
    </div>
  );
};

export default MiscManagement;
