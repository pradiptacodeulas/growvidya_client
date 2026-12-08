import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Modal,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import adminFeesApi from '../../../api/adminFees.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import { fetchStudentsApi } from '../../../api/adminStudent.api';
import { encodeParam } from '../../../utils/idHelper';
import AppSelect from '../../../components/common/AppSelect';
import NoData from '../../../components/common/NoData';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';
import {
  openBatchFeeInvoicesInTab,
  openFeeInvoiceByIdInTab,
} from '../../../pdf/feeInvoicePdf';

const getLocalDateStr = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const formatCurrency = (amount) => {
  const num = parseFloat(amount || 0);
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const STATUS_FILTER_OPTIONS = [
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partial', label: 'Partial' },
  { value: 'paid', label: 'Paid' },
];

const FeesInvoices = () => {
  const todayStr = getLocalDateStr();
  const [invoices, setInvoices] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [classes, setClasses] = useState([]);
  const [sections, setSections] = useState([]);
  const [loadingFilterSections, setLoadingFilterSections] = useState(false);
  const [structures, setStructures] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filter State
  const [filterYear, setFilterYear] = useState('');
  const [filterClass, setFilterClass] = useState('');
  const [filterSection, setFilterSection] = useState('');
  const [filterStructure, setFilterStructure] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [activeTabStatus, setActiveTabStatus] = useState(''); // '' | 'unpaid' | 'partial' | 'paid'

  // Pagination & Search State
  const [searchTerm, setSearchTerm] = useState('');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);

  // Generate Batch Invoices Modal State
  const [showGenModal, setShowGenModal] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [genSections, setGenSections] = useState([]);
  const [loadingGenSections, setLoadingGenSections] = useState(false);
  const [genFormData, setGenFormData] = useState({
    academic_year_id: '',
    class_id: '',
    section_id: '',
    student_id: '',
    fee_structure_id: '',
    title: '',
    issue_date: todayStr,
  });

  // Target Student dropdown state
  const [classStudents, setClassStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [alreadyInvoicedStudentIds, setAlreadyInvoicedStudentIds] = useState([]);
  const [invoicedDetails, setInvoicedDetails] = useState(null);
  const studentReqIdRef = useRef(0);
  const sectionReqIdRef = useRef(0);
  const filterSectionReqIdRef = useRef(0);

  // Bulk Generate Invoices Modal State
  const [showBulkGenModal, setShowBulkGenModal] = useState(false);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkFormData, setBulkFormData] = useState({
    academic_year_id: '',
    title: `${new Date().toLocaleString('default', { month: 'long' })} ${new Date().getFullYear()} Monthly Fees`,
    issue_date: todayStr,
    due_date: '',
  });

  // Duplicate Fee Prevention State
  const [duplicateWarning, setDuplicateWarning] = useState('');
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  useEffect(() => {
    if (!showGenModal) {
      setDuplicateWarning('');
      setAlreadyInvoicedStudentIds([]);
      setInvoicedDetails(null);
      return;
    }
    if (!genFormData.fee_structure_id || !genFormData.issue_date || !genFormData.class_id) {
      setDuplicateWarning('');
      setAlreadyInvoicedStudentIds([]);
      setInvoicedDetails(null);
      return;
    }

    let isMounted = true;
    const checkDup = async () => {
      try {
        setCheckingDuplicate(true);
        const params = {
          fee_structure_id: genFormData.fee_structure_id,
          academic_year_id: genFormData.academic_year_id || undefined,
          class_id: genFormData.class_id,
          section_id: genFormData.section_id || undefined,
          issue_date: genFormData.issue_date,
        };

        if (genFormData.student_id) {
          params.student_id = genFormData.student_id;
        }

        const res = await adminFeesApi.checkDuplicateInvoice(params);
        if (isMounted) {
          const data = res?.data || {};
          setAlreadyInvoicedStudentIds(data.alreadyInvoicedStudentIds || []);
          setInvoicedDetails(data);

          if (genFormData.student_id) {
            if (data.exists) {
              setDuplicateWarning(data.message || 'This student already has an invoice for this period.');
            } else {
              setDuplicateWarning('');
            }
          } else {
            if (data.exists) {
              setDuplicateWarning(data.message || 'Invoices have already been generated for this class/section.');
            } else {
              setDuplicateWarning('');
            }
          }
        }
      } catch (err) {
        if (isMounted) {
          setDuplicateWarning('');
          setAlreadyInvoicedStudentIds([]);
          setInvoicedDetails(null);
        }
      } finally {
        if (isMounted) setCheckingDuplicate(false);
      }
    };

    const timer = setTimeout(checkDup, 250);
    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [
    genFormData.fee_structure_id,
    genFormData.academic_year_id,
    genFormData.class_id,
    genFormData.section_id,
    genFormData.student_id,
    genFormData.issue_date,
    showGenModal,
  ]);

  useEffect(() => {
    fetchInitialDropdowns();

    const handleBranchChange = () => {
      fetchInitialDropdowns();
      loadInvoices(1, pageSize);
    };
    window.addEventListener('branch_changed', handleBranchChange);
    return () => window.removeEventListener('branch_changed', handleBranchChange);
  }, []);

  useEffect(() => {
    const handler = setTimeout(() => {
      loadInvoices(currentPage, pageSize);
    }, 250);

    return () => clearTimeout(handler);
  }, [
    currentPage,
    pageSize,
    filterYear,
    filterClass,
    filterSection,
    filterStructure,
    filterStatus,
    activeTabStatus,
    searchTerm,
  ]);

  const fetchInitialDropdowns = async () => {
    try {
      const [classRes, structRes, yearRes] = await Promise.all([
        adminAcademicApi.getAllClasses({ status: 1 }),
        adminFeesApi.getAllStructures({ status: 1 }),
        adminAcademicApi.getAllAcademicYears({ status: 1 }).catch(() => ({ data: [] })),
      ]);

      const classesList = Array.isArray(classRes?.data)
        ? classRes.data
        : Array.isArray(classRes?.data?.classes)
        ? classRes.data.classes
        : Array.isArray(classRes)
        ? classRes
        : [];
      const structsList = structRes?.data?.structures || [];
      const yearsList = Array.isArray(yearRes?.data?.academicYears)
        ? yearRes.data.academicYears
        : Array.isArray(yearRes?.data)
        ? yearRes.data
        : [];

      setClasses(classesList);
      setStructures(structsList);
      setAcademicYears(yearsList);
    } catch (err) {
      console.error('Failed to load initial dropdowns:', err);
    }
  };

  const isStructureMappedToClass = (st, classId, sectionId = '', academicYearId = '') => {
    if (!st || Number(st.status) === 4) return false;
    if (academicYearId && st.academic_year_id && String(st.academic_year_id) !== String(academicYearId)) {
      return false;
    }
    if (!classId) return true;
    const selectedClassObj = classes.find((c) => String(c.id) === String(classId));
    if (selectedClassObj?.branch_id && st.branch_id && String(st.branch_id) !== String(selectedClassObj.branch_id)) {
      return false;
    }
    const cIds = String(st.class_id || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (cIds.length > 0 && !cIds.includes(String(classId))) {
      return false;
    }
    if (sectionId && st.section_id && String(st.section_id) !== String(sectionId)) {
      return false;
    }
    return true;
  };

  const filteredFilterStructures = useMemo(() => {
    const seen = new Set();
    return structures.filter((st) => {
      if (!st?.id || seen.has(st.id)) return false;
      if (!isStructureMappedToClass(st, filterClass, filterSection, filterYear)) return false;
      seen.add(st.id);
      return true;
    });
  }, [structures, classes, filterClass, filterSection, filterYear]);

  const handleClassChange = async (classId) => {
    const reqId = ++filterSectionReqIdRef.current;
    setFilterClass(classId);
    setFilterSection('');
    setSections([]);
    setCurrentPage(1);

    if (filterStructure && classId) {
      const currentStruct = structures.find((st) => String(st.id) === String(filterStructure));
      if (currentStruct && !isStructureMappedToClass(currentStruct, classId, '', filterYear)) {
        setFilterStructure('');
      }
    }

    if (!classId) {
      setLoadingFilterSections(false);
      return;
    }

    try {
      setLoadingFilterSections(true);
      const secRes = await adminAcademicApi.getSectionsByClass(classId);
      if (reqId !== filterSectionReqIdRef.current) return;
      const secList = Array.isArray(secRes?.data)
        ? secRes.data
        : Array.isArray(secRes?.data?.sections)
        ? secRes.data.sections
        : Array.isArray(secRes)
        ? secRes
        : [];
      const seen = new Set();
      const validSections = secList.filter((sec) => {
        if (!sec?.id || seen.has(sec.id)) return false;
        if (sec.class_id !== undefined && sec.class_id !== null && String(sec.class_id) !== String(classId)) {
          return false;
        }
        seen.add(sec.id);
        return true;
      });
      setSections(validSections);
    } catch (err) {
      if (reqId === filterSectionReqIdRef.current) {
        console.error('Failed to load sections for class:', err);
        setSections([]);
      }
    } finally {
      if (reqId === filterSectionReqIdRef.current) {
        setLoadingFilterSections(false);
      }
    }
  };

  const loadInvoices = async (page = currentPage, limit = pageSize) => {
    try {
      setLoading(true);
      const effectiveStatus = activeTabStatus || filterStatus || undefined;

      const params = {
        page,
        limit,
        academic_year_id: filterYear || undefined,
        class_id: filterClass || undefined,
        section_id: filterSection || undefined,
        structure_id: filterStructure || undefined,
        status: effectiveStatus,
        search: searchTerm.trim() || undefined,
      };

      const res = await adminFeesApi.getAllInvoices(params);
      const invList = res?.data?.invoices || [];
      const pagination = res?.data?.pagination || {};

      setInvoices(invList);
      setTotalRecords(pagination.total !== undefined ? pagination.total : invList.length);
      setTotalPages(
        pagination.totalPages || Math.ceil((pagination.total || invList.length) / limit) || 1
      );
    } catch (err) {
      console.error('Failed to load invoices:', err);
      toast.error('Failed to load fee invoices');
    } finally {
      setLoading(false);
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setCurrentPage(1);
    loadInvoices(1, pageSize);
  };

  const handleResetFilters = () => {
    setFilterYear('');
    setFilterClass('');
    setFilterSection('');
    setFilterStructure('');
    setFilterStatus('');
    setActiveTabStatus('');
    setSearchTerm('');
    setCurrentPage(1);
    setSections([]);
  };

  const handleTabChange = (status) => {
    setActiveTabStatus(status);
    setFilterStatus(status);
    setCurrentPage(1);
  };

  // Published structures filtered by the class selected in the Generate modal
  const availableGenStructures = useMemo(() => {
    if (!genFormData.class_id) return [];
    const seen = new Set();
    return structures.filter((st) => {
      if (!st?.id || seen.has(st.id)) return false;
      if (Number(st.is_published) !== 1 || Number(st.status) === 4 || Number(st.status) === 2) return false;
      if (!isStructureMappedToClass(st, genFormData.class_id, genFormData.section_id, genFormData.academic_year_id)) {
        return false;
      }
      seen.add(st.id);
      return true;
    });
  }, [structures, classes, genFormData.class_id, genFormData.section_id, genFormData.academic_year_id]);

  const selectedGenStructure = useMemo(() => {
    if (!genFormData.fee_structure_id) return null;
    return availableGenStructures.find((st) => String(st.id) === String(genFormData.fee_structure_id)) || null;
  }, [availableGenStructures, genFormData.fee_structure_id]);

  // AppSelect Option Lists
  const academicYearOptions = useMemo(
    () => academicYears.map((ay) => ({ value: String(ay.id), label: ay.academic_year })),
    [academicYears]
  );

  const classOptions = useMemo(
    () => classes.map((cls) => ({ value: String(cls.id), label: cls.class_name })),
    [classes]
  );

  const filterSectionOptions = useMemo(
    () => sections.map((sec) => ({ value: String(sec.id), label: sec.section_name })),
    [sections]
  );

  const filterStructureOptions = useMemo(
    () => filteredFilterStructures.map((st) => ({ value: String(st.id), label: st.name })),
    [filteredFilterStructures]
  );

  const genSectionOptions = useMemo(
    () => genSections.map((sec) => ({ value: String(sec.id), label: sec.section_name })),
    [genSections]
  );

  const genStudentOptions = useMemo(
    () =>
      classStudents.map((st) => {
        const isAlreadyInvoiced = alreadyInvoicedStudentIds.includes(st.id);
        const sectionLabel = st.section_name || '';
        return {
          value: String(st.id),
          label: `${st.first_name} ${st.last_name || ''}${
            st.admission_number ? ` (${st.admission_number})` : ''
          }${st.roll_number ? ` [Roll: ${st.roll_number}]` : ''}${
            sectionLabel ? ` (Sec: ${sectionLabel})` : ''
          }${isAlreadyInvoiced ? ' [Already Invoiced]' : ''}`.trim(),
        };
      }),
    [classStudents, alreadyInvoicedStudentIds]
  );

  const genStructureOptions = useMemo(
    () =>
      availableGenStructures.map((st) => ({
        value: String(st.id),
        label: `${st.name} (${st.frequency} - ${formatCurrency(st.total_amount)})`,
      })),
    [availableGenStructures]
  );

  // Open Generate Batch Invoices Modal
  const handleOpenGenerateModal = () => {
    const currentYear =
      academicYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
      academicYears[0];
    const initialClassId = filterClass
      ? String(filterClass)
      : classes.length > 0
      ? String(classes[0].id)
      : '';
    const preferredYearId = filterYear
      ? String(filterYear)
      : currentYear
      ? String(currentYear.id)
      : '';

    const matchingStructs = structures.filter((st) => {
      if (Number(st.is_published) !== 1 || Number(st.status) === 4 || Number(st.status) === 2) return false;
      if (!initialClassId) return false;
      return isStructureMappedToClass(st, initialClassId, '', preferredYearId);
    });
    const initialStruct = matchingStructs[0] || null;
    const defaultYear = initialStruct?.academic_year_id
      ? String(initialStruct.academic_year_id)
      : preferredYearId;

    setGenFormData({
      academic_year_id: defaultYear,
      class_id: initialClassId,
      section_id: '',
      student_id: '',
      fee_structure_id: initialStruct ? String(initialStruct.id) : '',
      title: `${new Date().toLocaleString('default', { month: 'long' })} ${new Date().getFullYear()} Fees`,
      issue_date: getLocalDateStr(),
    });
    setAlreadyInvoicedStudentIds([]);
    setInvoicedDetails(null);
    setClassStudents([]);
    setGenSections([]);
    if (initialClassId) {
      loadGenSections(initialClassId);
      loadGenStudents(initialClassId, '', defaultYear);
    }
    setShowGenModal(true);
  };

  const loadGenSections = async (classId) => {
    const reqId = ++sectionReqIdRef.current;
    setGenSections([]);
    if (!classId) {
      setLoadingGenSections(false);
      return;
    }
    try {
      setLoadingGenSections(true);
      const secRes = await adminAcademicApi.getSectionsByClass(classId);
      if (reqId !== sectionReqIdRef.current) return;
      const secList = Array.isArray(secRes?.data)
        ? secRes.data
        : Array.isArray(secRes?.data?.sections)
        ? secRes.data.sections
        : Array.isArray(secRes)
        ? secRes
        : [];
      const seen = new Set();
      const validSections = secList.filter((sec) => {
        if (!sec?.id || seen.has(sec.id)) return false;
        if (sec.class_id !== undefined && sec.class_id !== null && String(sec.class_id) !== String(classId)) {
          return false;
        }
        seen.add(sec.id);
        return true;
      });
      setGenSections(validSections);
    } catch (err) {
      if (reqId === sectionReqIdRef.current) {
        setGenSections([]);
      }
    } finally {
      if (reqId === sectionReqIdRef.current) {
        setLoadingGenSections(false);
      }
    }
  };

  const loadGenStudents = async (classId, sectionId, academicYearId = '') => {
    const reqId = ++studentReqIdRef.current;
    setClassStudents([]);
    if (!classId) {
      setLoadingStudents(false);
      return;
    }
    try {
      setLoadingStudents(true);
      const params = {
        classId,
        class_id: classId,
        status: 1,
        limit: 1000,
        sortBy: 'section_roll',
      };
      if (sectionId) {
        params.sectionId = sectionId;
        params.section_id = sectionId;
      }
      if (academicYearId) {
        params.academicYearId = academicYearId;
        params.academic_year_id = academicYearId;
      }
      const res = await fetchStudentsApi(params);
      if (reqId !== studentReqIdRef.current) return;
      const list = Array.isArray(res?.data?.students)
        ? res.data.students
        : Array.isArray(res?.students)
        ? res.students
        : Array.isArray(res?.data)
        ? res.data
        : [];

      const seenIds = new Set();
      const seenAdmissionNos = new Set();
      const filteredStudents = list.filter((st) => {
        if (!st?.id || seenIds.has(st.id)) return false;
        const stClassId = st.class_id ?? st.class;
        if (stClassId !== undefined && stClassId !== null && String(stClassId) !== String(classId)) {
          return false;
        }
        if (sectionId) {
          const stSectionId = st.section_id ?? st.section;
          if (stSectionId !== undefined && stSectionId !== null && String(stSectionId) !== String(sectionId)) {
            return false;
          }
        }
        if (academicYearId) {
          const stYearId = st.academic_year_id ?? st.academic_year;
          if (
            stYearId !== undefined &&
            stYearId !== null &&
            String(stYearId) !== '' &&
            String(stYearId) !== String(academicYearId)
          ) {
            return false;
          }
        }
        const admKey = st.admission_number ? String(st.admission_number).trim().toLowerCase() : '';
        if (admKey && seenAdmissionNos.has(admKey)) return false;
        seenIds.add(st.id);
        if (admKey) seenAdmissionNos.add(admKey);
        return true;
      });

      setClassStudents(filteredStudents);
    } catch (err) {
      if (reqId === studentReqIdRef.current) {
        console.error('Failed to load students:', err);
        setClassStudents([]);
      }
    } finally {
      if (reqId === studentReqIdRef.current) {
        setLoadingStudents(false);
      }
    }
  };

  const handleGenYearChange = (yearId) => {
    const matchingStructs = structures.filter((st) => {
      if (Number(st.is_published) !== 1 || Number(st.status) === 4 || Number(st.status) === 2) return false;
      if (!genFormData.class_id) return false;
      return isStructureMappedToClass(st, genFormData.class_id, genFormData.section_id, yearId);
    });

    setGenFormData((prev) => {
      const isCurrentStructValid = matchingStructs.some((st) => String(st.id) === String(prev.fee_structure_id));
      const nextStruct = isCurrentStructValid
        ? matchingStructs.find((st) => String(st.id) === String(prev.fee_structure_id))
        : matchingStructs[0] || null;
      return {
        ...prev,
        academic_year_id: yearId,
        student_id: '',
        fee_structure_id: nextStruct ? String(nextStruct.id) : '',
      };
    });

    if (genFormData.class_id) {
      loadGenStudents(genFormData.class_id, genFormData.section_id, yearId);
    }
  };

  const handleGenClassChange = (classId) => {
    const matchingStructs = structures.filter((st) => {
      if (Number(st.is_published) !== 1 || Number(st.status) === 4 || Number(st.status) === 2) return false;
      if (!classId) return false;
      return isStructureMappedToClass(st, classId, '', genFormData.academic_year_id);
    });

    let resolvedYearId = genFormData.academic_year_id;
    setGenFormData((prev) => {
      const isCurrentStructValid = matchingStructs.some((st) => String(st.id) === String(prev.fee_structure_id));
      const nextStruct = isCurrentStructValid
        ? matchingStructs.find((st) => String(st.id) === String(prev.fee_structure_id))
        : matchingStructs[0] || null;
      const nextStructId = nextStruct ? String(nextStruct.id) : '';
      resolvedYearId = nextStruct?.academic_year_id ? String(nextStruct.academic_year_id) : prev.academic_year_id;
      return {
        ...prev,
        class_id: classId,
        section_id: '',
        student_id: '',
        fee_structure_id: nextStructId,
        academic_year_id: resolvedYearId,
      };
    });
    setAlreadyInvoicedStudentIds([]);
    setInvoicedDetails(null);
    setDuplicateWarning('');
    loadGenSections(classId);
    loadGenStudents(classId, '', resolvedYearId);
  };

  const handleGenSectionChange = (sectionId) => {
    const matchingStructs = structures.filter((st) => {
      if (Number(st.is_published) !== 1 || Number(st.status) === 4 || Number(st.status) === 2) return false;
      if (!genFormData.class_id) return false;
      return isStructureMappedToClass(st, genFormData.class_id, sectionId, genFormData.academic_year_id);
    });

    setGenFormData((prev) => {
      const isCurrentStructValid = matchingStructs.some((st) => String(st.id) === String(prev.fee_structure_id));
      const nextStruct = isCurrentStructValid
        ? matchingStructs.find((st) => String(st.id) === String(prev.fee_structure_id))
        : matchingStructs[0] || null;
      return {
        ...prev,
        section_id: sectionId,
        student_id: '',
        fee_structure_id: nextStruct ? String(nextStruct.id) : '',
      };
    });
    loadGenStudents(genFormData.class_id, sectionId, genFormData.academic_year_id);
  };

  const handleGenerateSubmit = async (e) => {
    e.preventDefault();

    if (academicYears.length > 0 && !genFormData.academic_year_id) {
      toast.warning('Please select Academic Year.');
      return;
    }

    if (!genFormData.class_id || !genFormData.fee_structure_id) {
      toast.warning('Please select Target Class and Fee Structure.');
      return;
    }

    if (genFormData.issue_date && genFormData.issue_date < todayStr) {
      toast.error('Issue Date cannot be earlier than today.');
      return;
    }

    if (invoicedDetails?.exists) {
      toast.error(duplicateWarning || 'Duplicate invoice generation prevented.');
      return;
    }

    try {
      setGenerating(true);
      const payload = {
        academic_year_id: genFormData.academic_year_id || undefined,
        class_id: genFormData.class_id,
        section_id: genFormData.section_id || undefined,
        student_id: genFormData.student_id || undefined,
        fee_structure_id: genFormData.fee_structure_id,
        title: genFormData.title,
        issue_date: genFormData.issue_date,
      };

      const res = await adminFeesApi.generateInvoices(payload);

      toast.success(res?.message || 'Invoices generated successfully.');
      setShowGenModal(false);
      loadInvoices(1, pageSize);
    } catch (err) {
      console.error('Failed to generate invoices:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to generate invoices.');
    } finally {
      setGenerating(false);
    }
  };

  // Open Bulk Generate Invoices Modal
  const handleOpenBulkGenerateModal = () => {
    const currentYear =
      academicYears.find((y) => Number(y.is_current) === 1 || String(y.is_current) === '1' || y.isCurrent) ||
      academicYears[0];
    const defaultYear = currentYear ? String(currentYear.id) : '';
    setBulkFormData({
      academic_year_id: defaultYear,
      title: `${new Date().toLocaleString('default', { month: 'long' })} ${new Date().getFullYear()} Monthly Fees`,
      issue_date: getLocalDateStr(),
      due_date: '',
    });
    setShowBulkGenModal(true);
  };

  const handleBulkGenerateSubmit = async (e) => {
    e.preventDefault();

    if (academicYears.length > 0 && !bulkFormData.academic_year_id) {
      toast.warning('Please select Academic Year.');
      return;
    }

    if (bulkFormData.issue_date && bulkFormData.issue_date < todayStr) {
      toast.error('Issue Date cannot be earlier than today.');
      return;
    }

    const publishedStructures = structures.filter((st) => Number(st.is_published) === 1);
    if (publishedStructures.length === 0) {
      toast.warning(
        'No published fee structures found. Invoices can only be generated for Published fee structures.'
      );
      return;
    }

    try {
      setBulkGenerating(true);
      // Run generation ONLY for published structures to bulk-create for all allocated students
      let count = 0;
      let skippedCount = 0;
      for (const st of publishedStructures) {
        try {
          const res = await adminFeesApi.generateInvoices({
            fee_structure_id: st.id,
            academic_year_id: bulkFormData.academic_year_id || st.academic_year_id || undefined,
            title: bulkFormData.title,
            issue_date: bulkFormData.issue_date,
            due_date: bulkFormData.due_date || undefined,
          });
          count += res?.data?.count || 1;
        } catch (err) {
          // Skip structures with no allocated students or where fees already exist on this issue date
          skippedCount++;
        }
      }

      if (count > 0) {
        toast.success(
          `Bulk invoice generation completed. Generated ${count} invoice(s).` +
            (skippedCount > 0
              ? ` (${skippedCount} structure(s) skipped as fees were already created or had no students).`
              : '')
        );
      } else {
        toast.warning(
          `No new invoices generated. Fee entries have already been created for all structures on ${bulkFormData.issue_date}.`
        );
      }
      setShowBulkGenModal(false);
      loadInvoices(1, pageSize);
    } catch (err) {
      console.error('Failed to bulk generate invoices:', err);
      toast.error('Failed to complete bulk invoice generation.');
    } finally {
      setBulkGenerating(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return dateStr;
    }
  };

  const getStatusBadge = (status) => {
    const st = String(status || '').toLowerCase();
    if (st === 'paid') {
      return <Badge bg="success">PAID</Badge>;
    }
    if (st === 'partial') {
      return (
        <Badge bg="warning" text="dark">
          PARTIAL
        </Badge>
      );
    }
    return <Badge bg="danger">UNPAID</Badge>;
  };

  const publishedStructuresCount = structures.filter((st) => Number(st.is_published) === 1).length;

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            <i className="ti ti-file-invoice me-2 text-primary"></i>Fee Invoices &amp; Demands
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item active>Invoices</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <Button
              type="button"
              variant="outline-secondary"
              disabled={!invoices || invoices.length === 0}
              onClick={async () => {
                const ids = (invoices || []).map((inv) => inv.id).filter(Boolean);
                if (ids.length === 0) {
                  toast.warning('No invoices on this page to export.');
                  return;
                }
                try {
                  await openBatchFeeInvoicesInTab(ids);
                } catch (err) {
                  console.error('Batch invoice PDF error:', err);
                  toast.error(
                    err?.response?.data?.message || err?.message || 'Failed to generate batch invoices PDF.'
                  );
                }
              }}
              title="Open all currently listed invoices as a multi-page PDF in a new tab"
            >
              <i className="ti ti-file-type-pdf me-1 text-danger"></i>Batch PDF ({invoices.length})
            </Button>
            <Button type="button" variant="outline-primary" onClick={handleOpenBulkGenerateModal}>
              <i className="ti ti-files me-1"></i>Bulk Generate Invoices
            </Button>
            <Button type="button" variant="primary" onClick={handleOpenGenerateModal}>
              <i className="ti ti-plus me-1"></i>Generate Batch Invoices
            </Button>
          </Stack>
        </Col>
      </Row>

      {/* Filters Card */}
      <Card className="shadow-sm mb-4">
        <Card.Header className="bg-white py-3">
          <Card.Title as="h5" className="mb-0 fw-bold">
            <i className="ti ti-filter me-2 text-primary"></i>Filter Invoices
          </Card.Title>
        </Card.Header>
        <Card.Body className="py-3">
          <Form onSubmit={handleFilterSubmit}>
            <Row className="g-3 align-items-end">
              <Col xs={12} sm={6} md={4} xl={2}>
                <Form.Group controlId="filter_year">
                  <Form.Label className="fw-semibold small mb-1">
                    <i className="ti ti-calendar me-1"></i>Academic Year
                  </Form.Label>
                  <AppSelect
                    id="filter_year"
                    size="sm"
                    options={academicYearOptions}
                    value={academicYearOptions.find((o) => String(o.value) === String(filterYear)) || null}
                    onChange={(opt) => {
                      setFilterYear(opt ? opt.value : '');
                      setCurrentPage(1);
                    }}
                    placeholder="All Academic Years"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} xl={2}>
                <Form.Group controlId="filter_class">
                  <Form.Label className="fw-semibold small mb-1">
                    <i className="ti ti-school me-1"></i>Class
                  </Form.Label>
                  <AppSelect
                    id="filter_class"
                    size="sm"
                    options={classOptions}
                    value={classOptions.find((o) => String(o.value) === String(filterClass)) || null}
                    onChange={(opt) => handleClassChange(opt ? opt.value : '')}
                    placeholder="All Classes"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} xl={2}>
                <Form.Group controlId="filter_section">
                  <Form.Label className="fw-semibold small mb-1">
                    <i className="ti ti-layout-grid me-1"></i>Section
                  </Form.Label>
                  <AppSelect
                    id="filter_section"
                    size="sm"
                    options={filterSectionOptions}
                    value={filterSectionOptions.find((o) => String(o.value) === String(filterSection)) || null}
                    onChange={(opt) => {
                      setFilterSection(opt ? opt.value : '');
                      setCurrentPage(1);
                    }}
                    placeholder="All Sections"
                    isDisabled={!filterClass}
                    isLoading={loadingFilterSections}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} xl={2}>
                <Form.Group controlId="filter_structure">
                  <Form.Label className="fw-semibold small mb-1">
                    <i className="ti ti-layers-difference me-1"></i>Fee Structure
                  </Form.Label>
                  <AppSelect
                    id="filter_structure"
                    size="sm"
                    options={filterStructureOptions}
                    value={
                      filterStructureOptions.find((o) => String(o.value) === String(filterStructure)) || null
                    }
                    onChange={(opt) => {
                      setFilterStructure(opt ? opt.value : '');
                      setCurrentPage(1);
                    }}
                    placeholder="All Structures"
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} xl={2}>
                <Form.Group controlId="filter_status">
                  <Form.Label className="fw-semibold small mb-1">
                    <i className="ti ti-chart-pie me-1"></i>Status
                  </Form.Label>
                  <AppSelect
                    id="filter_status"
                    name="status"
                    size="sm"
                    options={STATUS_FILTER_OPTIONS}
                    value={STATUS_FILTER_OPTIONS.find((o) => o.value === filterStatus) || null}
                    onChange={(opt) => {
                      const val = opt ? opt.value : '';
                      setFilterStatus(val);
                      setActiveTabStatus(val);
                      setCurrentPage(1);
                    }}
                    placeholder="All Statuses"
                    isSearchable={false}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col xs={12} sm={6} md={4} xl={2} className="d-flex gap-2">
                <Button type="submit" size="sm" variant="primary" className="w-100">
                  <i className="ti ti-search me-1"></i>Filter
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline-secondary"
                  onClick={handleResetFilters}
                  className="w-100"
                >
                  <i className="ti ti-refresh me-1"></i>Reset
                </Button>
              </Col>
            </Row>
          </Form>
        </Card.Body>
      </Card>

      {/* Status Tabs */}
      <Tabs
        id="fee-invoices-status-tabs"
        activeKey={activeTabStatus || 'all'}
        onSelect={(key) => handleTabChange(key === 'all' ? '' : key)}
        className="mb-3"
      >
        <Tab eventKey="all" title="All Invoices" />
        <Tab eventKey="unpaid" title="Unpaid" />
        <Tab eventKey="partial" title="Partial" />
        <Tab eventKey="paid" title="Paid" />
      </Tabs>

      {/* Invoices List Card */}
      <Card className="shadow-sm">
        <Card.Header className="bg-white py-3">
          <Row className="align-items-center justify-content-between g-2">
            <Col xs="auto">
              <Card.Title as="h5" className="mb-0 fw-bold">
                <i className="ti ti-list-details me-2 text-primary"></i>All Student Invoices
              </Card.Title>
            </Col>
            <Col sm={5} md={4}>
              <InputGroup>
                <InputGroup.Text>
                  <i className="ti ti-search"></i>
                </InputGroup.Text>
                <Form.Control
                  type="search"
                  placeholder="Search invoice or student..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                />
                {searchTerm && (
                  <Button
                    variant="outline-secondary"
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    title="Clear search"
                  >
                    <i className="ti ti-x"></i>
                  </Button>
                )}
              </InputGroup>
            </Col>
          </Row>
        </Card.Header>

        <Card.Body className="p-0">
          <Table striped bordered hover responsive className="align-middle mb-0">
            <thead className="table-light">
              <tr>
                <th className="text-nowrap" style={{ minWidth: '130px' }}>
                  Invoice #
                </th>
                <th className="text-nowrap" style={{ minWidth: '170px' }}>
                  Student
                </th>
                <th className="text-nowrap" style={{ minWidth: '110px' }}>
                  Class &amp; Sec
                </th>
                <th className="text-nowrap" style={{ minWidth: '160px' }}>
                  Fee Title
                </th>
                <th className="text-nowrap" style={{ minWidth: '105px' }}>
                  Issue Date
                </th>
                <th className="text-nowrap" style={{ minWidth: '105px' }}>
                  Due Date
                </th>
                <th className="text-end text-nowrap" style={{ minWidth: '100px' }}>
                  Total Amount
                </th>
                <th className="text-end text-nowrap" style={{ minWidth: '100px' }}>
                  Paid
                </th>
                <th className="text-end text-nowrap" style={{ minWidth: '110px' }}>
                  Balance Due
                </th>
                <th className="text-center text-nowrap" style={{ minWidth: '90px' }}>
                  Status
                </th>
                <th className="text-center text-nowrap" style={{ minWidth: '90px' }}>
                  Action
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={11} className="text-center py-5 text-muted">
                    <Spinner animation="border" variant="primary" size="sm" className="me-2" />
                    <span>Loading invoices...</span>
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-4">
                    <NoData
                      title="No Invoices Found"
                      message={
                        filterClass
                          ? `No fee invoices or records found for the selected class${
                              classes.find((c) => String(c.id) === String(filterClass))?.class_name
                                ? ` (${classes.find((c) => String(c.id) === String(filterClass)).class_name})`
                                : ''
                            }.`
                          : 'No invoices found matching the selected filters.'
                      }
                      imageHeight={100}
                      py={2}
                    />
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="fw-bold text-nowrap">
                      <Link
                        to={`/admin/fees/invoices/view/${encodeParam(inv.id)}`}
                        className="text-primary text-decoration-none"
                      >
                        {inv.invoice_no}
                      </Link>
                    </td>
                    <td className="text-nowrap">
                      <span className="fw-semibold text-dark d-block">
                        {inv.first_name} {inv.last_name || ''}
                      </span>
                      <small className="text-muted d-block">
                        Adm: {inv.admission_number || 'N/A'}
                      </small>
                    </td>
                    <td className="text-nowrap">
                      <Badge bg="light" text="dark" className="border">
                        {inv.class_name || '-'}
                        {inv.section_name ? ` (${inv.section_name})` : ''}
                      </Badge>
                    </td>
                    <td className="text-nowrap text-muted small">
                      {inv.title || 'Tuition Fees'}
                    </td>
                    <td className="text-nowrap small">{formatDate(inv.issue_date)}</td>
                    <td className="text-nowrap small">{formatDate(inv.due_date)}</td>
                    <td className="text-end fw-bold text-dark text-nowrap">
                      {formatCurrency(inv.total_amount)}
                    </td>
                    <td className="text-end text-success fw-semibold text-nowrap">
                      {formatCurrency(inv.paid_amount)}
                    </td>
                    <td className="text-end text-danger fw-bold text-nowrap">
                      {formatCurrency(inv.due_amount)}
                    </td>
                    <td className="text-center text-nowrap">{getStatusBadge(inv.status)}</td>
                    <td className="text-center text-nowrap">
                      <Stack direction="horizontal" gap={1} className="justify-content-center">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline-primary"
                          title="Open Invoice PDF in New Tab"
                          onClick={async () => {
                            try {
                              await openFeeInvoiceByIdInTab(inv.id, { invoiceNo: inv.invoice_no });
                            } catch (err) {
                              console.error('Open invoice PDF error:', err);
                              toast.error(
                                err?.response?.data?.message || err?.message || 'Failed to open invoice PDF.'
                              );
                            }
                          }}
                        >
                          <i className="ti ti-file-type-pdf me-1"></i>PDF
                        </Button>
                        <Button
                          as={Link}
                          to={`/admin/fees/invoices/view/${encodeParam(inv.id)}`}
                          size="sm"
                          variant="outline-secondary"
                          title="View Invoice Details"
                        >
                          <i className="ti ti-eye me-1"></i>View
                        </Button>
                      </Stack>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </Table>
        </Card.Body>

        <TablePaginationFooter
          page={currentPage}
          limit={pageSize}
          total={totalRecords}
          totalPages={totalPages}
          onPageChange={(p) => setCurrentPage(p)}
          onLimitChange={(lim) => {
            setPageSize(lim);
            setCurrentPage(1);
          }}
          itemLabel="invoices"
          loading={loading}
        />
      </Card>

      {/* Generate Batch Invoices Modal */}
      <Modal
        show={showGenModal}
        onHide={() => !generating && setShowGenModal(false)}
        centered
        size="lg"
        id="generateInvoicesModal"
      >
        <Form onSubmit={handleGenerateSubmit}>
          <Modal.Header closeButton={!generating} closeVariant="white" className="bg-primary text-white">
            <Modal.Title as="h5" className="text-white fw-bold">
              <i className="ti ti-file-plus me-2"></i>Generate Batch Invoices
            </Modal.Title>
          </Modal.Header>

          <Modal.Body className="p-4">
            <Form.Group className="mb-3" controlId="gen_year">
              <Form.Label className="fw-semibold">
                Academic Year <span className="text-danger">*</span>
              </Form.Label>
              <AppSelect
                id="gen_year"
                options={academicYearOptions}
                value={
                  academicYearOptions.find(
                    (o) => String(o.value) === String(genFormData.academic_year_id)
                  ) || null
                }
                onChange={(opt) => handleGenYearChange(opt ? opt.value : '')}
                placeholder="-- Select Year --"
                isDisabled={generating}
                isClearable
              />
            </Form.Group>

            <Row className="g-2 mb-3">
              <Col md={6}>
                <Form.Group controlId="gen_class">
                  <Form.Label className="fw-semibold">
                    Target Class <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="gen_class"
                    options={classOptions}
                    value={
                      classOptions.find((o) => String(o.value) === String(genFormData.class_id)) ||
                      null
                    }
                    onChange={(opt) => handleGenClassChange(opt ? opt.value : '')}
                    placeholder="-- Class --"
                    isDisabled={generating}
                    isClearable
                  />
                </Form.Group>
              </Col>

              <Col md={6}>
                <Form.Group controlId="gen_section">
                  <Form.Label className="fw-semibold">Target Section</Form.Label>
                  <AppSelect
                    id="gen_section"
                    options={genSectionOptions}
                    value={
                      genSectionOptions.find(
                        (o) => String(o.value) === String(genFormData.section_id)
                      ) || null
                    }
                    onChange={(opt) => handleGenSectionChange(opt ? opt.value : '')}
                    placeholder="All Sections"
                    isDisabled={generating || !genFormData.class_id}
                    isLoading={loadingGenSections}
                    isClearable
                  />
                </Form.Group>
              </Col>
            </Row>

            <Form.Group className="mb-3" controlId="gen_student">
              <Form.Label className="fw-semibold">Target Student (Optional)</Form.Label>
              <AppSelect
                id="gen_student"
                options={genStudentOptions}
                value={
                  genStudentOptions.find(
                    (o) => String(o.value) === String(genFormData.student_id)
                  ) || null
                }
                onChange={(opt) =>
                  setGenFormData((prev) => ({ ...prev, student_id: opt ? opt.value : '' }))
                }
                isDisabled={
                  generating || loadingStudents || !genFormData.class_id || classStudents.length === 0
                }
                isLoading={loadingStudents}
                isClearable
                placeholder={
                  !genFormData.class_id
                    ? '-- Select Target Class First --'
                    : loadingStudents
                    ? 'Loading students...'
                    : classStudents.length === 0
                    ? '-- No Students Available in Selected Class --'
                    : `-- All Students in Target Class / Section (${classStudents.length}) --`
                }
              />
              {genFormData.class_id && !loadingStudents && classStudents.length === 0 && (
                <Alert variant="warning" className="py-2 px-3 small mt-2 mb-0">
                  <i className="ti ti-alert-triangle me-1"></i>
                  No active students found for the selected class
                  {genFormData.section_id ? '/section' : ''}.
                </Alert>
              )}
            </Form.Group>

            <Form.Group className="mb-3" controlId="gen_structure">
              <Form.Label className="fw-semibold">
                Fee Structure <span className="text-danger">*</span>
              </Form.Label>
              {genFormData.class_id && availableGenStructures.length === 0 && (
                <Alert variant="warning" className="py-2 small mb-2">
                  <i className="ti ti-alert-triangle me-1"></i>
                  No published fee structures found for the selected class. Please publish a fee structure
                  configured for this class first.
                </Alert>
              )}
              <AppSelect
                id="gen_structure"
                options={genStructureOptions}
                value={
                  genStructureOptions.find(
                    (o) => String(o.value) === String(genFormData.fee_structure_id)
                  ) || null
                }
                onChange={(opt) => {
                  const sId = opt ? opt.value : '';
                  const sObj = availableGenStructures.find((st) => String(st.id) === String(sId));
                  setGenFormData((prev) => ({
                    ...prev,
                    fee_structure_id: sId,
                    academic_year_id: sObj?.academic_year_id
                      ? String(sObj.academic_year_id)
                      : prev.academic_year_id,
                  }));
                }}
                placeholder="-- Choose Fee Structure --"
                isDisabled={generating || !genFormData.class_id || availableGenStructures.length === 0}
                isClearable
              />

              {selectedGenStructure && (
                <div className="border rounded bg-light p-3 mt-2">
                  <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mb-2">
                    <span className="fw-bold text-dark small">
                      <i className="ti ti-receipt me-1 text-primary"></i>
                      Applicable Fee Details ({selectedGenStructure.name})
                    </span>
                    <div className="d-flex align-items-center gap-1 flex-wrap">
                      <Badge
                        bg=""
                        className="bg-primary-subtle text-primary border border-primary-subtle"
                      >
                        {selectedGenStructure.frequency}
                      </Badge>
                      <Badge
                        bg=""
                        className={`border ${
                          Number(selectedGenStructure.allow_partial_payment) === 1
                            ? 'bg-success-subtle text-success border-success-subtle'
                            : 'bg-danger-subtle text-danger border-danger-subtle'
                        }`}
                      >
                        {Number(selectedGenStructure.allow_partial_payment) === 1
                          ? 'Partial Payment Allowed'
                          : 'Full Payment Only'}
                      </Badge>
                    </div>
                  </div>
                  {Array.isArray(selectedGenStructure.components) &&
                  selectedGenStructure.components.length > 0 ? (
                    <div className="border-top pt-2">
                      {selectedGenStructure.components.map((comp, cIdx) => (
                        <div
                          key={comp.id || `${comp.fee_component_id}-${cIdx}`}
                          className="d-flex justify-content-between align-items-center small py-1 text-muted"
                        >
                          <span>{comp.component_name || comp.name}</span>
                          <span className="fw-medium text-dark">{formatCurrency(comp.amount)}</span>
                        </div>
                      ))}
                      <div className="d-flex justify-content-between align-items-center small fw-bold border-top pt-2 mt-1 text-dark">
                        <span>Total Applicable Fee</span>
                        <span className="text-primary">
                          {formatCurrency(selectedGenStructure.total_amount)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="d-flex justify-content-between align-items-center small fw-bold border-top pt-2 text-dark">
                      <span>Total Applicable Fee</span>
                      <span className="text-primary">
                        {formatCurrency(selectedGenStructure.total_amount)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </Form.Group>

            <Form.Group className="mb-3" controlId="gen_title">
              <Form.Label className="fw-semibold">
                Invoice Title / Description <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                name="title"
                placeholder="e.g. July 2026 Monthly Tuition Fee"
                required
                disabled={generating}
                value={genFormData.title}
                onChange={(e) => setGenFormData({ ...genFormData, title: e.target.value })}
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="gen_issue_date">
              <Form.Label className="fw-semibold">
                Issue Date <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="date"
                name="issue_date"
                required
                disabled={generating}
                min={todayStr}
                value={genFormData.issue_date}
                onChange={(e) => setGenFormData({ ...genFormData, issue_date: e.target.value })}
              />
            </Form.Group>

            {checkingDuplicate && (
              <div className="text-muted small mt-2 d-flex align-items-center">
                <Spinner animation="border" size="sm" className="me-2" />
                Checking for existing invoices...
              </div>
            )}

            {duplicateWarning && (
              <Alert
                variant={invoicedDetails?.exists ? 'danger' : 'info'}
                className="py-2 px-3 small mt-3 d-flex align-items-center mb-0 shadow-sm"
              >
                <i
                  className={`ti fs-5 me-2 flex-shrink-0 ${
                    invoicedDetails?.exists ? 'ti-alert-circle text-danger' : 'ti-info-circle text-info'
                  }`}
                ></i>
                <div>
                  {invoicedDetails?.exists && <strong>Duplicate Invoice Prevented: </strong>}
                  {duplicateWarning}
                </div>
              </Alert>
            )}
          </Modal.Body>

          <Modal.Footer className="bg-light gap-2">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowGenModal(false)}
              disabled={generating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={
                generating ||
                checkingDuplicate ||
                loadingStudents ||
                !genFormData.class_id ||
                !genFormData.fee_structure_id ||
                classStudents.length === 0 ||
                availableGenStructures.length === 0 ||
                Boolean(invoicedDetails?.exists)
              }
            >
              {generating ? (
                <>
                  <Spinner animation="border" size="sm" className="me-1" />
                  Generating...
                </>
              ) : (
                'Generate Invoices Now'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>

      {/* Bulk Auto-Generate Invoices Modal */}
      <Modal
        show={showBulkGenModal}
        onHide={() => !bulkGenerating && setShowBulkGenModal(false)}
        centered
      >
        <Form onSubmit={handleBulkGenerateSubmit}>
          <Modal.Header closeButton={!bulkGenerating}>
            <Modal.Title as="h5" className="fw-bold">
              <i className="ti ti-files me-2 text-primary"></i>Bulk Auto-Generate Invoices
            </Modal.Title>
          </Modal.Header>

          <Modal.Body className="p-4">
            <Alert variant="info" className="py-2 small mb-3">
              <i className="ti ti-info-circle me-1"></i>
              This will automatically create demand invoices for <strong>all active students</strong> across
              all classes according to their assigned <strong>Published</strong> fee structures (
              {publishedStructuresCount} published structure(s) active). Draft fee structures are excluded.
            </Alert>

            {publishedStructuresCount === 0 && (
              <Alert variant="warning" className="py-2 small mb-3">
                <i className="ti ti-alert-triangle me-1"></i>
                No published fee structures found. Invoices can only be generated for{' '}
                <strong>Published</strong> structures. Please go to{' '}
                <Link to="/admin/fees/structures" className="alert-link">
                  Master Fee Structure
                </Link>{' '}
                to publish one first.
              </Alert>
            )}

            <Form.Group className="mb-3" controlId="bulk_year">
              <Form.Label className="fw-semibold">
                Academic Year <span className="text-danger">*</span>
              </Form.Label>
              <AppSelect
                id="bulk_year"
                options={academicYearOptions}
                value={
                  academicYearOptions.find(
                    (o) => String(o.value) === String(bulkFormData.academic_year_id)
                  ) || null
                }
                onChange={(opt) =>
                  setBulkFormData((prev) => ({ ...prev, academic_year_id: opt ? opt.value : '' }))
                }
                placeholder="-- Select Year --"
                isDisabled={bulkGenerating}
                isClearable
              />
            </Form.Group>

            <Form.Group className="mb-3" controlId="bulk_title">
              <Form.Label className="fw-semibold">
                Invoice Title / Cycle Name <span className="text-danger">*</span>
              </Form.Label>
              <Form.Control
                type="text"
                placeholder="e.g. August 2026 Monthly Fees"
                required
                disabled={bulkGenerating}
                value={bulkFormData.title}
                onChange={(e) => setBulkFormData({ ...bulkFormData, title: e.target.value })}
              />
            </Form.Group>

            <Row className="g-2">
              <Col md={6}>
                <Form.Group controlId="bulk_issue_date">
                  <Form.Label className="fw-semibold">Issue Date</Form.Label>
                  <Form.Control
                    type="date"
                    min={todayStr}
                    disabled={bulkGenerating}
                    value={bulkFormData.issue_date}
                    onChange={(e) => setBulkFormData({ ...bulkFormData, issue_date: e.target.value })}
                  />
                </Form.Group>
              </Col>
              <Col md={6}>
                <Form.Group controlId="bulk_due_date">
                  <Form.Label className="fw-semibold">Due Date</Form.Label>
                  <Form.Control
                    type="date"
                    min={bulkFormData.issue_date || todayStr}
                    disabled={bulkGenerating}
                    value={bulkFormData.due_date}
                    onChange={(e) => setBulkFormData({ ...bulkFormData, due_date: e.target.value })}
                  />
                </Form.Group>
              </Col>
            </Row>

            <Alert variant="info" className="py-2 px-3 small mt-3 mb-0 d-flex align-items-center">
              <i className="ti ti-shield-check fs-5 me-2 text-info flex-shrink-0"></i>
              <div>
                <strong>Duplicate Prevention:</strong> Fee structures that already have fees created for
                this Issue Date will be automatically skipped to prevent duplicate entries.
              </div>
            </Alert>
          </Modal.Body>

          <Modal.Footer className="bg-light">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => setShowBulkGenModal(false)}
              disabled={bulkGenerating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={bulkGenerating || publishedStructuresCount === 0}
            >
              {bulkGenerating ? (
                <>
                  <Spinner animation="border" size="sm" className="me-1" />
                  Processing Bulk Generation...
                </>
              ) : (
                'Start Bulk Generation'
              )}
            </Button>
          </Modal.Footer>
        </Form>
      </Modal>
    </div>
  );
};

export default FeesInvoices;
