import React, { useState, useEffect, useRef } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import { Alert, Badge, Button, Card, Col, Dropdown, Form, InputGroup, Row, Spinner, Table } from 'react-bootstrap';
import adminPermissionApi from '../../../api/adminPermission.api';
import { decodeParam } from '../../../utils/idHelper';
import NoData from '../../../components/common/NoData';

const RolePermissionForm = () => {
  const { id: rawRoleId } = useParams();
  const roleId = decodeParam(rawRoleId);
  const navigate = useNavigate();
  const isEditing = Boolean(roleId);
  const user = useSelector((state) => state.auth?.user);
  const isSuperAdmin = Boolean(
    user?.isSuperAdmin || Number(user?.adminType ?? user?.admin_type) === 1
  );

  const [roleName, setRoleName] = useState('');
  const [isSystemRole, setIsSystemRole] = useState(false);
  const isReadOnlyRole = isSystemRole || !isSuperAdmin;
  const [modulesState, setModulesState] = useState([]); // Flat array of modules with permission state
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sortOrder, setSortOrder] = useState('asc'); // 'asc' | 'desc'
  const [searchQuery, setSearchQuery] = useState('');

  // Helper to format date strictly as DD/MM/YYYY
  const formatDateDDMMYYYY = (date) => {
    const d = new Date(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const getInitialTodayRange = () => {
    const today = new Date();
    const formatted = formatDateDDMMYYYY(today);
    return `${formatted} - ${formatted}`;
  };

  // Date Range Dropdown States
  const [selectedPreset, setSelectedPreset] = useState('Today');
  const [dateRangeLabel, setDateRangeLabel] = useState(getInitialTodayRange);
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [isDateDropdownOpen, setIsDateDropdownOpen] = useState(false);
  const dateDropdownRef = useRef(null);

  useEffect(() => {
    loadData();
  }, [roleId]);

  // Click outside to close date dropdown
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dateDropdownRef.current && !dateDropdownRef.current.contains(event.target)) {
        setIsDateDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      if (isEditing) {
        // Fetch existing role permissions
        const res = await adminPermissionApi.getRolePermissions(roleId);
        if (res?.data) {
          const roleObj = res.data.role;
          const isSystem = Boolean(
            roleObj?.is_system_role ||
            String(roleObj?.role_name || '').toLowerCase().trim() === 'super admin'
          );
          setIsSystemRole(isSystem);
          setRoleName(roleObj?.role_name || '');
          const grouped = res.data.groupedModules || {};
          flattenAndSync(grouped);
        }
      } else {
        setIsSystemRole(false);
        // Fetch all system modules
        const res = await adminPermissionApi.getAllModules();
        if (res?.data) {
          const grouped = res.data.groupedModules || {};
          flattenAndSync(grouped);
        }
      }
    } catch (err) {
      console.error('Error loading role/permissions:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to load permissions configuration.');
    } finally {
      setLoading(false);
    }
  };

  const flattenAndSync = (grouped) => {
    const list = [];
    Object.keys(grouped).forEach((section) => {
      grouped[section].forEach((mod) => {
        const isAll =
          Boolean(mod.add_access) &&
          Boolean(mod.view_access) &&
          Boolean(mod.edit_access) &&
          Boolean(mod.delete_access);

        list.push({
          section,
          name: mod.name,
          fullModule: mod.fullModule,
          add_access: Boolean(mod.add_access),
          view_access: Boolean(mod.view_access),
          edit_access: Boolean(mod.edit_access),
          delete_access: Boolean(mod.delete_access),
          allow_all: isAll,
        });
      });
    });
    setModulesState(list);
  };

  // Handle Preset Date Selection (Only numeric date ranges: DD/MM/YYYY - DD/MM/YYYY)
  const handleSelectPreset = (preset) => {
    const today = new Date();
    setSelectedPreset(preset);

    if (preset === 'Today') {
      const formatted = formatDateDDMMYYYY(today);
      setDateRangeLabel(`${formatted} - ${formatted}`);
      setShowCustomPicker(false);
      setIsDateDropdownOpen(false);
    } else if (preset === 'Yesterday') {
      const yesterday = new Date(today);
      yesterday.setDate(today.getDate() - 1);
      const formatted = formatDateDDMMYYYY(yesterday);
      setDateRangeLabel(`${formatted} - ${formatted}`);
      setShowCustomPicker(false);
      setIsDateDropdownOpen(false);
    } else if (preset === 'Last 7 Days') {
      const past7 = new Date(today);
      past7.setDate(today.getDate() - 6);
      setDateRangeLabel(`${formatDateDDMMYYYY(past7)} - ${formatDateDDMMYYYY(today)}`);
      setShowCustomPicker(false);
      setIsDateDropdownOpen(false);
    } else if (preset === 'Last 30 Days') {
      const past30 = new Date(today);
      past30.setDate(today.getDate() - 29);
      setDateRangeLabel(`${formatDateDDMMYYYY(past30)} - ${formatDateDDMMYYYY(today)}`);
      setShowCustomPicker(false);
      setIsDateDropdownOpen(false);
    } else if (preset === 'This Year') {
      const curYear = today.getFullYear();
      setDateRangeLabel(`01/01/${curYear} - 31/12/${curYear}`);
      setShowCustomPicker(false);
      setIsDateDropdownOpen(false);
    } else if (preset === 'Next Year') {
      const nextYear = today.getFullYear() + 1;
      setDateRangeLabel(`01/01/${nextYear} - 31/12/${nextYear}`);
      setShowCustomPicker(false);
      setIsDateDropdownOpen(false);
    } else if (preset === 'Custom Range') {
      setShowCustomPicker(true);
    }
  };

  // Apply custom date range
  const handleApplyCustomDate = (e) => {
    e.preventDefault();
    if (!customStart || !customEnd) {
      toast.warning('Please select both Start Date and End Date.');
      return;
    }
    setDateRangeLabel(`${formatDateDDMMYYYY(customStart)} - ${formatDateDDMMYYYY(customEnd)}`);
    setSelectedPreset('Custom Range');
    setIsDateDropdownOpen(false);
  };

  // Toggle single action checkbox (Created, View, Edit, Delete)
  const handleSingleCheckboxChange = (fullModule, field) => {
    if (isReadOnlyRole) return;
    setModulesState((prev) =>
      prev.map((item) => {
        if (item.fullModule === fullModule) {
          const updated = { ...item, [field]: !item[field] };
          updated.allow_all =
            updated.add_access &&
            updated.view_access &&
            updated.edit_access &&
            updated.delete_access;
          return updated;
        }
        return item;
      })
    );
  };

  // Row Allow All toggle
  const handleRowAllowAllChange = (fullModule, checked) => {
    if (isReadOnlyRole) return;
    setModulesState((prev) =>
      prev.map((item) => {
        if (item.fullModule === fullModule) {
          return {
            ...item,
            add_access: checked,
            view_access: checked,
            edit_access: checked,
            delete_access: checked,
            allow_all: checked,
          };
        }
        return item;
      })
    );
  };

  // Form submit handler
  const handleSubmit = async (e) => {
    if (e && e.preventDefault) {
      e.preventDefault();
    }
    if (isReadOnlyRole) {
      toast.error(
        isSystemRole
          ? 'The Super Admin role is system-protected and cannot be modified.'
          : 'Only the Super Admin can create or modify roles and permissions.'
      );
      return;
    }
    if (roleName.trim().toLowerCase() === 'super admin') {
      toast.error('The role name "Super Admin" is reserved for the system.');
      return;
    }
    if (!roleName.trim()) {
      toast.warning('Please enter a valid User Role name.');
      return;
    }

    try {
      setSaving(true);
      const permissions = modulesState.map((m) => ({
        module: m.fullModule,
        add_access: m.add_access ? 1 : 0,
        view_access: m.view_access ? 1 : 0,
        edit_access: m.edit_access ? 1 : 0,
        delete_access: m.delete_access ? 1 : 0,
      }));

      await adminPermissionApi.saveRoleAndPermissions({
        roleId: isEditing ? roleId : undefined,
        role_name: roleName.trim(),
        permissions,
      });

      toast.success(
        isEditing
          ? `Role "${roleName}" permissions updated successfully!`
          : `Role "${roleName}" and permissions created successfully!`
      );
      navigate('/admin/roles-permissions');
    } catch (err) {
      console.error('Error saving role permissions:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save role and permissions.');
    } finally {
      setSaving(false);
    }
  };

  // Filter modules by search query
  const filteredModules = modulesState.filter((m) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      m.section.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.fullModule.toLowerCase().includes(q)
    );
  });

  // Group filtered modules by section
  const displayGrouped = {};
  filteredModules.forEach((m) => {
    if (!displayGrouped[m.section]) {
      displayGrouped[m.section] = [];
    }
    displayGrouped[m.section].push(m);
  });

  // Sort sections
  const sortedSectionKeys = Object.keys(displayGrouped).sort((a, b) => {
    if (sortOrder === 'desc') {
      return b.localeCompare(a);
    }
    return a.localeCompare(b);
  });

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Roles &amp; Permissions</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">
                <Link to="/admin/roles-permissions">Roles &amp; Permissions</Link>
              </li>
              <li className="breadcrumb-item active" aria-current="page">
                {isEditing && isReadOnlyRole ? 'View Role' : isEditing ? 'Edit Role' : 'Add Role'}
              </li>
            </ol>
          </nav>
        </div>
      </div>
      {/* /Page Header */}

      {/* Filter Section */}
      <Card className="shadow-sm mb-0">
        <Card.Header className="bg-white d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
          <Card.Title as="h5" className="mb-0 fw-bold">
            {isEditing ? 'Edit Role & Permissions' : 'Roles & Permissions List'}
          </Card.Title>
          <div className="d-flex align-items-center flex-wrap gap-2">
            {/* Quick Filter Search */}
            <InputGroup className="datatable-search-input">
              <InputGroup.Text>
                <i className="ti ti-search"></i>
              </InputGroup.Text>
              <Form.Control
                type="text"
                placeholder="Search Module..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </InputGroup>

            {/* Interactive Date Range Dropdown with Presets */}
            <div className="position-relative" ref={dateDropdownRef}>
              <InputGroup
                onClick={() => setIsDateDropdownOpen(!isDateDropdownOpen)}
                title="Click to select Date Preset or Custom Range"
                style={{ cursor: 'pointer', minWidth: '235px' }}
              >
                <InputGroup.Text>
                  <i className="ti ti-calendar"></i>
                </InputGroup.Text>
                <Form.Control
                  type="text"
                  className="bg-white"
                  style={{ cursor: 'pointer' }}
                  placeholder="Select Date Range"
                  value={dateRangeLabel}
                  readOnly
                />
              </InputGroup>

              {/* Preset Menu */}
              {isDateDropdownOpen && (
                <div
                  className="dropdown-menu p-3 show shadow-lg"
                  style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    zIndex: 1050,
                    minWidth: '280px',
                    display: 'block',
                  }}
                >
                  <div className="fw-bold small text-muted mb-2 text-uppercase">Date Range Presets</div>
                  <ul className="list-unstyled mb-2">
                    {['Today', 'Yesterday', 'Last 7 Days', 'Last 30 Days', 'This Year', 'Next Year'].map((preset) => (
                      <li key={preset}>
                        <button
                          type="button"
                          className={`dropdown-item rounded-1 py-1 px-2 ${
                            selectedPreset === preset && !showCustomPicker ? 'active' : ''
                          }`}
                          onClick={() => handleSelectPreset(preset)}
                        >
                          <i className="ti ti-calendar-event me-2"></i>
                          {preset}
                        </button>
                      </li>
                    ))}
                    <li>
                      <button
                        type="button"
                        className={`dropdown-item rounded-1 py-1 px-2 ${
                          showCustomPicker ? 'active' : ''
                        }`}
                        onClick={() => handleSelectPreset('Custom Range')}
                      >
                        <i className="ti ti-calendar-plus me-2"></i>
                        Custom Range
                      </button>
                    </li>
                  </ul>

                  {/* Custom Range Inputs */}
                  {showCustomPicker && (
                    <div className="border-top pt-2 mt-2">
                      <div className="mb-2">
                        <Form.Label className="small mb-1 text-muted">From Date:</Form.Label>
                        <Form.Control
                          type="date"
                          value={customStart}
                          onChange={(e) => setCustomStart(e.target.value)}
                        />
                      </div>
                      <div className="mb-2">
                        <Form.Label className="small mb-1 text-muted">To Date:</Form.Label>
                        <Form.Control
                          type="date"
                          value={customEnd}
                          onChange={(e) => setCustomEnd(e.target.value)}
                        />
                      </div>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        className="w-100 mt-1"
                        onClick={handleApplyCustomDate}
                      >
                        Apply Range
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sort Dropdown */}
            <Dropdown>
              <Dropdown.Toggle variant="outline-secondary" id="role-permission-sort-dropdown">
                <i className="ti ti-sort-ascending-2 me-2"></i>
                {sortOrder === 'desc' ? 'Sort by Z-A' : 'Sort by A-Z'}
              </Dropdown.Toggle>
              <Dropdown.Menu className="p-2">
                <Dropdown.Item
                  className="rounded-1"
                  active={sortOrder === 'asc'}
                  onClick={() => setSortOrder('asc')}
                >
                  Ascending (A-Z)
                </Dropdown.Item>
                <Dropdown.Item
                  className="rounded-1"
                  active={sortOrder === 'desc'}
                  onClick={() => setSortOrder('desc')}
                >
                  Descending (Z-A)
                </Dropdown.Item>
                <Dropdown.Item className="rounded-1">
                  Recently Viewed
                </Dropdown.Item>
                <Dropdown.Item className="rounded-1">
                  Recently Added
                </Dropdown.Item>
              </Dropdown.Menu>
            </Dropdown>
          </div>
        </Card.Header>

        {/* Roles & Permissions Form */}
        <Form onSubmit={handleSubmit} className="d-flex flex-column">
          <Card.Body className="p-0 pt-3">
            {loading ? (
              <div className="text-center py-5">
                <Spinner animation="border" variant="primary" />
                <p className="mt-2 text-muted">Loading permissions matrix...</p>
              </div>
            ) : (
              <>
                {isSystemRole && (
                  <Alert variant="warning" className="d-flex align-items-center mx-3 my-2 shadow-sm rounded-3">
                    <i className="ti ti-shield-lock fs-4 me-2 text-warning"></i>
                    <div>
                      <strong>Protected System Role:</strong> The Super Admin role has permanent full access to all system modules. Its role name and permission configuration are system-locked and cannot be modified.
                    </div>
                  </Alert>
                )}
                {!isSystemRole && !isSuperAdmin && (
                  <Alert variant="info" className="d-flex align-items-center mx-3 my-2 shadow-sm rounded-3">
                    <i className="ti ti-info-circle fs-4 me-2 text-info"></i>
                    <div>
                      <strong>Read-Only View:</strong> Roles and permission templates are managed centrally by the Super Admin.
                    </div>
                  </Alert>
                )}

                <Row className="px-3">
                  <Col lg={4} xs={12}>
                    <Form.Group className="mb-3" controlId="role_name">
                      <Form.Label className="fw-bold">
                        User Role <span className="text-danger">*</span>
                        {isReadOnlyRole && (
                          <Badge bg="warning-subtle" text="warning-emphasis" className="border border-warning-subtle ms-2">
                            <i className="ti ti-lock me-1"></i>Protected
                          </Badge>
                        )}
                      </Form.Label>
                      <Form.Control
                        type="text"
                        className={isReadOnlyRole ? 'bg-light text-muted' : ''}
                        name="role_name"
                        value={roleName}
                        onChange={(e) => setRoleName(e.target.value)}
                        placeholder="e.g. Admin, Accountant, Librarian"
                        disabled={isReadOnlyRole}
                        readOnly={isReadOnlyRole}
                        required
                      />
                    </Form.Group>
                  </Col>
                </Row>

                {/* Fixed Height Scrollable Table Box */}
                <div
                  className="border-top border-bottom"
                  style={{
                    height: '480px',
                    maxHeight: '480px',
                    overflowY: 'scroll',
                    overflowX: 'auto',
                    display: 'block',
                    backgroundColor: '#ffffff',
                  }}
                >
                  <Table
                    striped
                    bordered
                    hover
                    className="align-middle mb-0"
                    style={{ width: '100%', borderCollapse: 'collapse' }}
                  >
                    <thead
                      className="table-light"
                      style={{
                        position: 'sticky',
                        top: 0,
                        zIndex: 10,
                        backgroundColor: '#f8f9fa',
                      }}
                    >
                      <tr>
                        <th style={{ minWidth: '160px', backgroundColor: '#f8f9fa' }}>Section</th>
                        <th style={{ minWidth: '200px', backgroundColor: '#f8f9fa' }}>Modules</th>
                        <th className="text-center" style={{ minWidth: '90px', backgroundColor: '#f8f9fa' }}>Created</th>
                        <th className="text-center" style={{ minWidth: '90px', backgroundColor: '#f8f9fa' }}>View</th>
                        <th className="text-center" style={{ minWidth: '90px', backgroundColor: '#f8f9fa' }}>Edit</th>
                        <th className="text-center" style={{ minWidth: '90px', backgroundColor: '#f8f9fa' }}>Delete</th>
                        <th className="text-center" style={{ minWidth: '100px', backgroundColor: '#f8f9fa' }}>Allow All</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sortedSectionKeys.length === 0 ? (
                        <tr>
                          <td colSpan="7" className="text-center py-4">
                            <NoData
                              title="No Modules Found"
                              message={`No modules found matching "${searchQuery}".`}
                              imageHeight={80}
                              py={2}
                            />
                          </td>
                        </tr>
                      ) : (
                        sortedSectionKeys.map((sectionKey) => {
                          const items = displayGrouped[sectionKey];
                          return items.map((item, idx) => {
                            const isFirst = idx === 0;
                            return (
                              <tr key={item.fullModule}>
                                <td>
                                  {isFirst ? <strong>{sectionKey}</strong> : null}
                                </td>

                                <td className="text-capitalize">
                                  <input
                                    type="hidden"
                                    name={`module[${item.fullModule}]`}
                                    value={item.fullModule}
                                  />
                                  {item.name}
                                </td>

                                <td className="text-center">
                                  <div className="d-flex justify-content-center">
                                    <Form.Check.Input
                                      type="checkbox"
                                      checked={Boolean(item.add_access)}
                                      disabled={isReadOnlyRole}
                                      onChange={() =>
                                        handleSingleCheckboxChange(item.fullModule, 'add_access')
                                      }
                                      style={{ width: '18px', height: '18px', cursor: isReadOnlyRole ? 'not-allowed' : 'pointer' }}
                                    />
                                  </div>
                                </td>

                                <td className="text-center">
                                  <div className="d-flex justify-content-center">
                                    <Form.Check.Input
                                      type="checkbox"
                                      checked={Boolean(item.view_access)}
                                      disabled={isReadOnlyRole}
                                      onChange={() =>
                                        handleSingleCheckboxChange(item.fullModule, 'view_access')
                                      }
                                      style={{ width: '18px', height: '18px', cursor: isReadOnlyRole ? 'not-allowed' : 'pointer' }}
                                    />
                                  </div>
                                </td>

                                <td className="text-center">
                                  <div className="d-flex justify-content-center">
                                    <Form.Check.Input
                                      type="checkbox"
                                      checked={Boolean(item.edit_access)}
                                      disabled={isReadOnlyRole}
                                      onChange={() =>
                                        handleSingleCheckboxChange(item.fullModule, 'edit_access')
                                      }
                                      style={{ width: '18px', height: '18px', cursor: isReadOnlyRole ? 'not-allowed' : 'pointer' }}
                                    />
                                  </div>
                                </td>

                                <td className="text-center">
                                  <div className="d-flex justify-content-center">
                                    <Form.Check.Input
                                      type="checkbox"
                                      checked={Boolean(item.delete_access)}
                                      disabled={isReadOnlyRole}
                                      onChange={() =>
                                        handleSingleCheckboxChange(item.fullModule, 'delete_access')
                                      }
                                      style={{ width: '18px', height: '18px', cursor: isReadOnlyRole ? 'not-allowed' : 'pointer' }}
                                    />
                                  </div>
                                </td>

                                <td className="text-center">
                                  <div className="d-flex justify-content-center">
                                    <Form.Check.Input
                                      type="checkbox"
                                      checked={Boolean(item.allow_all)}
                                      disabled={isReadOnlyRole}
                                      onChange={(e) =>
                                        handleRowAllowAllChange(item.fullModule, e.target.checked)
                                      }
                                      style={{ width: '18px', height: '18px', cursor: isReadOnlyRole ? 'not-allowed' : 'pointer' }}
                                    />
                                  </div>
                                </td>
                              </tr>
                            );
                          });
                        })
                      )}
                    </tbody>
                  </Table>
                </div>
              </>
            )}
          </Card.Body>

          {/* Fixed Bottom Action Bar */}
          <Card.Footer className="bg-white d-flex align-items-center justify-content-end p-3 gap-2">
            <Button as={Link} to="/admin/roles-permissions" variant="outline-secondary" className="px-4">
              <i className="ti ti-arrow-left me-1"></i> Back to Roles
            </Button>
            {!isReadOnlyRole && (
              <Button
                type="submit"
                variant="primary"
                className="d-inline-flex align-items-center px-4"
                disabled={saving || loading}
              >
                {saving ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-2" />
                    Saving...
                  </>
                ) : (
                  'Save'
                )}
              </Button>
            )}
          </Card.Footer>
        </Form>
      </Card>
      {/* /Filter Section */}
    </div>
  );
};

export default RolePermissionForm;
