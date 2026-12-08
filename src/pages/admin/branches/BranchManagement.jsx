import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Button, Card, Col, Form, InputGroup, Modal, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchBranchesSummaryApi,
  createBranchApi,
  updateBranchApi,
  setMainBranchApi,
  requestDeleteBranchOtpApi,
  deleteBranchApi,
  fetchCountriesApi,
  fetchStatesByCountryApi,
  fetchCitiesByStateApi,
  fetchBranchHeadCandidatesApi,
  fetchBranchByIdApi,
  updateBranchLocationApi,
} from '../../../api/branch.api';
import NoData from '../../../components/common/NoData';
import TableActionMenu from '../../../components/common/TableActionMenu';
import BranchLocationPicker from '../../../components/branch/BranchLocationPicker';
import {
  DEFAULT_BRANCH_LOCATION,
  pickBranchLocation,
  validateBranchLocation,
  toBranchLocationPayload,
  hasCoordinates,
} from '../../../components/branch/branchLocation.util';
import { resolveImageUrl, maleUserDefault, femaleUserDefault } from '../../../utils/url.util';

const STATUS_FILTER_OPTIONS = [
  { value: 'all', label: 'All Statuses' },
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const BRANCH_STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

// Attendance geofence badge (Teacher App self check-in)
const renderAttendanceLocationBadge = (branch) => {
  const loc = pickBranchLocation(branch);
  if (!hasCoordinates(loc)) {
    return (
      <Badge bg="warning-subtle" text="warning-emphasis" className="border border-warning-subtle">
        <i className="ti ti-map-pin-off me-1"></i>Not set
      </Badge>
    );
  }
  if (Number(loc.geo_attendance_enabled) !== 1) {
    return (
      <Badge bg="light" text="dark" className="border">
        <i className="ti ti-map-pin me-1"></i>Disabled
      </Badge>
    );
  }
  return (
    <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
      <i className="ti ti-map-pin-check me-1"></i>Set · {loc.attendance_radius_m} m
    </Badge>
  );
};

const BranchManagement = () => {
  const { user } = useSelector((state) => state.auth || {});
  const isSuperAdminUser = Boolean(
    user?.isSuperAdmin || Number(user?.adminType ?? user?.admin_type) === 1
  );
  const isMultiBranchSchool =
    String(user?.registrationType || user?.registration_type || '').toLowerCase() === 'multiple';

  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Branch Head Candidates (Active Staff)
  const [headCandidates, setHeadCandidates] = useState([]);
  const [loadingCandidates, setLoadingCandidates] = useState(false);

  // Location Lists & Selected IDs for Dependent Dropdowns
  const [countries, setCountries] = useState([]);
  const [states, setStates] = useState([]);
  const [cities, setCities] = useState([]);
  const [loadingCountries, setLoadingCountries] = useState(false);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [selectedCountryId, setSelectedCountryId] = useState('');
  const [selectedStateId, setSelectedStateId] = useState('');
  const [selectedCityId, setSelectedCityId] = useState('');

  // Modal State for Add/Edit
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('add'); // 'add' | 'edit'
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [formData, setFormData] = useState({
    branch_name: '',
    branch_code: '',
    head_user_id: '',
    address: '',
    pincode: '',
    phone: '',
    email: '',
    principal_name: '',
    is_main_branch: 0,
    status: 1,
  });
  const [submitting, setSubmitting] = useState(false);

  // Attendance Location (Teacher App geofence) for the Add/Edit modal
  const [locationData, setLocationData] = useState(DEFAULT_BRANCH_LOCATION);
  const [loadingBranchLocation, setLoadingBranchLocation] = useState(false);

  // Manage Location Modal
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [locationBranch, setLocationBranch] = useState(null);
  const [locationModalData, setLocationModalData] = useState(DEFAULT_BRANCH_LOCATION);
  const [loadingLocationModal, setLoadingLocationModal] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);

  // Delete Modal (3-Step Super Admin Verification: 'warning' -> 'password' -> 'otp')
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [branchToDelete, setBranchToDelete] = useState(null);
  const [deleteStep, setDeleteStep] = useState('warning');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteOtp, setDeleteOtp] = useState('');
  const [deleteOtpMeta, setDeleteOtpMeta] = useState(null);
  const [requestingDeleteOtp, setRequestingDeleteOtp] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Load Countries
  const loadCountries = async () => {
    try {
      setLoadingCountries(true);
      const res = await fetchCountriesApi();
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setCountries(list);
      return list;
    } catch (err) {
      console.error('Failed to load countries:', err);
      setCountries([]);
      return [];
    } finally {
      setLoadingCountries(false);
    }
  };

  // Fetch States by Country ID
  const fetchStates = async (countryId) => {
    if (!countryId) {
      setStates([]);
      setCities([]);
      return [];
    }
    try {
      setLoadingStates(true);
      const res = await fetchStatesByCountryApi(countryId);
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setStates(list);
      return list;
    } catch (err) {
      console.error('Failed to load states:', err);
      setStates([]);
      return [];
    } finally {
      setLoadingStates(false);
    }
  };

  // Fetch Cities by State ID
  const fetchCities = async (stateId) => {
    if (!stateId) {
      setCities([]);
      return [];
    }
    try {
      setLoadingCities(true);
      const res = await fetchCitiesByStateApi(stateId);
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setCities(list);
      return list;
    } catch (err) {
      console.error('Failed to load cities:', err);
      setCities([]);
      return [];
    } finally {
      setLoadingCities(false);
    }
  };

  // Country Change Handler -> resets State & City and loads States
  const handleCountryChange = async (countryId) => {
    setSelectedCountryId(countryId);
    setSelectedStateId('');
    setSelectedCityId('');
    setStates([]);
    setCities([]);

    if (countryId) {
      await fetchStates(countryId);
    }
  };

  // State Change Handler -> resets City and loads Cities
  const handleStateChange = async (stateId) => {
    setSelectedStateId(stateId);
    setSelectedCityId('');
    setCities([]);

    if (stateId) {
      await fetchCities(stateId);
    }
  };

  // City Change Handler
  const handleCityChange = (cityId) => {
    setSelectedCityId(cityId);
  };

  // Load Branches
  const loadBranches = async () => {
    try {
      setLoading(true);
      const res = await fetchBranchesSummaryApi();
      if (res?.success && Array.isArray(res?.data)) {
        setBranches(res.data);
      } else {
        setBranches([]);
      }
    } catch (err) {
      console.error('Failed to load branches:', err);
      toast.error(err.message || 'Failed to fetch campuses.');
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  // Load Head Candidates (Staff eligible for branch leadership)
  const loadHeadCandidates = async () => {
    try {
      setLoadingCandidates(true);
      const res = await fetchBranchHeadCandidatesApi();
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setHeadCandidates(list);
      return list;
    } catch (err) {
      console.error('Failed to load head candidates:', err);
      setHeadCandidates([]);
      return [];
    } finally {
      setLoadingCandidates(false);
    }
  };

  useEffect(() => {
    loadBranches();
    loadCountries();
    loadHeadCandidates();
  }, []);

  // Fetch the full branch record so the geofence fields are always fresh
  const loadBranchLocation = async (branch, setData, setLoadingFlag) => {
    if (!branch?.id) return;
    try {
      setLoadingFlag(true);
      const res = await fetchBranchByIdApi(branch.id);
      if (res?.success && res?.data) {
        setData(pickBranchLocation({ ...branch, ...res.data }));
      }
    } catch (err) {
      console.error('Failed to load branch location:', err);
    } finally {
      setLoadingFlag(false);
    }
  };

  // Open Add Modal
  const handleOpenAdd = async () => {
    setModalMode('add');
    setSelectedBranch(null);
    setFormData({
      branch_name: '',
      branch_code: '',
      head_user_id: '',
      address: '',
      pincode: '',
      phone: '',
      email: '',
      principal_name: '',
      is_main_branch: 0,
      status: 1,
    });
    setLocationData(DEFAULT_BRANCH_LOCATION);
    setLoadingBranchLocation(false);
    setSelectedStateId('');
    setSelectedCityId('');
    setStates([]);
    setCities([]);
    setShowModal(true);
    if (!headCandidates || headCandidates.length === 0) {
      loadHeadCandidates();
    }

    let countryList = countries;
    if (!countryList || countryList.length === 0) {
      countryList = await loadCountries();
    }

    // Default to India in countries table (ID 101 or code IN or name India) if present
    const india = countryList.find(
      (c) =>
        String(c.name || c.country_name || '').toLowerCase() === 'india' ||
        String(c.country_code || '').toUpperCase() === 'IN' ||
        c.id === 101
    );
    if (india) {
      const cId = String(india.id);
      setSelectedCountryId(cId);
      await fetchStates(cId);
    } else {
      setSelectedCountryId('');
    }
  };

  // Open Edit Modal
  const handleOpenEdit = async (branch) => {
    setModalMode('edit');
    setSelectedBranch(branch);
    setFormData({
      branch_name: branch.branch_name || '',
      branch_code: branch.branch_code || '',
      head_user_id: branch.head_user_id ? String(branch.head_user_id) : '',
      address: branch.address || '',
      pincode: branch.pincode || '',
      phone: branch.phone || '',
      email: branch.email || '',
      principal_name: branch.principal_name || '',
      is_main_branch: branch.is_main_branch || 0,
      status: branch.status !== undefined ? Number(branch.status) : 1,
    });
    setLocationData(pickBranchLocation(branch));
    loadBranchLocation(branch, setLocationData, setLoadingBranchLocation);
    setSelectedCountryId('');
    setSelectedStateId('');
    setSelectedCityId('');
    setStates([]);
    setCities([]);
    setShowModal(true);
    if (!headCandidates || headCandidates.length === 0) {
      loadHeadCandidates();
    }

    let countryList = countries;
    if (!countryList || countryList.length === 0) {
      countryList = await loadCountries();
    }

    // Resolve Country: check branch.country_id first, then fallback
    let matchedCountry = null;
    if (branch.country_id && countryList.length > 0) {
      matchedCountry = countryList.find((c) => String(c.id) === String(branch.country_id));
    }
    if (!matchedCountry && branch.country && countryList.length > 0) {
      matchedCountry = countryList.find(
        (c) =>
          String(c.id) === String(branch.country) ||
          (c.name || c.country_name || c.country || '').toLowerCase() === String(branch.country).toLowerCase()
      );
    }
    if (!matchedCountry && countryList.length > 0) {
      matchedCountry = countryList.find(
        (c) =>
          String(c.name || c.country_name || '').toLowerCase() === 'india' ||
          String(c.country_code || '').toUpperCase() === 'IN' ||
          c.id === 58 ||
          c.id === 101
      );
    }

    if (matchedCountry) {
      const cId = String(matchedCountry.id);
      setSelectedCountryId(cId);

      const loadedStates = await fetchStates(cId);

      // Resolve State: check branch.state_id first, then fallback
      let matchedState = null;
      if (branch.state_id && loadedStates.length > 0) {
        matchedState = loadedStates.find(
          (s) => String(s.id || s.id_state) === String(branch.state_id)
        );
      }
      if (!matchedState && branch.state && loadedStates.length > 0) {
        matchedState = loadedStates.find(
          (s) =>
            String(s.id || s.id_state) === String(branch.state) ||
            (s.state || s.name || '').toLowerCase() === String(branch.state).toLowerCase()
        );
      }

      if (matchedState) {
        const sId = String(matchedState.id || matchedState.id_state);
        setSelectedStateId(sId);

        const loadedCities = await fetchCities(sId);

        // Resolve City: check branch.city_id first, then fallback
        let matchedCity = null;
        if (branch.city_id && loadedCities.length > 0) {
          matchedCity = loadedCities.find((c) => String(c.id) === String(branch.city_id));
        }
        if (!matchedCity && branch.city && loadedCities.length > 0) {
          matchedCity = loadedCities.find(
            (c) =>
              String(c.id) === String(branch.city) ||
              (c.name || c.city || '').toLowerCase() === String(branch.city).toLowerCase()
          );
        }

        if (matchedCity) {
          setSelectedCityId(String(matchedCity.id));
        }
      }
    }
  };

  // Address hint used to center the map when no pin is set yet
  const buildAddressHint = (parts) => parts.map((p) => String(p || '').trim()).filter(Boolean).join(', ');
  const findName = (list, id, keys) => {
    const item = list.find((x) => String(x.id ?? x.id_state) === String(id));
    if (!item) return '';
    return keys.map((k) => item[k]).find(Boolean) || '';
  };
  const formAddressHint = buildAddressHint([
    formData.address,
    findName(cities, selectedCityId, ['name', 'city']),
    findName(states, selectedStateId, ['state', 'name']),
    findName(countries, selectedCountryId, ['name', 'country', 'country_name']),
    formData.pincode,
  ]);

  // Open Manage Location Modal
  const handleOpenLocation = (branch) => {
    setLocationBranch(branch);
    setLocationModalData(pickBranchLocation(branch));
    setShowLocationModal(true);
    loadBranchLocation(branch, setLocationModalData, setLoadingLocationModal);
  };

  // Save Attendance Location
  const handleSaveLocation = async () => {
    if (!locationBranch) return;
    const locError = validateBranchLocation(locationModalData);
    if (locError) {
      toast.warning(locError);
      return;
    }
    try {
      setSavingLocation(true);
      const res = await updateBranchLocationApi(locationBranch.id, toBranchLocationPayload(locationModalData));
      if (res?.success) {
        toast.success('Attendance location updated successfully!');
        setShowLocationModal(false);
        setLocationBranch(null);
        loadBranches();
        window.dispatchEvent(new CustomEvent('branch_list_updated'));
      } else {
        toast.error(res?.message || 'Failed to update attendance location.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update attendance location.');
    } finally {
      setSavingLocation(false);
    }
  };

  // Handle Form Input Change
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? (checked ? 1 : 0) : value,
    }));
  };

  // Submit Add / Edit
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.branch_name.trim() || !formData.branch_code.trim()) {
      toast.warning('Branch name and branch code are required.');
      return;
    }

    const locError = validateBranchLocation(locationData);
    if (locError) {
      toast.warning(locError);
      return;
    }

    const payload = {
      ...formData,
      ...toBranchLocationPayload(locationData),
      head_user_id: formData.head_user_id ? Number(formData.head_user_id) : null,
      country_id: selectedCountryId ? Number(selectedCountryId) : null,
      state_id: selectedStateId ? Number(selectedStateId) : null,
      city_id: selectedCityId ? Number(selectedCityId) : null,
    };

    try {
      setSubmitting(true);
      if (modalMode === 'add') {
        const res = await createBranchApi(payload);
        if (res?.success) {
          toast.success('Branch added successfully!');
          setShowModal(false);
          loadBranches();
          window.dispatchEvent(new CustomEvent('branch_list_updated'));
        } else {
          toast.error(res?.message || 'Failed to create branch');
        }
      } else {
        const res = await updateBranchApi(selectedBranch.id, payload);
        if (res?.success) {
          toast.success('Branch updated successfully!');
          setShowModal(false);
          loadBranches();
          window.dispatchEvent(new CustomEvent('branch_list_updated'));
        } else {
          toast.error(res?.message || 'Failed to update branch');
        }
      }
    } catch (err) {
      toast.error(err.message || 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  // Set Main Branch
  const handleSetMain = async (branch) => {
    if (branch.is_main_branch === 1) return;
    try {
      const res = await setMainBranchApi(branch.id);
      if (res?.success) {
        toast.success(`"${branch.branch_name}" is now the primary main campus.`);
        loadBranches();
        window.dispatchEvent(new CustomEvent('branch_list_updated'));
      } else {
        toast.error(res?.message || 'Failed to set main branch.');
      }
    } catch (err) {
      toast.error(err.message || 'Operation failed.');
    }
  };

  // Open Delete Modal (Step 1: Plain-English Warning)
  const handleOpenDelete = (branch) => {
    if (!isSuperAdminUser) {
      toast.error('Only the School Super Admin can delete a branch.');
      return;
    }
    setBranchToDelete(branch);
    setDeleteStep('warning');
    setDeletePassword('');
    setDeleteOtp('');
    setDeleteOtpMeta(null);
    setShowDeleteModal(true);
  };

  const handleCloseDeleteModal = () => {
    if (requestingDeleteOtp || deleting) return;
    setShowDeleteModal(false);
    setBranchToDelete(null);
    setDeleteStep('warning');
    setDeletePassword('');
    setDeleteOtp('');
    setDeleteOtpMeta(null);
  };

  // Step 2: Verify Super Admin Password & Request 6-Digit OTP
  const handleRequestDeleteOtp = async (e) => {
    if (e) e.preventDefault();
    if (!branchToDelete) return;
    if (!deletePassword.trim()) {
      toast.warning('Please enter your Super Admin account password.');
      return;
    }
    try {
      setRequestingDeleteOtp(true);
      const res = await requestDeleteBranchOtpApi(branchToDelete.id, deletePassword);
      if (res?.success) {
        setDeleteOtpMeta(res?.data || {});
        setDeleteStep('otp');
        toast.success(res.message || 'Password verified! Please enter the 6-digit OTP.');
      } else {
        toast.error(res?.message || 'Password verification failed.');
      }
    } catch (err) {
      toast.error(err.message || 'Password verification failed.');
    } finally {
      setRequestingDeleteOtp(false);
    }
  };

  // Step 3: Verify 6-Digit OTP & Permanently Delete Branch + All Associated Data
  const handleConfirmDelete = async (e) => {
    if (e) e.preventDefault();
    if (!branchToDelete) return;
    const cleanOtp = String(deleteOtp || '').trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      toast.warning('Please enter the 6-digit confirmation OTP.');
      return;
    }
    try {
      setDeleting(true);
      const res = await deleteBranchApi(branchToDelete.id, cleanOtp);
      if (res?.success) {
        toast.success(
          res.message ||
            'Branch and all its students, teachers, and campus data have been permanently deleted.'
        );
        if (
          typeof window !== 'undefined' &&
          String(localStorage.getItem('active_branch_id')) === String(branchToDelete.id)
        ) {
          localStorage.setItem('active_branch_id', 'all');
          localStorage.removeItem('active_branch_name');
          window.dispatchEvent(
            new CustomEvent('branch_changed', { detail: { branchId: null, branchName: null } })
          );
        }
        setShowDeleteModal(false);
        setBranchToDelete(null);
        setDeleteStep('warning');
        setDeletePassword('');
        setDeleteOtp('');
        setDeleteOtpMeta(null);
        loadBranches();
        window.dispatchEvent(new CustomEvent('branch_list_updated'));
      } else {
        toast.error(res?.message || 'Failed to delete branch.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to delete branch.');
    } finally {
      setDeleting(false);
    }
  };

  // Restore Soft-Deleted Campus
  const handleRestore = async (branch) => {
    try {
      const res = await updateBranchApi(branch.id, { status: 1 });
      if (res?.success) {
        toast.success(`"${branch.branch_name}" restored to Active.`);
        loadBranches();
        window.dispatchEvent(new CustomEvent('branch_list_updated'));
      } else {
        toast.error(res?.message || 'Failed to restore campus.');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to restore campus.');
    }
  };

  // Calculate Metrics (only non-deleted branches: status 1 or 2)
  const displayableBranches = branches.filter(
    (b) => Number(b.status) === 1 || Number(b.status) === 2
  );
  const totalBranches = displayableBranches.length;
  const mainCampus =
    displayableBranches.find((b) => b.is_main_branch === 1)?.branch_name || 'Not Designated';
  const totalStudentsAcrossBranches = displayableBranches.reduce(
    (acc, b) => acc + Number(b.student_count || 0),
    0
  );
  const totalTeachersAcrossBranches = displayableBranches.reduce(
    (acc, b) => acc + Number(b.teacher_count || 0),
    0
  );
  const branchesWithoutLocation = displayableBranches.filter(
    (b) => !hasCoordinates(pickBranchLocation(b))
  ).length;

  // Filtered branches: status 1 or 2 are displayed; status 4 (soft-deleted) is NOT displayed
  const filteredBranches = branches.filter((b) => {
    const bStatus = Number(b.status);
    if (bStatus !== 1 && bStatus !== 2) return false;

    if (statusFilter !== 'all') {
      const filterVal = Number(statusFilter);
      if (bStatus !== filterVal) {
        return false;
      }
    }
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      (b.branch_name || '').toLowerCase().includes(q) ||
      (b.branch_code || '').toLowerCase().includes(q) ||
      (b.city || '').toLowerCase().includes(q) ||
      (b.state || '').toLowerCase().includes(q) ||
      (b.country || '').toLowerCase().includes(q) ||
      (b.head_name || '').toLowerCase().includes(q) ||
      (b.head_role || '').toLowerCase().includes(q) ||
      (b.principal_name || '').toLowerCase().includes(q)
    );
  });

  const headCandidateOptions = useMemo(
    () =>
      (headCandidates || [])
        .filter((staff) => Number(staff.admin_type) !== 1)
        .map((staff) => ({
          value: String(staff.id),
          label: `${staff.full_name}${staff.role_name ? ` (${staff.role_name})` : ''}`,
        })),
    [headCandidates]
  );

  const countryOptions = useMemo(
    () =>
      (countries || []).map((c) => ({
        value: String(c.id),
        label: c.name || c.country || c.country_name || '',
      })),
    [countries]
  );

  const stateOptions = useMemo(
    () =>
      (states || []).map((st) => ({
        value: String(st.id || st.id_state),
        label: st.state || st.name || '',
      })),
    [states]
  );

  const cityOptions = useMemo(
    () =>
      (cities || []).map((ct) => ({
        value: String(ct.id),
        label: ct.name || ct.city || '',
      })),
    [cities]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">Campus &amp; Branch Management</h3>
          <nav aria-label="breadcrumb">
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to="/admin/dashboard">Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Settings</li>
              <li className="breadcrumb-item active" aria-current="page">
                Branches
              </li>
            </ol>
          </nav>
        </Col>
        {isMultiBranchSchool && (
          <Col xs="auto" className="d-flex align-items-center flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              className="d-flex align-items-center"
              onClick={handleOpenAdd}
            >
              <i className="ti ti-plus me-1"></i>Add
            </Button>
          </Col>
        )}
      </Row>

      {/* Overview Stat Cards */}
      <Row className="g-3 mb-4">
        <Col xs={12} sm={6} xl={3}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Body className="d-flex align-items-center gap-3">
              <div
                className="rounded-circle bg-primary-subtle text-primary d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-building-community fs-4"></i>
              </div>
              <div>
                <p className="text-muted small mb-1 fw-medium">Total Campuses</p>
                <h4 className="mb-0 fw-bold text-dark">{totalBranches}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} xl={3}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Body className="d-flex align-items-center gap-3">
              <div
                className="rounded-circle bg-success-subtle text-success d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-crown fs-4"></i>
              </div>
              <div className="overflow-hidden">
                <p className="text-muted small mb-1 fw-medium">Primary Campus</p>
                <h6 className="mb-0 fw-bold text-dark text-truncate" title={mainCampus}>
                  {mainCampus}
                </h6>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} xl={3}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Body className="d-flex align-items-center gap-3">
              <div
                className="rounded-circle bg-info-subtle text-info d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-school fs-4"></i>
              </div>
              <div>
                <p className="text-muted small mb-1 fw-medium">Total Students</p>
                <h4 className="mb-0 fw-bold text-dark">{totalStudentsAcrossBranches}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col xs={12} sm={6} xl={3}>
          <Card className="shadow-sm border-0 h-100">
            <Card.Body className="d-flex align-items-center gap-3">
              <div
                className="rounded-circle bg-warning-subtle text-warning d-flex align-items-center justify-content-center flex-shrink-0"
                style={{ width: '48px', height: '48px' }}
              >
                <i className="ti ti-users fs-4"></i>
              </div>
              <div>
                <p className="text-muted small mb-1 fw-medium">Total Teachers</p>
                <h4 className="mb-0 fw-bold text-dark">{totalTeachersAcrossBranches}</h4>
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Main Table Card */}
      <Card className="shadow-sm border-0">
        <Card.Header className="bg-white border-bottom py-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
          <div className="d-flex align-items-center flex-wrap gap-2">
            <Card.Title as="h5" className="mb-0 fw-bold text-dark">Campuses &amp; Branches</Card.Title>
            <Badge bg="light" text="dark" className="border px-2 py-1">
              {filteredBranches.length} {filteredBranches.length === 1 ? 'Campus' : 'Campuses'}
            </Badge>
            {!loading && branchesWithoutLocation > 0 && (
              <Badge
                bg="warning-subtle"
                text="warning-emphasis"
                className="border border-warning-subtle px-2 py-1"
                title="Teachers of these campuses cannot self check-in from the Teacher App"
              >
                <i className="ti ti-map-pin-off me-1"></i>
                {branchesWithoutLocation} without attendance location
              </Badge>
            )}
          </div>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            {/* Status Filter */}
            <AppSelect
              size="sm"
              aria-label="Filter by status"
              options={STATUS_FILTER_OPTIONS}
              value={
                STATUS_FILTER_OPTIONS.find((o) => o.value === statusFilter) ||
                STATUS_FILTER_OPTIONS[0]
              }
              onChange={(opt) => setStatusFilter(opt ? opt.value : 'all')}
              isClearable={false}
              isSearchable={false}
              styles={{ container: (base) => ({ ...base, width: 160 }) }}
            />

            {/* Search Input */}
            <InputGroup size="sm" style={{ width: '240px' }}>
              <InputGroup.Text>
                <i className="ti ti-search"></i>
              </InputGroup.Text>
              <Form.Control
                type="text"
                placeholder="Search branch or city..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </InputGroup>
          </div>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0 text-nowrap">
            <thead className="table-light">
              <tr>
                <th className="ps-3">Branch Name</th>
                <th>Code</th>
                <th>Location</th>
                <th>Attendance Location</th>
                <th>Campus Head</th>
                <th>Contact Info</th>
                <th>Enrollments</th>
                <th>Status</th>
                <th className="text-end pe-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="text-center py-5 text-muted">
                    <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                    Loading school branches...
                  </td>
                </tr>
              ) : filteredBranches.length === 0 ? (
                <tr>
                  <td colSpan="9" className="py-5">
                    <NoData message="No campuses found matching your search." />
                  </td>
                </tr>
              ) : (
                filteredBranches.map((branch) => (
                  <tr key={branch.id}>
                    {/* Name & Main Badge */}
                    <td className="ps-3">
                      <div className="d-flex align-items-center gap-2">
                        <div
                          className="rounded-circle bg-light border d-flex align-items-center justify-content-center text-primary flex-shrink-0"
                          style={{ width: '36px', height: '36px' }}
                        >
                          <i className="ti ti-building fs-5"></i>
                        </div>
                        <div>
                          <span className="fw-bold text-dark d-block small">
                            {branch.branch_name}
                          </span>
                          {branch.is_main_branch === 1 && (
                            <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                              Primary Campus
                            </Badge>
                          )}
                        </div>
                      </div>
                    </td>

                    {/* Code */}
                    <td>
                      <Badge bg="light" text="dark" className="border font-monospace">
                        {branch.branch_code}
                      </Badge>
                    </td>

                    {/* Location */}
                    <td>
                      <span className="small text-secondary">
                        {branch.city || branch.state || branch.country ? (
                          <>
                            <i className="ti ti-map-pin text-muted me-1"></i>
                            {[branch.city, branch.state, branch.country].filter(Boolean).join(', ')}
                          </>
                        ) : (
                          <span className="text-muted fst-italic">Not specified</span>
                        )}
                      </span>
                    </td>

                    {/* Attendance Location (Teacher App geofence) */}
                    <td>
                      <Button
                        type="button"
                        variant="link"
                        className="p-0 text-decoration-none"
                        onClick={() => handleOpenLocation(branch)}
                        title="Manage attendance location"
                      >
                        {renderAttendanceLocationBadge(branch)}
                      </Button>
                    </td>

                    {/* Principal / Campus Head */}
                    <td>
                      {(() => {
                        const headName = branch.head_name || branch.principal_name;
                        const isFemale = branch.head_gender === 2 || branch.head_gender === '2' || String(branch.head_gender || '').toLowerCase() === 'female';
                        const defaultAvatar = isFemale ? femaleUserDefault : maleUserDefault;

                        if (!headName) {
                          return (
                            <div className="d-flex align-items-center gap-2">
                              <img
                                src={defaultAvatar}
                                alt="Default Avatar"
                                className="rounded-circle border"
                                style={{ width: '32px', height: '32px', objectFit: 'cover', opacity: 0.6 }}
                              />
                              <span className="text-muted fst-italic small">Unassigned</span>
                            </div>
                          );
                        }

                        const avatarUrl = resolveImageUrl(branch.head_picture, defaultAvatar);

                        return (
                          <div className="d-flex align-items-center gap-2">
                            <img
                              src={avatarUrl}
                              alt={headName}
                              className="rounded-circle border flex-shrink-0"
                              style={{ width: '32px', height: '32px', objectFit: 'cover' }}
                              onError={(e) => {
                                e.target.onerror = null;
                                e.target.src = defaultAvatar;
                              }}
                            />
                            <div>
                              <div className="small text-dark fw-semibold">
                                {headName}
                              </div>
                              {branch.head_role && (
                                <div className="mt-1">
                                  <Badge bg="primary-subtle" text="primary-emphasis" className="border border-primary-subtle">
                                    {branch.head_role}
                                  </Badge>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </td>

                    {/* Contact */}
                    <td>
                      <div className="small text-muted">
                        {branch.phone && (
                          <div className="d-flex align-items-center gap-1">
                            <i className="ti ti-phone text-muted"></i>
                            <span>{branch.phone}</span>
                          </div>
                        )}
                        {branch.email && (
                          <div className="d-flex align-items-center gap-1">
                            <i className="ti ti-mail text-muted"></i>
                            <span className="text-truncate" style={{ maxWidth: '140px' }}>
                              {branch.email}
                            </span>
                          </div>
                        )}
                        {!branch.phone && !branch.email && (
                          <span className="text-muted fst-italic">—</span>
                        )}
                      </div>
                    </td>

                    {/* Counts */}
                    <td>
                      <div className="d-flex gap-1">
                        <Badge
                          bg="primary-subtle"
                          text="primary-emphasis"
                          className="border border-primary-subtle"
                          title="Active Enrolled Students"
                        >
                          <i className="ti ti-school me-1"></i>
                          {branch.student_count || 0}
                        </Badge>
                        <Badge
                          bg="warning-subtle"
                          text="warning-emphasis"
                          className="border border-warning-subtle"
                          title="Assigned Teachers"
                        >
                          <i className="ti ti-user me-1"></i>
                          {branch.teacher_count || 0}
                        </Badge>
                      </div>
                    </td>

                    {/* Status */}
                    <td>
                      {Number(branch.status) === 1 ? (
                        <Badge bg="success-subtle" text="success-emphasis" className="border border-success-subtle">
                          Active
                        </Badge>
                      ) : (
                        <Badge bg="danger-subtle" text="danger-emphasis" className="border border-danger-subtle">
                          Inactive
                        </Badge>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="text-end pe-3">
                      <TableActionMenu
                        menuWidth="205px"
                        items={[
                          isMultiBranchSchool &&
                            branch.is_main_branch !== 1 && {
                              key: 'set-main',
                              label: 'Set as Main Campus',
                              icon: 'ti ti-crown',
                              variant: 'success',
                              onClick: () => handleSetMain(branch),
                            },
                          {
                            key: 'edit',
                            label: 'Edit Campus',
                            icon: 'ti ti-edit',
                            onClick: () => handleOpenEdit(branch),
                          },
                          {
                            key: 'location',
                            label: 'Manage Location',
                            icon: 'ti ti-map-pin',
                            variant: 'primary',
                            onClick: () => handleOpenLocation(branch),
                          },
                          isSuperAdminUser &&
                            isMultiBranchSchool &&
                            branch.is_main_branch !== 1 && {
                              key: 'delete',
                              label: 'Delete Campus',
                              icon: 'ti ti-trash',
                              variant: 'danger',
                              onClick: () => handleOpenDelete(branch),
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
      </Card>

      {/* Add / Edit Branch Modal */}
      <Modal
        show={showModal}
        onHide={() => !submitting && setShowModal(false)}
        centered
        size="xl"
        scrollable
      >
        <Modal.Header closeButton className="border-bottom py-3 px-4 flex-shrink-0">
          <Modal.Title as="h5" className="fw-bold text-dark d-flex align-items-center gap-2">
            <i className="ti ti-building-community text-primary fs-5"></i>
            <span>{modalMode === 'add' ? 'Add New School Campus' : 'Edit Campus Details'}</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4" style={{ overflowY: 'auto', minHeight: 0 }}>
          <Form id="branch-campus-form" onSubmit={handleSubmit}>
            <Row className="g-3">
              {/* Branch Name */}
              <Col xs={12} md={8}>
                <Form.Group controlId="branchNameInput">
                  <Form.Label className="small fw-semibold text-dark">
                    Campus / Branch Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    size="sm"
                    name="branch_name"
                    placeholder="e.g. St. Xavier's North Campus"
                    value={formData.branch_name}
                    onChange={handleChange}
                    required
                  />
                </Form.Group>
              </Col>

              {/* Branch Code */}
              <Col xs={12} md={4}>
                <Form.Group controlId="branchCodeInput">
                  <Form.Label className="small fw-semibold text-dark">
                    Branch Code <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    size="sm"
                    name="branch_code"
                    className="font-monospace text-uppercase"
                    placeholder="e.g. NC-01"
                    value={formData.branch_code}
                    onChange={handleChange}
                    required
                  />
                </Form.Group>
              </Col>

              {/* Principal / Campus Head */}
              <Col xs={12} md={6}>
                <Form.Group controlId="branchHeadSelect">
                  <Form.Label className="small fw-semibold text-dark">
                    Principal / Campus Head
                  </Form.Label>
                  <AppSelect
                    inputId="branchHeadSelect"
                    size="sm"
                    options={headCandidateOptions}
                    value={
                      headCandidateOptions.find(
                        (o) => String(o.value) === String(formData.head_user_id || '')
                      ) || null
                    }
                    isLoading={loadingCandidates}
                    isDisabled={loadingCandidates}
                    placeholder="-- Select Staff Member (Optional) --"
                    onChange={(opt) => {
                      const val = opt ? String(opt.value) : '';
                      const selectedUser = headCandidates.find((c) => String(c.id) === String(val));
                      if (selectedUser) {
                        const userPhone = selectedUser.phone || selectedUser.head_phone || selectedUser.mobile || selectedUser.contact_no || '';
                        const userEmail = selectedUser.email || selectedUser.email_address || '';
                        setFormData((prev) => ({
                          ...prev,
                          head_user_id: val,
                          principal_name: selectedUser.full_name || `${selectedUser.first_name || ''} ${selectedUser.last_name || ''}`.trim(),
                          phone: userPhone,
                          email: userEmail,
                        }));
                      } else {
                        setFormData((prev) => ({
                          ...prev,
                          head_user_id: '',
                          principal_name: '',
                          phone: modalMode === 'edit' ? (selectedBranch?.phone || '') : '',
                          email: modalMode === 'edit' ? (selectedBranch?.email || '') : '',
                        }));
                      }
                    }}
                  />
                  {formData.head_user_id && (() => {
                    const selectedUser = headCandidates.find((c) => String(c.id) === String(formData.head_user_id));
                    const candidateName = selectedUser?.full_name || formData.principal_name;
                    const isFemale = selectedUser?.gender === 2 || selectedUser?.gender === '2' || String(selectedUser?.gender || '').toLowerCase() === 'female';
                    const defAvatar = isFemale ? femaleUserDefault : maleUserDefault;
                    const picUrl = resolveImageUrl(selectedUser?.picture, defAvatar);
                    return (
                      <div className="d-flex align-items-center gap-2 mt-2 p-2 rounded bg-light border">
                        <img
                          src={picUrl}
                          alt={candidateName}
                          className="rounded-circle border flex-shrink-0"
                          style={{ width: '32px', height: '32px', objectFit: 'cover' }}
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = defAvatar;
                          }}
                        />
                        <div>
                          <div className="small fw-bold text-dark">{candidateName}</div>
                          <div className="small text-muted">{selectedUser?.role_name || 'Campus Head'}</div>
                        </div>
                      </div>
                    );
                  })()}
                  <div className="small text-muted mt-1">
                    <i className="ti ti-shield-check text-primary me-1"></i>
                    Assigning a staff member as Campus Head automatically grants them the <strong>Branch Head</strong> role with full operational administrative access scoped strictly to this campus.
                  </div>
                </Form.Group>
              </Col>

              {/* Phone & Email stacked alongside Principal / Campus Head */}
              <Col xs={12} md={6}>
                <div className="d-flex flex-column gap-3">
                  <Form.Group controlId="branchPhoneInput">
                    <Form.Label className="small fw-semibold text-dark d-flex align-items-center justify-content-between">
                      <span>Contact Phone</span>
                      {formData.head_user_id && formData.phone && (
                        <span className="text-muted fw-normal small">
                          <i className="ti ti-check text-success me-1"></i>From Principal
                        </span>
                      )}
                    </Form.Label>
                    <Form.Control
                      type="tel"
                      size="sm"
                      name="phone"
                      placeholder="e.g. +91 98765 43210"
                      value={formData.phone}
                      onChange={handleChange}
                    />
                  </Form.Group>

                  <Form.Group controlId="branchEmailInput">
                    <Form.Label className="small fw-semibold text-dark d-flex align-items-center justify-content-between">
                      <span>Campus Email</span>
                      {formData.head_user_id && formData.email && (
                        <span className="text-muted fw-normal small">
                          <i className="ti ti-check text-success me-1"></i>From Principal
                        </span>
                      )}
                    </Form.Label>
                    <Form.Control
                      type="email"
                      size="sm"
                      name="email"
                      placeholder="e.g. north@school.edu"
                      value={formData.email}
                      onChange={handleChange}
                    />
                  </Form.Group>
                </div>
              </Col>

              {/* Street Address */}
              <Col xs={12} md={8}>
                <Form.Group controlId="branchAddressInput">
                  <Form.Label className="small fw-semibold text-dark">Street Address</Form.Label>
                  <Form.Control
                    type="text"
                    size="sm"
                    name="address"
                    placeholder="Plot 45, Sector 5, Block B"
                    value={formData.address}
                    onChange={handleChange}
                  />
                </Form.Group>
              </Col>

              {/* Pincode */}
              <Col xs={12} md={4}>
                <Form.Group controlId="branchPincodeInput">
                  <Form.Label className="small fw-semibold text-dark">Pincode / Postal Code</Form.Label>
                  <Form.Control
                    type="text"
                    size="sm"
                    name="pincode"
                    placeholder="e.g. 110001"
                    value={formData.pincode}
                    onChange={handleChange}
                  />
                </Form.Group>
              </Col>

              {/* Country */}
              <Col xs={12} md={4}>
                <Form.Group controlId="branchCountrySelect">
                  <Form.Label className="small fw-semibold text-dark">Country</Form.Label>
                  <AppSelect
                    inputId="branchCountrySelect"
                    size="sm"
                    options={countryOptions}
                    value={
                      countryOptions.find((o) => String(o.value) === String(selectedCountryId)) ||
                      null
                    }
                    isLoading={loadingCountries}
                    isDisabled={loadingCountries}
                    placeholder="Select Country"
                    onChange={(opt) => handleCountryChange(opt ? String(opt.value) : '')}
                  />
                </Form.Group>
              </Col>

              {/* State (Dependent on Country) */}
              <Col xs={12} md={4}>
                <Form.Group controlId="branchStateSelect">
                  <Form.Label className="small fw-semibold text-dark">State</Form.Label>
                  <AppSelect
                    inputId="branchStateSelect"
                    size="sm"
                    options={stateOptions}
                    value={
                      stateOptions.find((o) => String(o.value) === String(selectedStateId)) ||
                      null
                    }
                    isLoading={loadingStates}
                    isDisabled={!selectedCountryId || loadingStates}
                    placeholder={!selectedCountryId ? 'Select Country first' : 'Select State'}
                    onChange={(opt) => handleStateChange(opt ? String(opt.value) : '')}
                  />
                </Form.Group>
              </Col>

              {/* City (Dependent on State) */}
              <Col xs={12} md={4}>
                <Form.Group controlId="branchCitySelect">
                  <Form.Label className="small fw-semibold text-dark">City</Form.Label>
                  <AppSelect
                    inputId="branchCitySelect"
                    size="sm"
                    options={cityOptions}
                    value={
                      cityOptions.find((o) => String(o.value) === String(selectedCityId)) || null
                    }
                    isLoading={loadingCities}
                    isDisabled={!selectedStateId || loadingCities}
                    placeholder={!selectedStateId ? 'Select State first' : 'Select City'}
                    onChange={(opt) => handleCityChange(opt ? String(opt.value) : '')}
                  />
                </Form.Group>
              </Col>

              {/* Status */}
              <Col xs={12} md={6}>
                <Form.Group controlId="status">
                  <Form.Label className="small fw-semibold text-dark">
                    Status <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="status"
                    name="status"
                    size="sm"
                    options={BRANCH_STATUS_OPTIONS}
                    value={
                      BRANCH_STATUS_OPTIONS.find(
                        (o) => Number(o.value) === Number(formData.status)
                      ) || BRANCH_STATUS_OPTIONS[0]
                    }
                    onChange={(opt) =>
                      setFormData((p) => ({ ...p, status: opt ? Number(opt.value) : 1 }))
                    }
                    isClearable={false}
                    isSearchable={false}
                    isDisabled={submitting}
                  />
                </Form.Group>
              </Col>

              {/* Main Campus Checkbox */}
              <Col xs={12} md={6} className="d-flex align-items-end pb-1">
                <Form.Check
                  type="switch"
                  id="is_main_branch"
                  name="is_main_branch"
                  label={<span className="small fw-medium text-dark">Designate as Primary Campus</span>}
                  checked={formData.is_main_branch === 1}
                  onChange={handleChange}
                />
              </Col>

              {/* Attendance Location (Teacher App) */}
              <Col xs={12}>
                <div className="border-top pt-3 mt-1">
                  <h6 className="fw-bold text-dark mb-1 d-flex align-items-center gap-2">
                    <i className="ti ti-map-pin text-primary"></i>
                    <span>Attendance Location (Teacher App)</span>
                  </h6>
                  <p className="small text-muted mb-3">
                    Pin the campus on the map and set the radius within which teachers can mark their own attendance.
                  </p>
                  {loadingBranchLocation ? (
                    <div className="text-center py-4 text-muted small">
                      <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                      Loading attendance location...
                    </div>
                  ) : (
                    <BranchLocationPicker
                      value={locationData}
                      onChange={setLocationData}
                      disabled={submitting}
                      initialAddressHint={formAddressHint}
                    />
                  )}
                </div>
              </Col>
            </Row>
          </Form>
        </Modal.Body>
        <Modal.Footer className="border-top py-3 px-4 bg-white d-flex align-items-center justify-content-end gap-2 flex-shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline-secondary"
            className="px-3"
            onClick={() => setShowModal(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="branch-campus-form"
            size="sm"
            variant="primary"
            className="px-3"
            disabled={submitting}
          >
            {submitting ? 'Saving...' : modalMode === 'add' ? 'Create' : 'Update'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Manage Attendance Location Modal */}
      <Modal
        show={showLocationModal}
        onHide={() => !savingLocation && setShowLocationModal(false)}
        centered
        size="xl"
        scrollable
      >
        <Modal.Header closeButton className="border-bottom py-3 px-4 flex-shrink-0">
          <Modal.Title as="h5" className="fw-bold text-dark d-flex align-items-center gap-2">
            <i className="ti ti-map-pin text-primary fs-5"></i>
            <span>Attendance Location{locationBranch ? ` – ${locationBranch.branch_name}` : ''}</span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4" style={{ overflowY: 'auto', minHeight: 0 }}>
          {loadingLocationModal ? (
            <div className="text-center py-5 text-muted small">
              <Spinner animation="border" variant="primary" size="sm" className="me-2" />
              Loading attendance location...
            </div>
          ) : (
            showLocationModal && (
              <BranchLocationPicker
                value={locationModalData}
                onChange={setLocationModalData}
                disabled={savingLocation}
                initialAddressHint={buildAddressHint([
                  locationBranch?.address,
                  locationBranch?.city,
                  locationBranch?.state,
                  locationBranch?.country,
                  locationBranch?.pincode,
                ])}
              />
            )
          )}
        </Modal.Body>
        <Modal.Footer className="border-top py-3 px-4 bg-white d-flex align-items-center justify-content-end gap-2 flex-shrink-0">
          <Button
            type="button"
            size="sm"
            variant="outline-secondary"
            className="px-3"
            onClick={() => setShowLocationModal(false)}
            disabled={savingLocation}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            variant="primary"
            className="px-3"
            onClick={handleSaveLocation}
            disabled={savingLocation || loadingLocationModal}
          >
            {savingLocation ? 'Saving...' : 'Update'}
          </Button>
        </Modal.Footer>
      </Modal>

      {/* 3-Step Super Admin Permanent Branch Deletion Modal */}
      <Modal show={showDeleteModal} onHide={handleCloseDeleteModal} centered>
        <Modal.Header closeButton={!requestingDeleteOtp && !deleting} className="border-bottom py-3 px-4">
          <Modal.Title as="h5" className="fw-bold text-danger d-flex align-items-center gap-2">
            <i className="ti ti-alert-triangle fs-5"></i>
            <span>
              {deleteStep === 'warning'
                ? 'Permanent Branch Deletion Warning'
                : deleteStep === 'password'
                ? 'Step 1 of 2: Verify Super Admin Password'
                : 'Step 2 of 2: Enter 6-Digit Confirmation OTP'}
            </span>
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4">
          {deleteStep === 'warning' && (
            <div>
              <div className="p-3 rounded-3 bg-danger-subtle border border-danger-subtle mb-3">
                <h6 className="fw-bold text-danger mb-1">
                  You are about to permanently delete &quot;{branchToDelete?.branch_name}&quot; (
                  {branchToDelete?.branch_code})
                </h6>
                <p className="small text-dark mb-0">
                  Deleting this branch will <strong>permanently delete</strong> the branch along with{' '}
                  <strong>all students, teachers, staff, classes, fee records, attendance records, and all campus data</strong>{' '}
                  belonging to this branch. This action cannot be undone.
                </p>
              </div>

              <Row className="g-2 mb-4 text-center">
                <Col xs={4}>
                  <div className="p-2 rounded bg-light border">
                    <div className="fs-5 fw-bold text-dark">{branchToDelete?.student_count || 0}</div>
                    <div className="small text-muted">Students</div>
                  </div>
                </Col>
                <Col xs={4}>
                  <div className="p-2 rounded bg-light border">
                    <div className="fs-5 fw-bold text-dark">{branchToDelete?.teacher_count || 0}</div>
                    <div className="small text-muted">Teachers</div>
                  </div>
                </Col>
                <Col xs={4}>
                  <div className="p-2 rounded bg-light border">
                    <div className="fs-5 fw-bold text-dark">{branchToDelete?.class_count || 0}</div>
                    <div className="small text-muted">Classes</div>
                  </div>
                </Col>
              </Row>

              <div className="d-flex justify-content-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  className="px-3"
                  onClick={handleCloseDeleteModal}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  className="px-3 fw-semibold"
                  onClick={() => setDeleteStep('password')}
                >
                  I Understand, Continue
                </Button>
              </div>
            </div>
          )}

          {deleteStep === 'password' && (
            <Form onSubmit={handleRequestDeleteOtp}>
              <p className="small text-muted mb-3">
                To confirm permanent deletion of{' '}
                <strong className="text-dark">&quot;{branchToDelete?.branch_name}&quot;</strong> and all its records,
                please enter your <strong>Super Admin account password</strong>. We will send a 6-digit
                confirmation OTP to your registered email address.
              </p>

              <Form.Group className="mb-3" controlId="deleteBranchPassword">
                <Form.Label className="small fw-semibold text-dark">
                  Super Admin Password <span className="text-danger">*</span>
                </Form.Label>
                <Form.Control
                  type="password"
                  placeholder="Enter your account password"
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  disabled={requestingDeleteOtp}
                  autoFocus
                  required
                />
              </Form.Group>

              <div className="d-flex justify-content-between align-items-center pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  className="px-3"
                  onClick={() => setDeleteStep('warning')}
                  disabled={requestingDeleteOtp}
                >
                  Back
                </Button>
                <div className="d-flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-secondary"
                    className="px-3"
                    onClick={handleCloseDeleteModal}
                    disabled={requestingDeleteOtp}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant="danger"
                    className="px-3 fw-semibold"
                    disabled={requestingDeleteOtp}
                  >
                    {requestingDeleteOtp ? 'Verifying & Sending OTP...' : 'Verify Password & Send OTP'}
                  </Button>
                </div>
              </div>
            </Form>
          )}

          {deleteStep === 'otp' && (
            <Form onSubmit={handleConfirmDelete}>
              <div className="p-3 rounded-3 bg-light border mb-3">
                <p className="small text-dark mb-0">
                  A 6-digit confirmation OTP has been sent to{' '}
                  <strong>{deleteOtpMeta?.maskedEmail || 'your registered email'}</strong>.
                </p>
              </div>

              <Form.Group className="mb-3" controlId="deleteBranchOtp">
                <Form.Label className="small fw-semibold text-dark">
                  Enter 6-Digit OTP <span className="text-danger">*</span>
                </Form.Label>
                <Form.Control
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  className="font-monospace text-center fs-5 fw-bold"
                  style={{ letterSpacing: '6px' }}
                  placeholder="••••••"
                  value={deleteOtp}
                  onChange={(e) => setDeleteOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  disabled={deleting}
                  autoFocus
                  required
                />
              </Form.Group>

              <div className="d-flex justify-content-between align-items-center pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  className="px-3"
                  onClick={() => setDeleteStep('password')}
                  disabled={deleting}
                >
                  Back
                </Button>
                <div className="d-flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-secondary"
                    className="px-3"
                    onClick={handleCloseDeleteModal}
                    disabled={deleting}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    size="sm"
                    variant="danger"
                    className="px-3 fw-semibold"
                    disabled={deleting || deleteOtp.length !== 6}
                  >
                    {deleting ? 'Permanently Deleting...' : 'Verify OTP & Delete Branch'}
                  </Button>
                </div>
              </div>
            </Form>
          )}
        </Modal.Body>
      </Modal>
    </div>
  );
};

export default BranchManagement;
