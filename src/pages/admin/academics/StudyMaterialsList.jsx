import React, { useEffect, useState, useRef, useMemo } from 'react';
import { confirmAction } from '../../../utils/confirmModal';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  Badge,
  Button,
  ButtonGroup,
  Card,
  Col,
  Form,
  InputGroup,
  ListGroup,
  Modal,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchStudyMaterialsApi,
  fetchMaterialTypesApi,
  createMaterialTypeApi,
  updateMaterialTypeApi,
  deleteMaterialTypeApi,
  createStudyMaterialApi,
  updateStudyMaterialApi,
  toggleStudyMaterialStatusApi,
  deleteStudyMaterialApi,
  fetchClassesApi,
  fetchSectionsApi,
  fetchSubjectsApi,
  fetchAcademicYearsApi,
} from '../../../api/adminAcademic.api';
import {
  fetchTeacherStudyMaterialsApi,
  fetchTeacherMaterialTypesApi,
  createTeacherMaterialTypeApi,
  updateTeacherMaterialTypeApi,
  deleteTeacherMaterialTypeApi,
  createTeacherStudyMaterialApi,
  updateTeacherStudyMaterialApi,
  deleteTeacherStudyMaterialApi,
  toggleTeacherStudyMaterialStatusApi,
  fetchTeacherClassesApi,
  fetchTeacherSectionsApi,
  fetchTeacherSubjectsApi,
  fetchTeacherAcademicYearsApi,
} from '../../../api/teacherAcademic.api';
import { uploadFileApi } from '../../../api/upload.api';
import { resolveImageUrl, getApiBaseUrl } from '../../../utils/url.util';
import {
  shouldAttachAdminBranchHeader,
  getAdminBranchHeaderValue,
  getPortalTypeHeader,
} from '../../../utils/branchHeader.util';
import TableActionMenu from '../../../components/common/TableActionMenu';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import AppSelect from '../../../components/common/AppSelect';
import RichTextEditor from '../../../components/common/RichTextEditor';
import RichTextViewer from '../../../components/common/RichTextViewer';
import { isRichTextEmpty } from '../../../utils/richText.util';

const FILTER_STATUS_OPTIONS = [
  { value: '1', label: 'Active' },
  { value: '2', label: 'Inactive' },
];

const MODAL_STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const formatFileSize = (bytes) => {
  const sz = Number(bytes) || 0;
  if (sz >= 1048576) {
    return (sz / 1048576).toFixed(2) + ' MB';
  } else if (sz >= 1024) {
    return (sz / 1024).toFixed(2) + ' KB';
  }
  return sz + ' B';
};

const StudyMaterialsList = () => {
  const isTeacher = typeof window !== 'undefined' && window.location.pathname.startsWith('/teacher');
  const basePath = isTeacher ? '/teacher' : '/admin';

  const { teacher } = useSelector((state) => state.teacherAuth || {});
  const currentTeacherId = teacher?.id || teacher?.teacher_id || teacher?.userId;
  const teacherBranchId = teacher?.branch_id || teacher?.branchId || null;

  const getEffectiveBranchId = () => {
    if (isTeacher) {
      return teacherBranchId || undefined;
    }
    const activeBranch = typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null;
    return activeBranch && activeBranch !== 'all' ? activeBranch : undefined;
  };

  const [materials, setMaterials] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeScope, setActiveScope] = useState('all'); // 'all' | 'my_uploads'

  // Masters from Live API
  const [academicYears, setAcademicYears] = useState([]);
  const [materialTypes, setMaterialTypes] = useState([]);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [subjects, setSubjects] = useState([]);

  // Filter State
  const [filters, setFilters] = useState({
    academic_year_id: '',
    material_type_id: '',
    class_id: '',
    section_id: '',
    subject_id: '',
    status: '',
    search: '',
  });

  const [appliedFilters, setAppliedFilters] = useState({
    academic_year_id: '',
    material_type_id: '',
    class_id: '',
    section_id: '',
    subject_id: '',
    status: '',
    search: '',
  });

  const [filterCollapse, setFilterCollapse] = useState(true);

  // Server-Level Pagination & Search
  const [perPage, setPerPage] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [tableSearch, setTableSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [activeDropdownId, setActiveDropdownId] = useState(null);

  // Modals State
  const [viewMaterial, setViewMaterial] = useState(null);
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  // Material Types Management Modal
  const [showTypesModal, setShowTypesModal] = useState(false);
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeDesc, setNewTypeDesc] = useState('');
  const [editingTypeId, setEditingTypeId] = useState(null);

  // Add / Edit Form State
  const [formData, setFormData] = useState({
    title: '',
    chapter: '',
    description: '',
    academic_year_id: '',
    material_type_id: '',
    class_id: '',
    section_id: '',
    subject_id: '',
    attachment_url: '',
    attachment_name: '',
    allow_download: 1,
    status: 1,
  });
  const [submitting, setSubmitting] = useState(false);
  const [modalFile, setModalFile] = useState(null);

  // Cascaded sections/subjects for modal form
  const [formSections, setFormSections] = useState([]);
  const [formSubjects, setFormSubjects] = useState([]);

  const dropdownRef = useRef(null);

  useEffect(() => {
    loadMasters();
    loadMaterials(1, 10, {
      academic_year_id: '',
      material_type_id: '',
      class_id: '',
      section_id: '',
      subject_id: '',
      status: '',
      search: '',
    }, '');

    const handleBranchChange = () => {
      loadMasters();
      loadMaterials(1, perPage, appliedFilters, tableSearch);
    };

    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, [teacherBranchId]);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setActiveDropdownId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadMasters = async () => {
    try {
      const fetchAcademicYears = isTeacher ? fetchTeacherAcademicYearsApi : fetchAcademicYearsApi;
      const fetchMaterialTypes = isTeacher ? fetchTeacherMaterialTypesApi : fetchMaterialTypesApi;
      const fetchClasses = isTeacher ? fetchTeacherClassesApi : fetchClassesApi;
      const fetchSections = isTeacher ? fetchTeacherSectionsApi : fetchSectionsApi;
      const fetchSubjects = isTeacher ? fetchTeacherSubjectsApi : fetchSubjectsApi;

      const branchParam = getEffectiveBranchId();
      const mtParams = branchParam ? { limit: 100, branch_id: branchParam } : { limit: 100 };

      const [ayRes, mtRes, clsRes, secRes, subRes] = await Promise.all([
        fetchAcademicYears().catch(() => ({ data: [] })),
        fetchMaterialTypes(mtParams).catch(() => ({ data: [] })),
        fetchClasses(branchParam ? { branch_id: branchParam } : {}).catch(() => ({ data: [] })),
        fetchSections().catch(() => ({ data: [] })),
        fetchSubjects(branchParam ? { branch_id: branchParam } : {}).catch(() => ({ data: [] })),
      ]);

      const ayList = Array.isArray(ayRes?.data) ? ayRes.data : Array.isArray(ayRes) ? ayRes : [];
      setAcademicYears(ayList);

      const mtList = Array.isArray(mtRes?.data?.material_types)
        ? mtRes.data.material_types
        : Array.isArray(mtRes?.data)
        ? mtRes.data
        : [];
      setMaterialTypes(mtList);

      const clsList = Array.isArray(clsRes?.data) ? clsRes.data : Array.isArray(clsRes) ? clsRes : [];
      setClasses(clsList);

      const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
      setSections(secList);

      const subList = Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : [];
      setSubjects(subList);
    } catch (err) {
      console.warn('Error loading prerequisites:', err);
    }
  };

  const loadMaterials = async (page = currentPage, limit = perPage, filterObj = appliedFilters, searchVal = tableSearch) => {
    try {
      setLoading(true);
      const queryParams = {
        page: Number(page) || 1,
        limit: Number(limit) || 10,
      };

      // Scope support (all vs my_uploads)
      const effectiveScope = filterObj.scope !== undefined ? filterObj.scope : activeScope;
      if (isTeacher && effectiveScope === 'my_uploads') {
        queryParams.scope = 'my_uploads';
      }

      // Only attach defined, non-empty filter parameters
      if (filterObj.academic_year_id && String(filterObj.academic_year_id).trim() !== '') {
        queryParams.academic_year_id = filterObj.academic_year_id;
      }
      if (filterObj.material_type_id && String(filterObj.material_type_id).trim() !== '') {
        queryParams.material_type_id = filterObj.material_type_id;
      }
      if (filterObj.class_id && String(filterObj.class_id).trim() !== '') {
        queryParams.class_id = filterObj.class_id;
      }
      if (filterObj.section_id && String(filterObj.section_id).trim() !== '') {
        queryParams.section_id = filterObj.section_id;
      }
      if (filterObj.subject_id && String(filterObj.subject_id).trim() !== '') {
        queryParams.subject_id = filterObj.subject_id;
      }
      if (filterObj.status && String(filterObj.status).trim() !== '') {
        queryParams.status = filterObj.status;
      }
      const combinedSearch = (searchVal && searchVal.trim()) || (filterObj.search && filterObj.search.trim()) || '';
      if (combinedSearch) {
        queryParams.search = combinedSearch;
      }

      const effectiveBranch = getEffectiveBranchId();
      if (effectiveBranch) {
        queryParams.branch_id = effectiveBranch;
      }

      const fetchStudyMaterials = isTeacher ? fetchTeacherStudyMaterialsApi : fetchStudyMaterialsApi;
      const res = await fetchStudyMaterials(queryParams).catch(() => null);

      const data = res?.data;
      const list = Array.isArray(data?.study_materials)
        ? data.study_materials
        : Array.isArray(data)
        ? data
        : [];

      setMaterials(list);
      const total = data?.total !== undefined ? Number(data.total) : list.length;
      const tPages = data?.totalPages !== undefined ? Number(data.totalPages) : Math.ceil(total / limit) || 1;
      setTotalRecords(total);
      setTotalPages(tPages);
    } catch (err) {
      console.warn('Error fetching study materials:', err);
      setMaterials([]);
      setTotalRecords(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  };

  const handleScopeChange = (newScope) => {
    setActiveScope(newScope);
    setCurrentPage(1);
    loadMaterials(1, perPage, { ...appliedFilters, scope: newScope }, tableSearch);
  };

  // Filter Handlers
  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const handleFilterClassChange = (classId) => {
    setFilters((prev) => ({
      ...prev,
      class_id: classId,
      section_id: '',
      subject_id: '',
    }));
  };

  // Dynamically load sections and subjects when filter class_id changes
  const [filterSections, setFilterSections] = useState([]);
  const [filterSubjects, setFilterSubjects] = useState([]);
  const [filterCascadingLoading, setFilterCascadingLoading] = useState(false);

  useEffect(() => {
    if (!filters.class_id) {
      setFilterSections([]);
      setFilterSubjects([]);
      setFilterCascadingLoading(false);
      return;
    }
    const loadDynamicClassMasters = async () => {
      try {
        setFilterCascadingLoading(true);
        const fetchSections = isTeacher ? fetchTeacherSectionsApi : fetchSectionsApi;
        const fetchSubjects = isTeacher ? fetchTeacherSubjectsApi : fetchSubjectsApi;
        const [secRes, subRes] = await Promise.all([
          fetchSections(filters.class_id).catch(() => ({ data: [] })),
          fetchSubjects({ classId: filters.class_id }).catch(() => ({ data: [] })),
        ]);
        const secList = Array.isArray(secRes?.data) ? secRes.data : Array.isArray(secRes) ? secRes : [];
        const subList = Array.isArray(subRes?.data) ? subRes.data : Array.isArray(subRes) ? subRes : [];
        setFilterSections(secList.filter((s) => s.status === undefined || s.status === null || Number(s.status) === 1));
        setFilterSubjects(subList.filter((s) => s.status === undefined || s.status === null || Number(s.status) === 1));
      } catch (err) {
        console.error('Error loading filter sections/subjects:', err);
      } finally {
        setFilterCascadingLoading(false);
      }
    };
    loadDynamicClassMasters();
  }, [filters.class_id]);

  const handleApplyFilter = (e) => {
    if (e) e.preventDefault();
    setAppliedFilters({ ...filters });
    setCurrentPage(1);
    loadMaterials(1, perPage, filters, tableSearch);
  };

  const handleResetFilter = () => {
    const emptyFilters = {
      academic_year_id: '',
      material_type_id: '',
      class_id: '',
      section_id: '',
      subject_id: '',
      status: '',
      search: '',
    };
    setFilters(emptyFilters);
    setAppliedFilters(emptyFilters);
    setFilterSections([]);
    setFilterSubjects([]);
    setTableSearch('');
    setCurrentPage(1);
    loadMaterials(1, perPage, emptyFilters, '');
  };

  // Debounced search on tableSearch or filters.search
  useEffect(() => {
    const timer = setTimeout(() => {
      loadMaterials(1, perPage, appliedFilters, tableSearch);
    }, 350);
    return () => clearTimeout(timer);
  }, [tableSearch]);

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages || newPage === currentPage) return;
    setCurrentPage(newPage);
    loadMaterials(newPage, perPage, appliedFilters, tableSearch);
  };

  const handlePerPageChange = (newLimit) => {
    setPerPage(newLimit);
    setCurrentPage(1);
    loadMaterials(1, newLimit, appliedFilters, tableSearch);
  };

  const handleTableSearchChange = (e) => {
    const val = e.target.value;
    setTableSearch(val);
    setCurrentPage(1);
  };

  // Cascaded sections and subjects for main filter
  const displayedSections = filterSections.length > 0 ? filterSections : sections.filter(
    (s) => (s.status === undefined || s.status === null || Number(s.status) === 1) &&
      (!filters.class_id || String(s.class_id) === String(filters.class_id))
  );

  const displayedSubjects = filterSubjects.length > 0 ? filterSubjects : subjects.filter(
    (s) => (s.status === undefined || s.status === null || Number(s.status) === 1) &&
      (!filters.class_id || !s.class_id || String(s.class_id) === String(filters.class_id))
  );

  // Toggle Status
  const handleToggleStatus = async (id, currentStatus, material) => {
    if (
      isTeacher &&
      material &&
      (material.uploader_type !== 'teacher' ||
        Number(material.uploaded_by) !== Number(currentTeacherId))
    ) {
      toast.warning('You can only change the status of study materials you uploaded.');
      return;
    }
    try {
      const toggleStatusApi = isTeacher ? toggleTeacherStudyMaterialStatusApi : toggleStudyMaterialStatusApi;
      const res = await toggleStatusApi(id);
      const nextStatus = res?.data?.status !== undefined ? Number(res.data.status) : (Number(currentStatus) === 1 ? 2 : 1);
      setMaterials((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status: nextStatus } : m))
      );
      toast.success('Status updated successfully.');
    } catch (err) {
      toast.error(err.message || 'Failed to toggle status.');
    }
  };

  // Delete Action
  const handleDeleteClick = (material) => {
    const matId = typeof material === 'object' ? material.id : material;
    const matObj = typeof material === 'object' ? material : materials.find((m) => m.id === matId);

    if (
      isTeacher &&
      matObj &&
      (matObj.uploader_type !== 'teacher' ||
        Number(matObj.uploaded_by) !== Number(currentTeacherId))
    ) {
      toast.warning('You can only delete study materials you uploaded.');
      return;
    }
    setDeletingId(matId);
    setShowDeleteModal(true);
    setActiveDropdownId(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingId) return;
    try {
      const deleteStudyMaterial = isTeacher ? deleteTeacherStudyMaterialApi : deleteStudyMaterialApi;
      await deleteStudyMaterial(deletingId);
      setMaterials((prev) => prev.filter((m) => m.id !== deletingId));
      toast.success('Study material deleted successfully.');
      loadMaterials(currentPage, perPage, appliedFilters, tableSearch);
    } catch (err) {
      toast.error(err.message || 'Failed to delete study material.');
    } finally {
      setShowDeleteModal(false);
      setDeletingId(null);
    }
  };

  // Select All Checkbox
  const handleSelectAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(materials.map((m) => m.id));
    } else {
      setSelectedIds([]);
    }
  };

  const handleSelectItem = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  // Open Add / Edit Modal
  const handleOpenAddModal = () => {
    setEditingMaterial(null);
    setModalFile(null);
    const activeClasses = classes.filter((c) => c.status === undefined || Number(c.status) === 1);
    const firstClassId = activeClasses[0]?.id ? String(activeClasses[0].id) : '';
    const currentYear =
      academicYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
      academicYears[0];
    setFormData({
      title: '',
      chapter: '',
      description: '',
      academic_year_id: currentYear?.id ? String(currentYear.id) : '',
      material_type_id: materialTypes[0]?.id ? String(materialTypes[0].id) : '',
      class_id: firstClassId,
      section_id: '',
      subject_id: '',
      attachment_url: '',
      attachment_name: '',
      publish_date: new Date().toISOString().split('T')[0],
      allow_download: 1,
      status: 1,
    });
    setFormSections(
      sections.filter(
        (s) =>
          String(s.class_id) === String(firstClassId) &&
          (s.status === undefined || Number(s.status) === 1)
      )
    );
    setFormSubjects(
      subjects.filter(
        (s) =>
          (!s.class_id || String(s.class_id) === String(firstClassId)) &&
          (s.status === undefined || Number(s.status) === 1)
      )
    );
    setShowAddEditModal(true);
  };

  const handleOpenEditModal = (material) => {
    setEditingMaterial(material);
    setModalFile(null);
    const currentYear =
      academicYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
      academicYears[0];
    setFormData({
      title: material.title || '',
      chapter: material.chapter || '',
      description: material.description || '',
      academic_year_id: material.academic_year_id ? String(material.academic_year_id) : (currentYear?.id ? String(currentYear.id) : ''),
      material_type_id: material.material_type_id ? String(material.material_type_id) : (materialTypes[0]?.id ? String(materialTypes[0].id) : ''),
      class_id: material.class_id || '',
      section_id: material.section_id || '',
      subject_id: material.subject_id || '',
      attachment_url: material.attachment || '',
      attachment_name: material.attachment_original_name || material.attachment_name || '',
      attachment_size: material.attachment_size || '',
      attachment_extension: material.attachment_extension || '',
      publish_date: material.publish_date ? material.publish_date.split('T')[0] : new Date().toISOString().split('T')[0],
      allow_download: material.allow_download !== undefined ? Number(material.allow_download) : 1,
      status: material.status !== undefined ? Number(material.status) : 1,
    });
    const clsId = material.class_id;
    setFormSections(
      sections.filter(
        (s) =>
          String(s.class_id) === String(clsId) &&
          (s.status === undefined || Number(s.status) === 1)
      )
    );
    setFormSubjects(
      subjects.filter(
        (s) =>
          (!s.class_id || String(s.class_id) === String(clsId)) &&
          (s.status === undefined || Number(s.status) === 1)
      )
    );
    setShowAddEditModal(true);
    setActiveDropdownId(null);
  };

  const handleModalClassChange = (classId) => {
    setFormData((prev) => ({
      ...prev,
      class_id: classId,
      section_id: '',
      subject_id: '',
    }));
    setFormSections(
      sections.filter(
        (s) =>
          String(s.class_id) === String(classId) &&
          (s.status === undefined || Number(s.status) === 1)
      )
    );
    setFormSubjects(
      subjects.filter(
        (s) =>
          (!s.class_id || String(s.class_id) === String(classId)) &&
          (s.status === undefined || Number(s.status) === 1)
      )
    );
  };

  const handleModalSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Please provide a title.');
      return;
    }
    if (!formData.class_id) {
      toast.error('Please select a class.');
      return;
    }
    if (!formData.subject_id) {
      toast.error('Please select a subject.');
      return;
    }

    try {
      setSubmitting(true);

      let finalAttachment = editingMaterial ? (formData.attachment_url || null) : null;
      let finalOriginalName = editingMaterial ? (formData.attachment_name || null) : null;
      let finalSize = editingMaterial ? (formData.attachment_size || null) : null;
      let finalExtension = editingMaterial ? (formData.attachment_extension || null) : null;

      if (modalFile) {
        const uploadRes = await uploadFileApi(modalFile, 'study_material');
        if (uploadRes?.data?.file_path) {
          finalAttachment = uploadRes.data.file_path;
          finalOriginalName = uploadRes.data.file_name || modalFile.name;
          finalSize = uploadRes.data.size || modalFile.size;
          finalExtension = (uploadRes.data.file_name || modalFile.name).split('.').pop() || 'pdf';
        }
      }

      const effectiveBranch = getEffectiveBranchId();
      const payload = {
        title: formData.title.trim(),
        chapter: formData.chapter.trim(),
        description: isRichTextEmpty(formData.description) ? '' : formData.description.trim(),
        academic_year_id: formData.academic_year_id || undefined,
        material_type_id: formData.material_type_id || undefined,
        class_id: formData.class_id,
        section_id: formData.section_id || null,
        subject_id: formData.subject_id,
        attachment: finalAttachment,
        attachment_original_name: finalOriginalName,
        attachment_size: finalSize,
        attachment_extension: finalExtension,
        publish_date: formData.publish_date || new Date().toISOString().split('T')[0],
        allow_download: Number(formData.allow_download) || 1,
        status: Number(formData.status) || 1,
        ...(effectiveBranch ? { branch_id: Number(effectiveBranch) } : {}),
      };

      if (editingMaterial) {
        const updateStudyMaterial = isTeacher ? updateTeacherStudyMaterialApi : updateStudyMaterialApi;
        await updateStudyMaterial(editingMaterial.id, payload);
        toast.success('Study material updated successfully.');
      } else {
        const createStudyMaterial = isTeacher ? createTeacherStudyMaterialApi : createStudyMaterialApi;
        await createStudyMaterial(payload);
        toast.success('Study material added successfully.');
      }
      setShowAddEditModal(false);
      setModalFile(null);
      loadMaterials(1, perPage, appliedFilters, tableSearch);
    } catch (err) {
      toast.error(err.message || 'Failed to save study material.');
    } finally {
      setSubmitting(false);
    }
  };

  // Material Types Management
  const handleSaveMaterialType = async (e) => {
    e.preventDefault();
    if (!newTypeName.trim()) {
      toast.error('Material type name is required.');
      return;
    }

    try {
      const effectiveBranch = getEffectiveBranchId();
      if (editingTypeId) {
        const updateMaterialType = isTeacher ? updateTeacherMaterialTypeApi : updateMaterialTypeApi;
        await updateMaterialType(editingTypeId, {
          material_type_name: newTypeName.trim(),
          description: newTypeDesc.trim(),
          ...(effectiveBranch ? { branch_id: Number(effectiveBranch) } : {}),
        });

        await loadMasters();
        toast.success('Material type updated.');
        setEditingTypeId(null);
      } else {
        const createMaterialType = isTeacher ? createTeacherMaterialTypeApi : createMaterialTypeApi;
        await createMaterialType({
          material_type_name: newTypeName.trim(),
          description: newTypeDesc.trim(),
          status: 1,
          ...(effectiveBranch ? { branch_id: Number(effectiveBranch) } : {}),
        });

        await loadMasters();
        toast.success('Material type added.');
      }
      setNewTypeName('');
      setNewTypeDesc('');
    } catch (err) {
      toast.error(err.message || 'Failed to save material type.');
    }
  };

  const handleDeleteMaterialType = async (id) => {
    if (!(await confirmAction({ title: 'Delete Material Type', message: 'Are you sure you want to delete this material type?', confirmText: 'Yes, Delete', variant: 'danger' }))) return;
    try {
      const deleteMaterialType = isTeacher ? deleteTeacherMaterialTypeApi : deleteMaterialTypeApi;
      await deleteMaterialType(id);
      setMaterialTypes((prev) => prev.filter((t) => t.id !== id));
      toast.success('Material type removed.');
    } catch (err) {
      toast.error(err.message || 'Failed to remove material type.');
    }
  };

  const handleDownloadAttachment = async (e, material) => {
    if (e) e.preventDefault();
    if (!material?.attachment) {
      toast.info('No attachment available for this study material.');
      return;
    }

    const filename =
      material.attachment_original_name ||
      (material.title
        ? `${material.title.replace(/[^a-zA-Z0-9_\-\. ]/g, '_')}.${material.attachment_extension || 'pdf'}`
        : 'study_material.pdf');

    const token = isTeacher
      ? localStorage.getItem('teacher_token') || ''
      : localStorage.getItem('admin_token') || localStorage.getItem('token') || '';
    const downloadPath = isTeacher
      ? `/teacher/academics/study-materials/download/${material.id}`
      : `/admin/academics/study-materials/download/${material.id}`;
    const apiDownloadUrl = `${getApiBaseUrl()}${downloadPath}`;
    const staticUrl = resolveImageUrl(material.attachment);

    try {
      const portalTypeHeader = getPortalTypeHeader();
      const adminBranchId =
        !isTeacher && shouldAttachAdminBranchHeader(downloadPath)
          ? getAdminBranchHeaderValue()
          : null;

      // 1. Try server download endpoint
      const res = await fetch(apiDownloadUrl, {
        credentials: 'include',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(portalTypeHeader ? { 'X-Portal-Type': portalTypeHeader } : {}),
          ...(adminBranchId ? { 'X-Branch-Id': adminBranchId } : {}),
        },
      });

      if (res.ok) {
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('text/html')) {
          const blob = await res.blob();
          const blobUrl = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = blobUrl;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(blobUrl);
          return;
        }
      }

      // 2. Try direct static URL from backend
      if (staticUrl) {
        const staticRes = await fetch(staticUrl);
        if (staticRes.ok) {
          const contentType = staticRes.headers.get('content-type') || '';
          if (!contentType.includes('text/html')) {
            const blob = await staticRes.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = blobUrl;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(blobUrl);
            return;
          }
        }
      }

      toast.error('The attached file could not be found on the server.');
    } catch (err) {
      if (staticUrl) {
        window.open(staticUrl, '_blank');
      } else {
        toast.error('Failed to download file.');
      }
    }
  };

  const activeAcademicYearOptions = useMemo(
    () =>
      academicYears
        .filter((ay) => ay.status === undefined || ay.status === null || Number(ay.status) === 1)
        .map((ay) => ({
          value: String(ay.id),
          label: ay.academic_year || ay.year || `Year ${ay.id}`,
        })),
    [academicYears]
  );

  const allAcademicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year || ay.year || `Year ${ay.id}`,
      })),
    [academicYears]
  );

  const activeMaterialTypeOptions = useMemo(
    () =>
      materialTypes
        .filter((mt) => mt.status === undefined || mt.status === null || Number(mt.status) === 1)
        .map((mt) => ({
          value: String(mt.id),
          label: mt.material_type_name || `Type ${mt.id}`,
        })),
    [materialTypes]
  );

  const allMaterialTypeOptions = useMemo(
    () =>
      materialTypes.map((mt) => ({
        value: String(mt.id),
        label: mt.material_type_name || `Type ${mt.id}`,
      })),
    [materialTypes]
  );

  const activeClassOptions = useMemo(
    () =>
      classes
        .filter((cls) => cls.status === undefined || cls.status === null || Number(cls.status) === 1)
        .map((cls) => ({
          value: String(cls.id),
          label: cls.class_name || `Class ${cls.id}`,
        })),
    [classes]
  );

  const allClassOptions = useMemo(
    () =>
      classes.map((cls) => ({
        value: String(cls.id),
        label: cls.class_name || `Class ${cls.id}`,
      })),
    [classes]
  );

  const filterSectionOptions = useMemo(
    () =>
      displayedSections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || `Section ${sec.id}`,
      })),
    [displayedSections]
  );

  const filterSubjectOptions = useMemo(
    () =>
      displayedSubjects.map((sub) => ({
        value: String(sub.id),
        label: sub.subject_name || `Subject ${sub.id}`,
      })),
    [displayedSubjects]
  );

  const formSectionOptions = useMemo(
    () =>
      formSections.map((sec) => ({
        value: String(sec.id),
        label: sec.section_name || `Section ${sec.id}`,
      })),
    [formSections]
  );

  const formSubjectOptions = useMemo(
    () =>
      formSubjects.map((sub) => ({
        value: String(sub.id),
        label: sub.subject_name || `Subject ${sub.id}`,
      })),
    [formSubjects]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3">
        <div className="my-auto mb-2">
          <h3 className="mb-1 fw-bold">Study Material List</h3>
          <nav>
            <ol className="breadcrumb mb-0">
              <li className="breadcrumb-item">
                <Link to={`${basePath}/dashboard`}>Dashboard</Link>
              </li>
              <li className="breadcrumb-item">Academic</li>
              <li className="breadcrumb-item">Study Material</li>
              <li className="breadcrumb-item active" aria-current="page">
                All Study Material
              </li>
            </ol>
          </nav>
        </div>

        <div className="d-flex my-xl-auto align-items-center flex-wrap gap-2">
          <Button
            variant="outline-primary"
            onClick={handleResetFilter}
            disabled={loading}
            title="Refresh / Reset"
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>

          <Button
            variant="outline-secondary"
            className="d-flex align-items-center"
            onClick={() => setShowTypesModal(true)}
          >
            <i className="ti ti-category me-2"></i>Material Types
          </Button>

          <Link
            to={`${basePath}/academics/study-materials/add`}
            className="btn btn-primary d-flex align-items-center"
          >
            <i className="ti ti-plus me-1"></i>Add
          </Link>
        </div>
      </div>
      {/* /Page Header */}

      {/* Filter Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header
          className="bg-white d-flex align-items-center justify-content-between py-3"
          style={{ cursor: 'pointer' }}
          onClick={() => setFilterCollapse(!filterCollapse)}
        >
          <Card.Title as="h5" className="mb-0 fw-bold">
            Filter Study Material
          </Card.Title>
          <Button
            type="button"
            variant="light"
            size="sm"
            className="border rounded-circle"
            aria-expanded={filterCollapse}
          >
            <i className={`ti ${filterCollapse ? 'ti-chevron-up' : 'ti-chevron-down'}`}></i>
          </Button>
        </Card.Header>

        {filterCollapse && (
          <Card.Body>
            <Form onSubmit={handleApplyFilter} id="filterForm">
              <Row className="g-3">
                <Col md={3}>
                  <Form.Group controlId="filter_academic_year_id">
                    <Form.Label className="fw-semibold">Academic Year</Form.Label>
                    <AppSelect
                      id="filter_academic_year_id"
                      options={activeAcademicYearOptions}
                      value={
                        activeAcademicYearOptions.find(
                          (opt) => String(opt.value) === String(filters.academic_year_id)
                        ) || null
                      }
                      onChange={(opt) =>
                        setFilters((prev) => ({
                          ...prev,
                          academic_year_id: opt?.value ?? '',
                        }))
                      }
                      placeholder="All Academic Years"
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="filter_material_type_id">
                    <Form.Label className="fw-semibold">Material Type</Form.Label>
                    <AppSelect
                      id="filter_material_type_id"
                      options={activeMaterialTypeOptions}
                      value={
                        activeMaterialTypeOptions.find(
                          (opt) => String(opt.value) === String(filters.material_type_id)
                        ) || null
                      }
                      onChange={(opt) =>
                        setFilters((prev) => ({
                          ...prev,
                          material_type_id: opt?.value ?? '',
                        }))
                      }
                      placeholder="All Material Types"
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="filter_class_id">
                    <Form.Label className="fw-semibold">Class</Form.Label>
                    <AppSelect
                      id="filter_class_id"
                      options={activeClassOptions}
                      value={
                        activeClassOptions.find(
                          (opt) => String(opt.value) === String(filters.class_id)
                        ) || null
                      }
                      onChange={(opt) => handleFilterClassChange(opt?.value ?? '')}
                      placeholder="All Classes"
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="filter_section_id">
                    <Form.Label className="fw-semibold">Section</Form.Label>
                    <AppSelect
                      id="filter_section_id"
                      options={filterSectionOptions}
                      value={
                        filterSectionOptions.find(
                          (opt) => String(opt.value) === String(filters.section_id)
                        ) || null
                      }
                      onChange={(opt) =>
                        setFilters((prev) => ({
                          ...prev,
                          section_id: opt?.value ?? '',
                        }))
                      }
                      placeholder={!filters.class_id ? 'Select Class First' : 'All Sections'}
                      isDisabled={!filters.class_id}
                      isLoading={filterCascadingLoading}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="filter_subject_id">
                    <Form.Label className="fw-semibold">Subject</Form.Label>
                    <AppSelect
                      id="filter_subject_id"
                      options={filterSubjectOptions}
                      value={
                        filterSubjectOptions.find(
                          (opt) => String(opt.value) === String(filters.subject_id)
                        ) || null
                      }
                      onChange={(opt) =>
                        setFilters((prev) => ({
                          ...prev,
                          subject_id: opt?.value ?? '',
                        }))
                      }
                      placeholder={!filters.class_id ? 'Select Class First' : 'All Subjects'}
                      isDisabled={!filters.class_id}
                      isLoading={filterCascadingLoading}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="filter_status">
                    <Form.Label className="fw-semibold">Status</Form.Label>
                    <AppSelect
                      id="filter_status"
                      name="status"
                      options={FILTER_STATUS_OPTIONS}
                      value={
                        FILTER_STATUS_OPTIONS.find(
                          (opt) => String(opt.value) === String(filters.status)
                        ) || null
                      }
                      onChange={(opt) =>
                        handleFilterChange({
                          target: { name: 'status', value: opt ? opt.value : '' },
                        })
                      }
                      placeholder="All Status"
                      isSearchable={false}
                      isClearable
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="filter_search">
                    <Form.Label className="fw-semibold">Search Keyword</Form.Label>
                    <InputGroup>
                      <InputGroup.Text className="bg-white">
                        <i className="ti ti-search text-muted"></i>
                      </InputGroup.Text>
                      <Form.Control
                        type="text"
                        name="search"
                        placeholder="Search title, chapter, description..."
                        value={filters.search}
                        onChange={handleFilterChange}
                      />
                    </InputGroup>
                  </Form.Group>
                </Col>

                <Col md={2} className="d-flex align-items-end gap-2">
                  <Button type="submit" variant="primary" className="w-100 fw-medium">
                    <i className="ti ti-filter me-1"></i>Filter
                  </Button>
                  <Button
                    type="button"
                    variant="outline-secondary"
                    className="w-100 fw-medium"
                    onClick={handleResetFilter}
                  >
                    Reset
                  </Button>
                </Col>
              </Row>
            </Form>
          </Card.Body>
        )}
      </Card>
      {/* /Filter Card */}

      {/* Study Material List Table Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white d-flex flex-wrap align-items-center justify-content-between gap-2 py-3">
          <div className="d-flex align-items-center gap-3 flex-wrap">
            <Card.Title as="h5" className="mb-0 fw-bold">
              {isTeacher && activeScope === 'my_uploads' ? 'My Uploaded Study Materials' : 'All Study Materials'}
            </Card.Title>
            {isTeacher && (
              <ButtonGroup size="sm" aria-label="Scope filter">
                <Button
                  variant={activeScope === 'all' ? 'primary' : 'outline-primary'}
                  onClick={() => handleScopeChange('all')}
                >
                  <i className="ti ti-files me-1"></i>All Materials
                </Button>
                <Button
                  variant={activeScope === 'my_uploads' ? 'primary' : 'outline-primary'}
                  onClick={() => handleScopeChange('my_uploads')}
                >
                  <i className="ti ti-upload me-1"></i>My Uploads
                </Button>
              </ButtonGroup>
            )}
          </div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <InputGroup className="datatable-search-input">
              <InputGroup.Text>
                <i className="ti ti-search"></i>
              </InputGroup.Text>
              <Form.Control
                type="search"
                placeholder="Quick Search table..."
                value={tableSearch}
                onChange={handleTableSearchChange}
              />
            </InputGroup>
            <Badge
              bg="primary-subtle"
              text="primary-emphasis"
              pill
              className="border border-primary-subtle px-3 py-2 fw-semibold"
            >
              Total: {totalRecords} Records
            </Badge>
          </div>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th style={{ width: '40px' }} className="text-center">
                  <Form.Check
                    type="checkbox"
                    aria-label="Select All"
                    className="mb-0 d-inline-block"
                    checked={materials.length > 0 && selectedIds.length === materials.length}
                    onChange={handleSelectAll}
                  />
                </th>
                <th>Title &amp; Topic</th>
                <th className="text-center">Type</th>
                <th className="text-center">Subject</th>
                <th className="text-center">Class / Section</th>
                {!isTeacher && <th className="text-center">Campus / Branch</th>}
                <th className="text-center">Uploaded By</th>
                <th className="text-center">Attachment</th>
                <th className="text-center" style={{ width: '100px' }}>
                  Status
                </th>
                <th className="text-center" style={{ width: '100px' }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={!isTeacher ? 10 : 9} className="text-center py-5 text-muted">
                    <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                    Loading study materials...
                  </td>
                </tr>
              ) : materials.length === 0 ? (
                <tr>
                  <td colSpan={!isTeacher ? 10 : 9} className="text-center py-5 text-muted">
                    <i className="ti ti-folder-off fs-1 mb-2 d-block text-secondary opacity-50"></i>
                    <div className="fw-semibold">No study materials found</div>
                    <div className="small">
                      {isTeacher && activeScope === 'my_uploads'
                        ? 'You have not uploaded any study materials yet.'
                        : 'Try modifying your filter options or add a new study material.'}
                    </div>
                  </td>
                </tr>
              ) : (
                materials.map((material) => {
                  const ext = (material.attachment_extension || '').toLowerCase();
                  let iconClass = 'ti-file-text text-secondary';
                  if (['pdf'].includes(ext)) iconClass = 'ti-file-type-pdf text-danger';
                  else if (['doc', 'docx'].includes(ext)) iconClass = 'ti-file-type-docx text-primary';
                  else if (['ppt', 'pptx'].includes(ext)) iconClass = 'ti-file-type-ppt text-warning';
                  else if (['zip', 'rar'].includes(ext)) iconClass = 'ti-file-zip text-success';
                  else if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) iconClass = 'ti-photo text-info';

                  const isMyUpload =
                    isTeacher &&
                    material.uploader_type === 'teacher' &&
                    Number(material.uploaded_by) === Number(currentTeacherId);
                  const canManage = !isTeacher || isMyUpload;

                  return (
                    <tr key={material.id}>
                      <td className="text-center">
                        <Form.Check
                          type="checkbox"
                          className="mb-0 d-inline-block"
                          checked={selectedIds.includes(material.id)}
                          onChange={() => handleSelectItem(material.id)}
                          value={material.id}
                        />
                      </td>
                      <td className="text-start">
                        <div className="fw-bold text-dark mb-1">{material.title}</div>
                        {material.chapter && (
                          <div className="small text-primary mb-1">
                            <i className="ti ti-bookmark me-1"></i>Topic: {material.chapter}
                          </div>
                        )}
                      </td>
                      <td className="text-center">
                        <Badge
                          bg="primary-subtle"
                          text="primary-emphasis"
                          className="border border-primary-subtle px-2 py-1 fw-medium"
                        >
                          {material.material_type_name || '-'}
                        </Badge>
                      </td>
                      <td className="text-center fw-medium text-dark">
                        {material.subject_name || '-'}
                      </td>
                      <td className="text-center">
                        <Badge bg="light" text="dark" className="border px-2 py-1">
                          {material.class_name || '-'}
                          {material.section_name ? ` (${material.section_name})` : ''}
                        </Badge>
                      </td>
                      {!isTeacher && (
                        <td className="text-center">
                          {material.branch_name ? (
                            <Badge bg="light" text="primary" className="border border-primary-subtle px-2 py-1">
                              <i className="ti ti-building-community me-1"></i>
                              {material.branch_name}
                            </Badge>
                          ) : (
                            <span className="text-muted small">-</span>
                          )}
                        </td>
                      )}
                      <td className="text-center small">
                        <div className="fw-medium text-dark">
                          {isMyUpload ? 'You' : material.uploaded_by_name || '-'}
                        </div>
                        {material.uploader_type ? (
                          <Badge
                            bg={isMyUpload ? 'success-subtle' : 'secondary-subtle'}
                            text={isMyUpload ? 'success-emphasis' : 'secondary-emphasis'}
                            className={`mt-1 border ${
                              isMyUpload ? 'border-success-subtle' : 'border-secondary-subtle'
                            }`}
                          >
                            {isMyUpload
                              ? 'My Upload'
                              : material.uploader_type === 'teacher'
                              ? 'Teacher'
                              : material.uploader_type === 'super_admin'
                              ? 'Super Admin'
                              : 'Admin'}
                          </Badge>
                        ) : null}
                      </td>
                      <td className="text-center">
                        {material.attachment ? (
                          <div>
                            <div
                              className="small text-start mb-1 text-truncate mx-auto"
                              style={{ maxWidth: '150px' }}
                              title={material.attachment_original_name || 'Attachment'}
                            >
                              <i className={`ti ${iconClass} me-1`}></i>
                              {material.attachment_original_name || 'Attachment'}
                            </div>
                            {material.attachment_size ? (
                              <div className="small text-muted mb-2">
                                Size: {formatFileSize(material.attachment_size)}
                              </div>
                            ) : null}
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={(e) => handleDownloadAttachment(e, material)}
                              className="d-inline-flex align-items-center gap-1"
                            >
                              <i className="ti ti-download"></i> Download
                            </Button>
                          </div>
                        ) : (
                          <span className="text-muted small">No attachment</span>
                        )}
                      </td>
                      <td className="text-center">
                        {canManage ? (
                          <Button
                            type="button"
                            variant="link"
                            onClick={() => handleToggleStatus(material.id, material.status, material)}
                            className="p-0 text-decoration-none border-0"
                            title="Click to toggle status"
                          >
                            {Number(material.status) === 1 ? (
                              <Badge
                                bg="success-subtle"
                                text="success-emphasis"
                                className="border border-success-subtle px-2 py-1 fw-medium"
                              >
                                <i className="ti ti-circle-check me-1"></i>Active
                              </Badge>
                            ) : (
                              <Badge
                                bg="danger-subtle"
                                text="danger-emphasis"
                                className="border border-danger-subtle px-2 py-1 fw-medium"
                              >
                                <i className="ti ti-circle-x me-1"></i>Inactive
                              </Badge>
                            )}
                          </Button>
                        ) : (
                          <Badge
                            bg={Number(material.status) === 1 ? 'success-subtle' : 'danger-subtle'}
                            text={Number(material.status) === 1 ? 'success-emphasis' : 'danger-emphasis'}
                            className={`border px-2 py-1 fw-medium ${
                              Number(material.status) === 1
                                ? 'border-success-subtle'
                                : 'border-danger-subtle'
                            }`}
                            title="Read-only (Uploaded by Admin/Other Teacher)"
                          >
                            {Number(material.status) === 1 ? (
                              <>
                                <i className="ti ti-circle-check me-1"></i>Active
                              </>
                            ) : (
                              <>
                                <i className="ti ti-circle-x me-1"></i>Inactive
                              </>
                            )}
                          </Badge>
                        )}
                      </td>
                      <td
                        className="text-center position-relative text-nowrap"
                        style={{ width: '100px', minWidth: '100px', whiteSpace: 'nowrap' }}
                      >
                        <TableActionMenu
                          items={[
                            {
                              label: 'View Details',
                              icon: 'ti ti-eye',
                              to: `${basePath}/academics/study-materials/view/${material.id}`,
                            },
                            ...(material.attachment
                              ? [
                                  {
                                    label: 'Download File',
                                    icon: 'ti ti-download',
                                    onClick: (e) => handleDownloadAttachment(e, material),
                                  },
                                ]
                              : []),
                            ...(canManage
                              ? [
                                  {
                                    label: 'Edit Material',
                                    icon: 'ti ti-edit',
                                    to: `${basePath}/academics/study-materials/edit/${material.id}`,
                                  },
                                  {
                                    label: 'Delete Material',
                                    icon: 'ti ti-trash',
                                    variant: 'danger',
                                    onClick: () => handleDeleteClick(material),
                                  },
                                ]
                              : []),
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </Table>
        </Card.Body>

        <TablePaginationFooter
          page={currentPage}
          limit={perPage}
          total={totalRecords}
          totalPages={totalPages}
          onPageChange={handlePageChange}
          onLimitChange={handlePerPageChange}
          itemLabel="entries"
          loading={loading}
        />
      </Card>
      {/* /Study Material List Table Card */}

      {/* View Material Modal */}
      <Modal
        show={Boolean(viewMaterial)}
        onHide={() => setViewMaterial(null)}
        size="lg"
        centered
      >
        <Modal.Header closeButton closeVariant="white" className="bg-dark text-white py-3">
          <div>
            <Modal.Title as="h5" className="text-white fw-bold">
              {viewMaterial?.title}
            </Modal.Title>
            <p className="text-white-50 small mb-0">
              Type: {viewMaterial?.material_type_name} | Subject: {viewMaterial?.subject_name}
            </p>
          </div>
        </Modal.Header>
        <Modal.Body className="p-4 bg-light">
          {viewMaterial && (
            <>
              <Card className="shadow-sm mb-3 bg-white">
                <Card.Body className="p-3">
                  <Row className="g-3">
                    <Col md={6}>
                      <span className="text-muted small d-block">Class &amp; Section</span>
                      <strong className="text-dark">
                        Class {viewMaterial.class_name}
                        {viewMaterial.section_name ? ` (${viewMaterial.section_name})` : ''}
                      </strong>
                    </Col>
                    <Col md={6}>
                      <span className="text-muted small d-block">Topic / Chapter</span>
                      <strong className="text-dark">
                        {viewMaterial.chapter || 'N/A'}
                      </strong>
                    </Col>
                    {viewMaterial.branch_name && (
                      <Col md={6}>
                        <span className="text-muted small d-block">Campus / Branch</span>
                        <strong className="text-dark">
                          <i className="ti ti-building-community me-1 text-primary"></i>
                          {viewMaterial.branch_name}
                        </strong>
                      </Col>
                    )}
                    <Col md={6}>
                      <span className="text-muted small d-block">Uploaded By</span>
                      <strong className="text-dark">
                        {viewMaterial.uploaded_by_name || '-'}
                        {viewMaterial.uploader_type
                          ? ` (${
                              viewMaterial.uploader_type === 'teacher'
                                ? 'Teacher'
                                : viewMaterial.uploader_type === 'super_admin'
                                ? 'Super Admin'
                                : 'Admin'
                            })`
                          : ''}
                      </strong>
                    </Col>
                    <Col md={6}>
                      <span className="text-muted small d-block">Status</span>
                      {Number(viewMaterial.status) === 1 ? (
                        <Badge bg="success">Active</Badge>
                      ) : (
                        <Badge bg="danger">Inactive</Badge>
                      )}
                    </Col>
                  </Row>
                </Card.Body>
              </Card>

              {!isRichTextEmpty(viewMaterial.description) && (
                <Card className="shadow-sm mb-3 bg-white">
                  <Card.Header className="bg-white py-2">
                    <h6 className="mb-0 fw-bold text-dark">Description</h6>
                  </Card.Header>
                  <Card.Body className="p-3">
                    <RichTextViewer
                      html={viewMaterial.description}
                      emptyText=""
                      className="text-dark"
                    />
                  </Card.Body>
                </Card>
              )}

              {viewMaterial.attachment && (
                <Card className="shadow-sm bg-white">
                  <Card.Header className="bg-white py-2">
                    <h6 className="mb-0 fw-bold text-dark">Attached Document</h6>
                  </Card.Header>
                  <Card.Body className="p-3 d-flex align-items-center justify-content-between">
                    <div className="d-flex align-items-center gap-2">
                      <i className="ti ti-file-type-pdf text-danger fs-2"></i>
                      <div>
                        <strong className="d-block text-dark">
                          {viewMaterial.attachment_original_name || 'document.pdf'}
                        </strong>
                        {viewMaterial.attachment_size ? (
                          <span className="text-muted small">
                            Size: {formatFileSize(viewMaterial.attachment_size)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      onClick={(e) => handleDownloadAttachment(e, viewMaterial)}
                      className="d-flex align-items-center"
                    >
                      <i className="ti ti-download me-1"></i> Download File
                    </Button>
                  </Card.Body>
                </Card>
              )}
            </>
          )}
        </Modal.Body>
        <Modal.Footer className="bg-white py-2">
          <Button variant="outline-secondary" size="sm" onClick={() => setViewMaterial(null)}>
            Close
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Add / Edit Material Modal */}
      <Modal
        show={showAddEditModal}
        onHide={() => !submitting && setShowAddEditModal(false)}
        size="lg"
        centered
      >
        <Modal.Header closeButton={!submitting}>
          <Modal.Title as="h5" className="fw-bold">
            {editingMaterial ? 'Edit Study Material' : 'Add Study Material'}
          </Modal.Title>
        </Modal.Header>
        <Form onSubmit={handleModalSubmit}>
          <Modal.Body className="p-4">
            <Row className="g-3">
              <Col xs={12}>
                <Form.Group controlId="modal_title">
                  <Form.Label className="fw-semibold">
                    Material Title <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. Mathematics (Volume 1) | competency‐based"
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    required
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="modal_academic_year_id">
                  <Form.Label className="fw-semibold">Academic Year</Form.Label>
                  <AppSelect
                    id="modal_academic_year_id"
                    options={allAcademicYearOptions}
                    value={
                      allAcademicYearOptions.find(
                        (opt) => String(opt.value) === String(formData.academic_year_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        academic_year_id: opt?.value ?? '',
                      }))
                    }
                    placeholder="Select Academic Year"
                    isDisabled={submitting}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="modal_material_type_id">
                  <Form.Label className="fw-semibold">
                    Material Type <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modal_material_type_id"
                    options={allMaterialTypeOptions}
                    value={
                      allMaterialTypeOptions.find(
                        (opt) => String(opt.value) === String(formData.material_type_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        material_type_id: opt?.value ?? '',
                      }))
                    }
                    placeholder="Select Material Type"
                    isDisabled={submitting}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="modal_class_id">
                  <Form.Label className="fw-semibold">
                    Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modal_class_id"
                    options={allClassOptions}
                    value={
                      allClassOptions.find(
                        (opt) => String(opt.value) === String(formData.class_id)
                      ) || null
                    }
                    onChange={(opt) => handleModalClassChange(opt?.value ?? '')}
                    placeholder="Select Class"
                    isDisabled={submitting}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="modal_section_id">
                  <Form.Label className="fw-semibold">Section</Form.Label>
                  <AppSelect
                    id="modal_section_id"
                    options={formSectionOptions}
                    value={
                      formSectionOptions.find(
                        (opt) => String(opt.value) === String(formData.section_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        section_id: opt?.value ?? '',
                      }))
                    }
                    placeholder={!formData.class_id ? 'Select Class First' : 'All Sections'}
                    isDisabled={!formData.class_id || submitting}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="modal_subject_id">
                  <Form.Label className="fw-semibold">
                    Subject <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="modal_subject_id"
                    options={formSubjectOptions}
                    value={
                      formSubjectOptions.find(
                        (opt) => String(opt.value) === String(formData.subject_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        subject_id: opt?.value ?? '',
                      }))
                    }
                    placeholder={!formData.class_id ? 'Select Class First' : 'Select Subject'}
                    isDisabled={!formData.class_id || submitting}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="modal_chapter">
                  <Form.Label className="fw-semibold">Topic / Chapter</Form.Label>
                  <Form.Control
                    type="text"
                    placeholder="e.g. Chapter 1: Introduction"
                    value={formData.chapter}
                    onChange={(e) => setFormData({ ...formData, chapter: e.target.value })}
                  />
                </Form.Group>
              </Col>

              <Col xs={12}>
                <Form.Group controlId="modal_description">
                  <Form.Label className="fw-semibold">Description</Form.Label>
                  <RichTextEditor
                    value={formData.description}
                    onChange={(html) => setFormData((prev) => ({ ...prev, description: html }))}
                    placeholder="Detailed overview of the study material..."
                    disabled={submitting}
                    minHeight={180}
                  />
                </Form.Group>
              </Col>

              <Col md={8}>
                <Form.Group controlId="modal_attachment">
                  <Form.Label className="fw-semibold">Upload Attachment (Optional)</Form.Label>
                  <Form.Control
                    type="file"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        const f = e.target.files[0];
                        setModalFile(f);
                        setFormData((prev) => ({ ...prev, attachment_name: f.name }));
                      }
                    }}
                  />
                  {(modalFile || formData.attachment_name || formData.attachment_url) && (
                    <div className="d-flex align-items-center justify-content-between mt-1 small text-muted">
                      <span>
                        Selected: <strong>{modalFile ? modalFile.name : formData.attachment_name}</strong>
                      </span>
                      <Button
                        type="button"
                        variant="link"
                        size="sm"
                        className="text-danger p-0 ms-2 text-decoration-none"
                        onClick={() => {
                          setModalFile(null);
                          setFormData((prev) => ({ ...prev, attachment_name: '', attachment_url: '' }));
                        }}
                      >
                        <i className="ti ti-x me-1"></i>Remove
                      </Button>
                    </div>
                  )}
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="modal_status">
                  <Form.Label className="fw-semibold">Status</Form.Label>
                  <AppSelect
                    id="modal_status"
                    name="status"
                    options={MODAL_STATUS_OPTIONS}
                    value={
                      MODAL_STATUS_OPTIONS.find(
                        (opt) => opt.value === Number(formData.status)
                      ) || MODAL_STATUS_OPTIONS[0]
                    }
                    onChange={(opt) =>
                      setFormData((prev) => ({
                        ...prev,
                        status: opt ? Number(opt.value) : 1,
                      }))
                    }
                    isSearchable={false}
                    isClearable={false}
                    isDisabled={submitting}
                  />
                </Form.Group>
              </Col>
            </Row>
          </Modal.Body>
          <Modal.Footer>
            <Button
              type="button"
              variant="outline-secondary"
              size="sm"
              onClick={() => setShowAddEditModal(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting && <Spinner animation="border" size="sm" className="me-1" />}
              {submitting ? 'Saving...' : editingMaterial ? 'Update' : 'Create'}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Manage Material Types Modal */}
      <Modal
        show={showTypesModal}
        onHide={() => {
          setShowTypesModal(false);
          setEditingTypeId(null);
          setNewTypeName('');
          setNewTypeDesc('');
        }}
        centered
      >
        <Modal.Header closeButton closeVariant="white" className="bg-dark text-white py-3">
          <Modal.Title as="h5" className="text-white fw-bold">
            Manage Material Types
          </Modal.Title>
        </Modal.Header>
        <Modal.Body className="p-4">
          {/* Add/Edit Form */}
          <Form onSubmit={handleSaveMaterialType} className="mb-4 p-3 bg-light rounded border">
            <h6 className="fw-bold text-dark mb-2">
              {editingTypeId ? 'Edit Material Type' : 'Add New Material Type'}
            </h6>
            <Row className="g-2">
              <Col md={6}>
                <Form.Control
                  type="text"
                  placeholder="Material Type Name (e.g. Syllabus)"
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  required
                />
              </Col>
              <Col md={6}>
                <Form.Control
                  type="text"
                  placeholder="Description (optional)"
                  value={newTypeDesc}
                  onChange={(e) => setNewTypeDesc(e.target.value)}
                />
              </Col>
              <Col xs={12} className="text-end">
                {editingTypeId && (
                  <Button
                    type="button"
                    variant="outline-secondary"
                    size="sm"
                    className="me-2"
                    onClick={() => {
                      setEditingTypeId(null);
                      setNewTypeName('');
                      setNewTypeDesc('');
                    }}
                  >
                    Cancel
                  </Button>
                )}
                <Button type="submit" variant="primary" size="sm">
                  {editingTypeId ? 'Update' : 'Create'}
                </Button>
              </Col>
            </Row>
          </Form>

          {/* List of Types */}
          <h6 className="fw-bold text-dark mb-2">Existing Material Types ({materialTypes.length})</h6>
          <ListGroup>
            {materialTypes.map((t) => (
              <ListGroup.Item
                key={t.id}
                className="d-flex align-items-center justify-content-between py-2 px-3"
              >
                <div>
                  <strong className="text-dark">{t.material_type_name}</strong>
                  {t.description && (
                    <span className="text-muted small d-block">{t.description}</span>
                  )}
                </div>
                <div className="d-flex align-items-center gap-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-secondary"
                    title="Edit"
                    onClick={() => {
                      setEditingTypeId(t.id);
                      setNewTypeName(t.material_type_name);
                      setNewTypeDesc(t.description || '');
                    }}
                  >
                    <i className="ti ti-pencil"></i>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline-danger"
                    title="Delete"
                    onClick={() => handleDeleteMaterialType(t.id)}
                  >
                    <i className="ti ti-trash"></i>
                  </Button>
                </div>
              </ListGroup.Item>
            ))}
          </ListGroup>
        </Modal.Body>
        <Modal.Footer className="bg-white py-2">
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => {
              setShowTypesModal(false);
              setEditingTypeId(null);
              setNewTypeName('');
              setNewTypeDesc('');
            }}
          >
            Done
          </Button>
        </Modal.Footer>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        show={showDeleteModal}
        onHide={() => {
          setShowDeleteModal(false);
          setDeletingId(null);
        }}
        centered
      >
        <Modal.Header closeButton>
          <Modal.Title as="h5">Delete Study Material</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          Are you sure you want to delete this study material record? This action cannot be undone.
        </Modal.Body>
        <Modal.Footer>
          <Button
            variant="outline-secondary"
            onClick={() => {
              setShowDeleteModal(false);
              setDeletingId(null);
            }}
          >
            Cancel
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete}>
            Delete
          </Button>
        </Modal.Footer>
      </Modal>
    </div>
  );
};

export default StudyMaterialsList;
