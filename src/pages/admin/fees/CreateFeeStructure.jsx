import { useState, useEffect, useMemo } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { toast } from '../../../utils/toast';
import {
  Badge,
  Breadcrumb,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import { confirmAction } from '../../../utils/confirmModal';
import { usePermission } from '../../../hooks/usePermission';
import adminFeesApi from '../../../api/adminFees.api';
import adminAcademicApi from '../../../api/adminAcademic.api';
import { fetchRoutesApi } from '../../../api/adminTransport.api';
import { fetchHostelsApi } from '../../../api/adminHostel.api';
import { fetchInventoryKitsApi } from '../../../api/adminInventory.api';
import { unwrapListResponse } from '../../../utils/inventoryHelpers';
import AppSelect from '../../../components/common/AppSelect';
import { useBranch } from '../../../context/BranchContext';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import { decodeParam, encodeParam } from '../../../utils/idHelper';

const MONTHS_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

const DAYS_OF_MONTH = Array.from({ length: 31 }, (_, i) => i + 1);
const DAY_OPTIONS = DAYS_OF_MONTH.map((d) => ({ value: d, label: String(d) }));
const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];
const FREQUENCY_OPTIONS = [
  { value: 'Monthly', label: 'Monthly' },
  { value: 'Quarterly', label: 'Quarterly' },
  { value: 'Bi-Annually', label: 'Bi-Annually' },
  { value: 'Annually', label: 'Annually' },
  { value: 'One-Time', label: 'One-Time' },
];
const PARTIAL_PAYMENT_OPTIONS = [
  { value: 1, label: 'Yes (Partial Allowed)' },
  { value: 0, label: 'No (Full Payment Only)' },
];
const AUTO_ALLOCATE_OPTIONS = [
  { value: '1', label: 'Yes (Auto Assign to Students)' },
  { value: '0', label: 'No (Manual Assignment)' },
];

const createEmptyAcademicKitRow = () => ({
  kit_id: '',
});

const CreateFeeStructure = () => {
  const { id: rawId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const id = useMemo(() => {
    if (!rawId) return null;
    const decoded = decodeParam(rawId);
    return decoded ? String(decoded) : null;
  }, [rawId]);
  const isEditMode = Boolean(id);

  // Ensure edit URL always displays encoded ID (e.g. /edit/Mw== instead of /edit/3)
  useEffect(() => {
    if (!rawId || !id) return;
    const encoded = encodeParam(id);
    if (encoded && rawId !== encoded && /^\d+$/.test(String(rawId).trim())) {
      const encodedPath = location.pathname.replace(/\/[^/]+$/, `/${encoded}`);
      navigate(`${encodedPath}${location.search || ''}`, { replace: true });
    }
  }, [rawId, id, location.pathname, location.search, navigate]);

  const { user } = useSelector((state) => state.auth || {});
  const { isSuperAdmin } = usePermission();
  const { activeBranchId } = useBranch();

  const userBranchId = parsePositiveBranchId(user?.branch_id ?? user?.branchId);
  const resolvedActiveBranchId = useMemo(
    () =>
      parsePositiveBranchId(activeBranchId) ||
      parsePositiveBranchId(
        typeof window !== 'undefined' ? localStorage.getItem('active_branch_id') : null
      ) ||
      userBranchId,
    [activeBranchId, userBranchId]
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [classes, setClasses] = useState([]);
  const [academicYears, setAcademicYears] = useState([]);
  const [feeComponents, setFeeComponents] = useState([]);
  const [academicKits, setAcademicKits] = useState([]);
  const [savedAcademicKits, setSavedAcademicKits] = useState([]);
  const [kitsLoading, setKitsLoading] = useState(false);
  const [kitsLoaded, setKitsLoaded] = useState(false);
  const [academicKitRows, setAcademicKitRows] = useState([createEmptyAcademicKitRow()]);
  const [, setTransportRoutes] = useState([]);
  const [, setHostels] = useState([]);
  const [isOriginallyPublished, setIsOriginallyPublished] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    branch_id: resolvedActiveBranchId ? String(resolvedActiveBranchId) : '',
    class_id: [],
    academic_year_id: '',
    frequency: '',
    start_month: 1,
    generate_on_day: 1,
    due_day: 10,
    grace_period_days: 5,
    late_fee_type: '0',
    late_fee_amount: 50,
    allow_partial_payment: 1,
    is_published: 0,
    description: '',
    status: 1,
    auto_allocate: true,
    components: [],
  });

  const loadBranchScopedMasters = async (targetBranchId) => {
    const parsedBranch = parsePositiveBranchId(targetBranchId);
    const baseParams = parsedBranch ? { status: 1, branch_id: parsedBranch } : { status: 1 };

    const [classRes, yearRes, compRes] = await Promise.all([
      adminAcademicApi.getAllClasses(baseParams).catch(() => ({ data: [] })),
      adminAcademicApi.getAllAcademicYears(baseParams).catch(() => ({ data: [] })),
      adminFeesApi.getAllComponents(baseParams).catch(() => ({ data: { components: [] } })),
    ]);

    const classesList = Array.isArray(classRes?.data)
      ? classRes.data
      : Array.isArray(classRes?.data?.classes)
      ? classRes.data.classes
      : Array.isArray(classRes)
      ? classRes
      : [];
    const yearsList = Array.isArray(yearRes?.data?.academicYears)
      ? yearRes.data.academicYears
      : Array.isArray(yearRes?.data)
      ? yearRes.data
      : [];
    const compsList =
      compRes?.data?.components || (Array.isArray(compRes?.data) ? compRes.data : []);

    return { classesList, yearsList, compsList };
  };

  useEffect(() => {
    let isMounted = true;

    const loadInitialData = async () => {
      setLoading(true);
      try {
        const initialBranchId = !isSuperAdmin && userBranchId
          ? userBranchId
          : resolvedActiveBranchId;

        const [{ classesList, yearsList, compsList }, routesRes, hostelsRes] =
          await Promise.all([
            loadBranchScopedMasters(initialBranchId),
            fetchRoutesApi().catch(() => ({ data: [] })),
            fetchHostelsApi().catch(() => ({ data: [] })),
          ]);

        const routesList = Array.isArray(routesRes?.data)
          ? routesRes.data
          : Array.isArray(routesRes?.routes)
          ? routesRes.routes
          : [];
        const hostelsList = Array.isArray(hostelsRes?.data) ? hostelsRes.data : [];

        if (!isMounted) return;

        let activeClasses = classesList;
        let activeYears = yearsList;
        let activeComps = compsList;

        setClasses(activeClasses);
        setAcademicYears(activeYears);
        setFeeComponents(activeComps);
        if (routesList.length > 0) setTransportRoutes(routesList);
        if (hostelsList.length > 0) setHostels(hostelsList);

        if (isEditMode) {
          const structRes = await adminFeesApi.getStructureById(id);
          const detail = structRes?.data;
          if (!detail) {
            toast.error('Fee structure not found.');
            navigate('/admin/fees/structures');
            return;
          }

          if (Number(detail.is_published) === 1) {
            toast.error('A published fee structure cannot be edited.');
            navigate('/admin/fees/structures');
            return;
          }

          if (!isSuperAdmin) {
            if (!detail.branch_id) {
              toast.error('Only Super Admins can edit school-wide fee structures.');
              navigate('/admin/fees/structures');
              return;
            }
            if (userBranchId && String(detail.branch_id) !== String(userBranchId)) {
              toast.error('You do not have permission to edit fee structures of another campus.');
              navigate('/admin/fees/structures');
              return;
            }
          }

          const detailBranchId = parsePositiveBranchId(detail.branch_id);
          if (String(detailBranchId || '') !== String(initialBranchId || '')) {
            const branchScoped = await loadBranchScopedMasters(detailBranchId);
            if (!isMounted) return;
            activeClasses = branchScoped.classesList;
            activeYears = branchScoped.yearsList;
            activeComps = branchScoped.compsList;
            setClasses(activeClasses);
            setAcademicYears(activeYears);
            setFeeComponents(activeComps);
          }

          setIsOriginallyPublished(false);

          const selectedClassIds = detail.class_id
            ? String(detail.class_id)
                .split(',')
                .map((cid) => cid.trim())
                .filter(Boolean)
            : [];

          const detailComps = detail.components || [];
          let mappedComps = [];
          if (detailComps.length > 0) {
            mappedComps = detailComps.map((dc) => ({
              fee_component_id: String(dc.fee_component_id),
              amount: parseFloat(dc.amount) || '0.00',
              isLocked: false,
              component_name: dc.component_name || dc.name,
            }));
          } else {
            mappedComps = [
              {
                fee_component_id: activeComps.length > 0 ? String(activeComps[0].id) : '',
                amount: '0.00',
                isLocked: false,
              },
            ];
          }

          const preservedBranchId = detailBranchId || initialBranchId;
          const detailAcademicKits = Array.isArray(detail.academic_kits) ? detail.academic_kits : [];
          setSavedAcademicKits(detailAcademicKits);
          setAcademicKitRows(
            detailAcademicKits.length > 0
              ? detailAcademicKits.map((ak) => ({
                  kit_id: String(ak.kit_bundle_id ?? ak.kit_id ?? ak.id),
                }))
              : [createEmptyAcademicKitRow()]
          );

          setFormData({
            name: detail.name || '',
            branch_id: preservedBranchId ? String(preservedBranchId) : '',
            class_id: selectedClassIds,
            academic_year_id: detail.academic_year_id || '',
            frequency: detail.frequency || '',
            start_month: detail.start_month !== undefined ? Number(detail.start_month) : 1,
            generate_on_day: detail.generate_on_day ? Number(detail.generate_on_day) : 1,
            due_day: detail.due_day !== undefined ? Number(detail.due_day) : 10,
            grace_period_days: detail.grace_period_days !== undefined ? detail.grace_period_days : 5,
            late_fee_type: String(detail.late_fee_type || '0'),
            late_fee_amount: parseFloat(detail.late_fee_amount) || 50,
            allow_partial_payment:
              detail.allow_partial_payment !== undefined ? detail.allow_partial_payment : 1,
            is_published: 0,
            description: detail.description || '',
            status: detail.status !== undefined ? detail.status : 1,
            auto_allocate: true,
            components: mappedComps,
          });
        } else {
          // Create Mode: set defaults
          setSavedAcademicKits([]);
          setAcademicKitRows([createEmptyAcademicKitRow()]);
          const defaultYear =
            activeYears.find(
              (a) => Number(a.is_current) === 1 || String(a.is_current) === '1' || a.isCurrent
            )?.id || (activeYears.length > 0 ? activeYears[0].id : '');

          const defaultBranchId = initialBranchId ? String(initialBranchId) : '';

          setFormData({
            name: '',
            branch_id: defaultBranchId,
            class_id: activeClasses.map((c) => String(c.id)),
            academic_year_id: defaultYear,
            frequency: '',
            start_month: 1,
            generate_on_day: 1,
            due_day: 10,
            grace_period_days: 5,
            late_fee_type: '0',
            late_fee_amount: 50,
            allow_partial_payment: 1,
            is_published: 0,
            description: '',
            status: 1,
            auto_allocate: true,
            components: [
              {
                fee_component_id: activeComps.length > 0 ? String(activeComps[0].id) : '',
                amount: '0.00',
                isLocked: false,
              },
            ],
          });
        }
      } catch (err) {
        console.error('Failed to load data for fee structure form:', err);
        toast.error('Failed to load form data.');
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    loadInitialData();

    return () => {
      isMounted = false;
    };
  }, [id, isEditMode, navigate, isSuperAdmin, userBranchId, resolvedActiveBranchId]);

  const academicYearOptions = useMemo(
    () =>
      academicYears.map((ay) => ({
        value: String(ay.id),
        label: ay.academic_year,
      })),
    [academicYears]
  );

  const feeComponentOptions = useMemo(
    () =>
      feeComponents.map((fc) => ({
        value: String(fc.id),
        label: `${fc.name}${fc.code ? ` (${fc.code})` : ''}`,
      })),
    [feeComponents]
  );

  // Fetch active Inventory Academic Kits for the selected Academic Year & active branch
  useEffect(() => {
    if (loading) return;
    let active = true;

    const loadAcademicKits = async () => {
      try {
        setKitsLoading(true);
        const params = { status: 1 };
        if (formData.academic_year_id) {
          params.academicYearId = formData.academic_year_id;
        }
        const res = await fetchInventoryKitsApi(params);
        if (!active) return;
        setAcademicKits(unwrapListResponse(res));
        setKitsLoaded(true);
      } catch (err) {
        if (active) {
          setAcademicKits([]);
          setKitsLoaded(true);
          console.error('Failed to load academic kits:', err);
        }
      } finally {
        if (active) setKitsLoading(false);
      }
    };

    loadAcademicKits();
    return () => {
      active = false;
    };
  }, [loading, formData.academic_year_id, formData.branch_id, resolvedActiveBranchId]);

  const availableAcademicKits = useMemo(() => {
    const selectedIds = Array.isArray(formData.class_id)
      ? formData.class_id.map((cid) => Number(cid)).filter((n) => Number.isFinite(n) && n > 0)
      : [];
    if (selectedIds.length === 0) return [];

    // Merge fetched active kits with any previously saved kits from edit detail
    // so saved selections always render immediately and cleanly
    const mergedMap = new Map();
    for (const sk of savedAcademicKits) {
      const skId = Number(sk.kit_bundle_id ?? sk.kit_id ?? sk.id);
      if (skId > 0) {
        mergedMap.set(String(skId), { ...sk, id: skId });
      }
    }
    for (const kit of academicKits) {
      const kId = Number(kit.id);
      if (kId > 0) {
        mergedMap.set(String(kId), kit);
      }
    }

    const activeBranchFilter = parsePositiveBranchId(formData.branch_id || resolvedActiveBranchId);
    const savedIdSet = new Set(
      savedAcademicKits.map((sk) => String(sk.kit_bundle_id ?? sk.kit_id ?? sk.id))
    );

    return Array.from(mergedMap.values()).filter((kit) => {
      if (
        !savedIdSet.has(String(kit.id)) &&
        activeBranchFilter &&
        kit.branch_id &&
        Number(kit.branch_id) !== activeBranchFilter
      ) {
        return false;
      }

      const kitClassIds =
        Array.isArray(kit.class_ids) && kit.class_ids.length > 0
          ? kit.class_ids.map((idVal) => Number(idVal))
          : kit.class_id
          ? [Number(kit.class_id)]
          : [];

      if (kitClassIds.length === 0) {
        return true;
      }

      return kitClassIds.some((cid) => selectedIds.includes(cid));
    });
  }, [
    formData.class_id,
    formData.branch_id,
    resolvedActiveBranchId,
    academicKits,
    savedAcademicKits,
  ]);

  const availableKitById = useMemo(() => {
    const map = new Map();
    for (const kit of availableAcademicKits) {
      map.set(String(kit.id), kit);
    }
    return map;
  }, [availableAcademicKits]);

  const academicKitOptions = useMemo(
    () =>
      availableAcademicKits.map((kit) => {
        const classLabel =
          Array.isArray(kit.class_names) && kit.class_names.length > 0
            ? ` — ${kit.class_names.join(', ')}`
            : kit.class_name
            ? ` — ${kit.class_name}`
            : '';
        return {
          value: String(kit.id),
          label: `${kit.bundle_name}${kit.bundle_code ? ` (${kit.bundle_code})` : ''}${classLabel}`,
        };
      }),
    [availableAcademicKits]
  );

  // Clear any selected kit row that no longer matches the currently selected Target Classes
  // (only after kits have finished loading so edit-mode saved kits are never cleared prematurely)
  useEffect(() => {
    if (loading || kitsLoading || !kitsLoaded) return;
    setAcademicKitRows((prev) => {
      let changed = false;
      const next = prev.map((row) => {
        if (row.kit_id && !availableKitById.has(String(row.kit_id))) {
          changed = true;
          return { ...row, kit_id: '' };
        }
        return row;
      });
      return changed ? next : prev;
    });
  }, [loading, kitsLoading, kitsLoaded, availableKitById]);

  const handleAddAcademicKitRow = () => {
    setAcademicKitRows((prev) => [...prev, createEmptyAcademicKitRow()]);
  };

  const handleRemoveAcademicKitRow = (idx) => {
    setAcademicKitRows((prev) => {
      if (prev.length <= 1) {
        return prev[0]?.kit_id ? [createEmptyAcademicKitRow()] : prev;
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleAcademicKitRowChange = (idx, kitId) => {
    setAcademicKitRows((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], kit_id: kitId ? String(kitId) : '' };
      return next;
    });
  };

  const totalSelectedKitsValue = useMemo(() => {
    return academicKitRows.reduce((sum, row) => {
      const kit = row.kit_id ? availableKitById.get(String(row.kit_id)) : null;
      if (!kit) return sum;
      const kitItems = Array.isArray(kit.items) ? kit.items : [];
      const kitValue =
        kit.allocated_total !== undefined && kit.allocated_total !== null
          ? Number(kit.allocated_total)
          : kitItems.reduce(
              (s, it) =>
                s + (parseFloat(it.quantity) || 0) * (parseFloat(it.unit_price_allocated) || 0),
              0
            );
      return sum + (Number.isFinite(kitValue) ? kitValue : 0);
    }, 0);
  }, [academicKitRows, availableKitById]);

  const totalFeeComponentsAmount = useMemo(() => {
    return formData.components.reduce((sum, comp) => {
      if (!comp.fee_component_id) return sum;
      const selectedFc = feeComponents.find(
        (fc) => String(fc.id) === String(comp.fee_component_id)
      );
      const isSpecial =
        selectedFc &&
        (selectedFc.name?.toLowerCase().includes('hostel') ||
          selectedFc.name?.toLowerCase().includes('transport') ||
          selectedFc.code?.toLowerCase() === 'hostel' ||
          selectedFc.code?.toLowerCase() === 'trans');
      if (isSpecial) return sum;
      return sum + (parseFloat(comp.amount) || 0);
    }, 0);
  }, [formData.components, feeComponents]);

  const combinedTotalAmount = useMemo(
    () => totalFeeComponentsAmount + totalSelectedKitsValue,
    [totalFeeComponentsAmount, totalSelectedKitsValue]
  );

  const hasSelectedFeeComponents = useMemo(
    () => formData.components.some((comp) => Boolean(comp.fee_component_id)),
    [formData.components]
  );

  const hasSelectedAcademicKits = useMemo(
    () => academicKitRows.some((row) => Boolean(row.kit_id) && availableKitById.has(String(row.kit_id))),
    [academicKitRows, availableKitById]
  );

  // Target Classes Handlers
  const handleClassCheckboxToggle = (classId) => {
    const cidStr = String(classId);
    setFormData((prev) => {
      const exists = prev.class_id.includes(cidStr);
      const newClasses = exists
        ? prev.class_id.filter((cid) => cid !== cidStr)
        : [...prev.class_id, cidStr];
      return { ...prev, class_id: newClasses };
    });
  };

  const handleSelectAllClasses = (e) => {
    if (e.target.checked) {
      setFormData((prev) => ({
        ...prev,
        class_id: classes.map((c) => String(c.id)),
      }));
    } else {
      setFormData((prev) => ({
        ...prev,
        class_id: [],
      }));
    }
  };

  // Line Item Handlers
  const handleAddRow = () => {
    setFormData((prev) => ({
      ...prev,
      components: [
        ...prev.components,
        {
          fee_component_id: feeComponents.length > 0 ? String(feeComponents[0].id) : '',
          amount: '0.00',
          isLocked: false,
        },
      ],
    }));
  };

  const handleRemoveRow = (index) => {
    if (formData.components.length <= 1) return;
    setFormData((prev) => ({
      ...prev,
      components: prev.components.filter((_, i) => i !== index),
    }));
  };

  const handleRowComponentChange = (index, value) => {
    setFormData((prev) => {
      const updated = [...prev.components];
      const selectedFc = feeComponents.find((fc) => String(fc.id) === String(value));
      const isDynamic =
        selectedFc &&
        (selectedFc.name?.toLowerCase().includes('hostel') ||
          selectedFc.name?.toLowerCase().includes('transport') ||
          selectedFc.code?.toLowerCase() === 'hostel' ||
          selectedFc.code?.toLowerCase() === 'trans');

      updated[index] = {
        ...updated[index],
        fee_component_id: value,
        amount: isDynamic ? '0.00' : updated[index].amount,
        component_name: selectedFc?.name || '',
      };
      return { ...prev, components: updated };
    });
  };

  const handleRowAmountChange = (index, value) => {
    setFormData((prev) => {
      const updated = [...prev.components];
      updated[index] = {
        ...updated[index],
        amount: value,
      };
      return { ...prev, components: updated };
    });
  };

  // Form Submit Handler
  const handleSubmit = async (e, publishOverride = null) => {
    if (e && e.preventDefault) e.preventDefault();

    if (isOriginallyPublished) {
      toast.error('A published fee structure cannot be edited.');
      return;
    }

    if (!formData.name.trim()) {
      toast.warning('Please enter Structure Name.');
      return;
    }
    if (!formData.frequency || !formData.frequency.trim()) {
      toast.warning('Please select Billing Frequency.');
      return;
    }
    if (formData.class_id.length === 0) {
      toast.warning('Please select at least one Target Class.');
      return;
    }

    const resolvedComponents = [];
    for (const c of formData.components) {
      if (!c.fee_component_id) continue;
      const compId = parseInt(c.fee_component_id, 10);
      const selectedFc = feeComponents.find(
        (fc) => fc.id === compId || String(fc.id) === String(c.fee_component_id)
      );
      const isDynamic =
        selectedFc &&
        (selectedFc.name?.toLowerCase().includes('hostel') ||
          selectedFc.name?.toLowerCase().includes('transport') ||
          selectedFc.code?.toLowerCase() === 'hostel' ||
          selectedFc.code?.toLowerCase() === 'trans');

      resolvedComponents.push({
        fee_component_id: compId,
        amount: isDynamic ? 0 : parseFloat(c.amount) || 0,
      });
    }

    if (resolvedComponents.length === 0) {
      toast.warning('Please select at least one Fee Component.');
      return;
    }

    const isPublishedVal =
      publishOverride !== null && publishOverride !== undefined
        ? publishOverride
          ? 1
          : 0
        : Number(formData.is_published) === 1
        ? 1
        : 0;

    if (isPublishedVal === 1) {
      const confirmPublish = await confirmAction({
        title: 'Publish Fee Structure',
        message:
          'Are you sure you want to publish this fee structure? Once published, it cannot be edited or deleted.',
        confirmText: 'Yes, Publish',
        variant: 'primary',
      });
      if (!confirmPublish) return;
    }

    const targetBranchId = isEditMode
      ? parsePositiveBranchId(formData.branch_id) || resolvedActiveBranchId || null
      : resolvedActiveBranchId || parsePositiveBranchId(formData.branch_id) || null;

    const resolvedAcademicKits = [];
    const seenKitIds = new Set();
    for (const row of academicKitRows) {
      const kitId = parseInt(row.kit_id, 10);
      if (!kitId || seenKitIds.has(kitId)) continue;
      seenKitIds.add(kitId);
      const kitObj = availableKitById.get(String(kitId));
      const kitItems = Array.isArray(kitObj?.items) ? kitObj.items : [];
      const kitAmount = kitObj
        ? kitObj.allocated_total !== undefined && kitObj.allocated_total !== null
          ? Number(kitObj.allocated_total)
          : kitItems.reduce(
              (sum, it) =>
                sum + (parseFloat(it.quantity) || 0) * (parseFloat(it.unit_price_allocated) || 0),
              0
            )
        : 0;
      resolvedAcademicKits.push({
        kit_bundle_id: kitId,
        amount: Number.isFinite(kitAmount) ? kitAmount : 0,
      });
    }

    const payload = {
      ...formData,
      status: parseInt(formData.status, 10) || 1,
      id: isEditMode ? id : undefined,
      start_month: parseInt(formData.start_month, 10) || 1,
      generate_on_day: parseInt(formData.generate_on_day, 10) || 1,
      due_day: parseInt(formData.due_day, 10) || 10,
      is_published: isPublishedVal,
      branch_id: targetBranchId,
      class_id: formData.class_id.join(','),
      components: resolvedComponents,
      academic_kits: resolvedAcademicKits,
      auto_allocate: formData.auto_allocate !== false,
    };

    try {
      setSaving(true);
      const res = await adminFeesApi.saveStructure(payload);
      toast.success(
        res?.message ||
          (isPublishedVal === 1
            ? 'Fee structure published successfully.'
            : isEditMode
            ? 'Fee structure updated successfully.'
            : 'Fee structure created as Draft successfully.')
      );
      navigate('/admin/fees/structures');
    } catch (err) {
      console.error('Failed to save fee structure:', err);
      toast.error(err.response?.data?.message || err.message || 'Failed to save fee structure.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="content">
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" className="me-2" />
          <span className="text-muted">Loading fee structure details...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col xs="auto">
          <h3 className="mb-1 fw-bold">
            {isEditMode ? 'Edit Fee Structure' : 'Create Master Fee Structure'}
          </h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/dashboard' }}>
              Fees
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/fees/structures' }}>
              Fee Structures
            </Breadcrumb.Item>
            <Breadcrumb.Item active>
              {isEditMode ? 'Edit Structure' : 'Create Structure'}
            </Breadcrumb.Item>
          </Breadcrumb>
        </Col>
        <Col xs="auto">
          <Button as={Link} to="/admin/fees/structures" variant="outline-secondary">
            <i className="ti ti-arrow-left me-1"></i>Back to Fee Structures
          </Button>
        </Col>
      </Row>

      <Form onSubmit={(e) => handleSubmit(e)}>
        {/* Card 1: Basic Information & Target Classes */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              1. Basic &amp; Academic Scope
            </Card.Title>
            <Badge bg="warning" text="dark" className="py-2 px-3">
              <i className="ti ti-clock me-1"></i>Draft by Default
            </Badge>
          </Card.Header>
          <Card.Body className="p-4">
            <Row className="g-3 mb-4">
              <Col md={5}>
                <Form.Group controlId="structureName">
                  <Form.Label className="fw-semibold">
                    Structure Name <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    name="name"
                    placeholder="e.g. Grade 10 - Annual Fee Structure"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  />
                  <Form.Text className="text-muted">
                    Descriptive name for this fee package
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureAcademicYear">
                  <Form.Label className="fw-semibold">
                    Academic Year <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureAcademicYear"
                    options={academicYearOptions}
                    value={
                      academicYearOptions.find(
                        (o) => String(o.value) === String(formData.academic_year_id)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, academic_year_id: opt ? opt.value : '' })
                    }
                    placeholder="-- Year --"
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Academic session</Form.Text>
                </Form.Group>
              </Col>

              <Col md={4}>
                <Form.Group controlId="structureStatus">
                  <Form.Label className="fw-semibold">
                    Operational Status <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureStatus"
                    name="status"
                    options={STATUS_OPTIONS}
                    value={
                      STATUS_OPTIONS.find((o) => Number(o.value) === Number(formData.status)) ||
                      null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, status: opt ? Number(opt.value) : 1 })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">
                    Inactive structures are excluded from invoice generation
                  </Form.Text>
                </Form.Group>
              </Col>
            </Row>

            {/* Target Classes */}
            <div className="mb-2">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <Form.Label className="fw-semibold mb-0">
                  Target Classes <span className="text-danger">*</span>
                </Form.Label>
                <Form.Check
                  type="checkbox"
                  inline
                  id="selectAllClassesCheck"
                  className="mb-0"
                  checked={formData.class_id.length === classes.length && classes.length > 0}
                  onChange={handleSelectAllClasses}
                  label={<span className="small fw-semibold text-primary">Select All Classes</span>}
                />
              </div>

              <div className="border rounded p-3 bg-light" style={{ minHeight: '80px' }}>
                <div className="d-flex flex-wrap gap-2">
                  {classes.map((cls) => {
                    const isChecked = formData.class_id.includes(String(cls.id));
                    return (
                      <Badge
                        key={`opt-cls-${cls.id}`}
                        bg={isChecked ? 'primary' : 'white'}
                        text={isChecked ? undefined : 'dark'}
                        onClick={() => handleClassCheckboxToggle(cls.id)}
                        className={`px-3 py-2 fw-medium ${isChecked ? 'shadow-sm' : 'border'}`}
                        style={{
                          cursor: 'pointer',
                          userSelect: 'none',
                          transition: 'all 0.15s ease-in-out',
                        }}
                      >
                        {cls.class_name} {isChecked ? '✓' : '+'}
                      </Badge>
                    );
                  })}
                </div>
              </div>
              <Form.Text className="text-muted d-block mt-1">
                Click class pills above to select or unselect target classes
              </Form.Text>
            </div>
          </Card.Body>
        </Card>

        {/* Card 2: Fee Schedule & Rules */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              2. Billing Schedule &amp; Payment Rules
            </Card.Title>
          </Card.Header>
          <Card.Body className="p-4">
            <Row className="g-3 mb-4">
              <Col md={3}>
                <Form.Group controlId="structureFrequency">
                  <Form.Label className="fw-semibold">
                    Billing Frequency <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureFrequency"
                    name="frequency"
                    options={FREQUENCY_OPTIONS}
                    value={FREQUENCY_OPTIONS.find((o) => o.value === formData.frequency) || null}
                    onChange={(opt) =>
                      setFormData({ ...formData, frequency: opt ? opt.value : '' })
                    }
                    placeholder="-- Select Frequency --"
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Recurring billing cadence</Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureStartMonth">
                  <Form.Label className="fw-semibold">
                    Fee Starting Month <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureStartMonth"
                    name="start_month"
                    options={MONTHS_OPTIONS}
                    value={
                      MONTHS_OPTIONS.find(
                        (o) => Number(o.value) === Number(formData.start_month)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, start_month: opt ? Number(opt.value) : 1 })
                    }
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Month fee cycle commences</Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureGenerateDay">
                  <Form.Label className="fw-semibold">
                    Fee Starting Date <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    inputId="structureGenerateDay"
                    name="generate_on_day"
                    options={DAY_OPTIONS}
                    value={
                      DAY_OPTIONS.find(
                        (o) => Number(o.value) === Number(formData.generate_on_day)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, generate_on_day: opt ? Number(opt.value) : 1 })
                    }
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">
                    Day of month (1-31) fees are generated
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureDueDay">
                  <Form.Label className="fw-semibold">Due Day (Day of Month)</Form.Label>
                  <AppSelect
                    inputId="structureDueDay"
                    name="due_day"
                    options={DAY_OPTIONS}
                    value={
                      DAY_OPTIONS.find((o) => Number(o.value) === Number(formData.due_day)) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, due_day: opt ? Number(opt.value) : 10 })
                    }
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Day of month payment is due</Form.Text>
                </Form.Group>
              </Col>
            </Row>

            <Row className="g-3">
              <Col md={3}>
                <Form.Group controlId="structureGraceDays">
                  <Form.Label className="fw-semibold">Grace Days</Form.Label>
                  <Form.Control
                    type="number"
                    name="grace_period_days"
                    value={formData.grace_period_days}
                    min={0}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) =>
                      setFormData({ ...formData, grace_period_days: e.target.value })
                    }
                  />
                  <Form.Text className="text-muted">
                    Days after due date before late fees
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureLateFee">
                  <Form.Label className="fw-semibold">Late Fee (₹)</Form.Label>
                  <Form.Control
                    type="number"
                    step="0.01"
                    name="late_fee_amount"
                    value={formData.late_fee_amount}
                    onWheel={(e) => e.currentTarget.blur()}
                    onChange={(e) => setFormData({ ...formData, late_fee_amount: e.target.value })}
                  />
                  <Form.Text className="text-muted">Penalty applied after grace days</Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structurePartialPay">
                  <Form.Label className="fw-semibold">Allow Partial Payment?</Form.Label>
                  <AppSelect
                    inputId="structurePartialPay"
                    name="allow_partial_payment"
                    options={PARTIAL_PAYMENT_OPTIONS}
                    value={
                      PARTIAL_PAYMENT_OPTIONS.find(
                        (o) => Number(o.value) === Number(formData.allow_partial_payment)
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({
                        ...formData,
                        allow_partial_payment: opt ? Number(opt.value) : 1,
                      })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">
                    Whether parents can pay in installments
                  </Form.Text>
                </Form.Group>
              </Col>

              <Col md={3}>
                <Form.Group controlId="structureAutoAllocate">
                  <Form.Label className="fw-semibold">Auto-Assign on Publish?</Form.Label>
                  <AppSelect
                    inputId="structureAutoAllocate"
                    name="auto_allocate"
                    options={AUTO_ALLOCATE_OPTIONS}
                    value={
                      AUTO_ALLOCATE_OPTIONS.find(
                        (o) => o.value === (formData.auto_allocate ? '1' : '0')
                      ) || null
                    }
                    onChange={(opt) =>
                      setFormData({ ...formData, auto_allocate: opt ? opt.value === '1' : true })
                    }
                    isSearchable={false}
                    isClearable={false}
                  />
                  <Form.Text className="text-muted">Applies when published</Form.Text>
                </Form.Group>
              </Col>
            </Row>
          </Card.Body>
        </Card>

        {/* Card 3: Fee Components & Total Calculation */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              3. Fee Line Items / Components Breakdown
            </Card.Title>
          </Card.Header>
          <Card.Body className="p-4">
            <div className="mb-3">
              <Table
                striped
                bordered
                hover
                responsive
                className="align-middle mb-0"
                id="structure_items_table"
              >
                <thead className="table-light">
                  <tr>
                    <th>Select Fee Component</th>
                    <th style={{ width: '240px' }}>Amount (₹)</th>
                    <th style={{ width: '70px' }} className="text-center">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {formData.components.map((comp, idx) => {
                    const selectedFc = feeComponents.find(
                      (fc) => String(fc.id) === String(comp.fee_component_id)
                    );
                    const isSpecial =
                      selectedFc &&
                      (selectedFc.name?.toLowerCase().includes('hostel') ||
                        selectedFc.name?.toLowerCase().includes('transport') ||
                        selectedFc.code?.toLowerCase() === 'hostel' ||
                        selectedFc.code?.toLowerCase() === 'trans');

                    return (
                      <tr key={`form-row-${idx}`}>
                        <td>
                          <AppSelect
                            inputId={`fee-component-select-${idx}`}
                            options={feeComponentOptions}
                            value={
                              feeComponentOptions.find(
                                (o) => String(o.value) === String(comp.fee_component_id)
                              ) || null
                            }
                            onChange={(opt) => handleRowComponentChange(idx, opt ? opt.value : '')}
                            placeholder="-- Select Component --"
                          />
                          {isSpecial && (
                            <div className="text-primary small mt-1">
                              <i className="ti ti-info-circle me-1"></i>
                              {selectedFc.name.toLowerCase().includes('hostel')
                                ? 'Dynamic Hostel Fee: resolved per student room allocation'
                                : 'Dynamic Transport Fee: resolved per student route assignment'}
                            </div>
                          )}
                        </td>
                        <td>
                          {isSpecial ? (
                            <InputGroup>
                              <InputGroup.Text className="bg-light text-muted">₹</InputGroup.Text>
                              <Form.Control
                                type="text"
                                className="bg-light text-muted"
                                value="Dynamic per Student"
                                disabled
                                title="Hostel/Transport rates are dynamic based on assigned room/route"
                              />
                            </InputGroup>
                          ) : (
                            <InputGroup>
                              <InputGroup.Text>₹</InputGroup.Text>
                              <Form.Control
                                type="number"
                                step="0.01"
                                min={0}
                                placeholder="0.00"
                                value={comp.amount}
                                onWheel={(e) => e.currentTarget.blur()}
                                onChange={(e) => handleRowAmountChange(idx, e.target.value)}
                              />
                            </InputGroup>
                          )}
                        </td>
                        <td className="text-center">
                          <Button
                            type="button"
                            variant="outline-danger"
                            size="sm"
                            onClick={() => handleRemoveRow(idx)}
                            disabled={formData.components.length <= 1}
                            title="Remove row"
                          >
                            <i className="ti ti-trash"></i>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </Table>
            </div>

            <Button type="button" variant="outline-primary" size="sm" onClick={handleAddRow}>
              <i className="ti ti-plus me-1"></i>Add Fee Component
            </Button>
          </Card.Body>
        </Card>

        {/* Card 4: Academic Kit */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3 d-flex align-items-center justify-content-between flex-wrap gap-2">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              4. Academic Kit
            </Card.Title>
            <Button
              type="button"
              variant="outline-primary"
              size="sm"
              onClick={handleAddAcademicKitRow}
              disabled={formData.class_id.length === 0 || kitsLoading}
            >
              + Add Line
            </Button>
          </Card.Header>
          <Card.Body className="p-4">
            <Table bordered hover responsive className="align-middle mb-0">
              <thead className="table-light">
                <tr className="small text-muted">
                  <th style={{ width: '48px' }} className="text-center">
                    #
                  </th>
                  <th style={{ minWidth: '280px' }}>Academic Kit</th>
                  <th style={{ minWidth: '260px' }}>Kit Items</th>
                  <th style={{ width: '150px' }} className="text-end">
                    Kit Value (₹)
                  </th>
                  <th style={{ width: '90px' }} className="text-center">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {academicKitRows.map((row, idx) => {
                  const selectedKit = row.kit_id ? availableKitById.get(String(row.kit_id)) : null;
                  const kitItems = Array.isArray(selectedKit?.items) ? selectedKit.items : [];
                  const kitValue = selectedKit
                    ? selectedKit.allocated_total !== undefined &&
                      selectedKit.allocated_total !== null
                      ? Number(selectedKit.allocated_total)
                      : kitItems.reduce(
                          (sum, it) =>
                            sum +
                            (parseFloat(it.quantity) || 0) *
                              (parseFloat(it.unit_price_allocated) || 0),
                          0
                        )
                    : 0;

                  const selectedInOtherRows = new Set(
                    academicKitRows
                      .filter((_, otherIdx) => otherIdx !== idx)
                      .map((r) => String(r.kit_id))
                      .filter(Boolean)
                  );
                  const rowKitOptions = academicKitOptions.filter(
                    (opt) => !selectedInOtherRows.has(String(opt.value))
                  );

                  return (
                    <tr key={`academic-kit-row-${idx}`}>
                      <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                      <td>
                        <AppSelect
                          inputId={`academic-kit-select-${idx}`}
                          options={rowKitOptions}
                          value={
                            academicKitOptions.find(
                              (opt) => String(opt.value) === String(row.kit_id)
                            ) || null
                          }
                          onChange={(opt) =>
                            handleAcademicKitRowChange(idx, opt ? opt.value : '')
                          }
                          placeholder={
                            formData.class_id.length === 0
                              ? 'Select Target Classes first'
                              : kitsLoading
                              ? 'Loading academic kits...'
                              : 'Select Academic Kit'
                          }
                          isDisabled={formData.class_id.length === 0 || kitsLoading}
                          isClearable
                          noOptionsMessage={() => 'No academic kits found for selected classes'}
                        />
                      </td>
                      <td className="small">
                        {!selectedKit ? (
                          <span className="text-muted">-</span>
                        ) : kitItems.length === 0 ? (
                          <span className="text-muted">No items listed</span>
                        ) : (
                          <div className="d-flex flex-wrap gap-1">
                            {kitItems.map((it, itemIdx) => (
                              <Badge
                                key={`kit-${selectedKit.id}-item-${it.id || itemIdx}`}
                                bg="light"
                                text="dark"
                                className="border fw-normal"
                              >
                                {it.item_name} &times; {Number(it.quantity || 0)}
                                {it.unit_symbol ? ` ${it.unit_symbol}` : ''}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="text-end fw-semibold text-primary">
                        {selectedKit
                          ? `₹${kitValue.toLocaleString('en-IN', {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`
                          : '-'}
                      </td>
                      <td className="text-center">
                        <Button
                          type="button"
                          variant="outline-danger"
                          size="sm"
                          title="Remove Line"
                          disabled={academicKitRows.length <= 1 && !row.kit_id}
                          onClick={() => handleRemoveAcademicKitRow(idx)}
                        >
                          Remove
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {totalSelectedKitsValue > 0 && (
                <tfoot className="table-light border-top">
                  <tr>
                    <th colSpan={3} className="text-end fw-bold">
                      Total Academic Kit Value:
                    </th>
                    <th className="text-end fw-bold text-primary fs-6">
                      ₹
                      {totalSelectedKitsValue.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </th>
                    <th />
                  </tr>
                </tfoot>
              )}
            </Table>
          </Card.Body>
        </Card>

        {/* Combined Total Amount (Fee Line Items + Academic Kit) */}
        {(hasSelectedFeeComponents || hasSelectedAcademicKits) && (
          <Card className="shadow-sm border-primary-subtle mb-4">
            <Card.Body className="py-3 px-4 d-flex align-items-center justify-content-end gap-2">
              <span className="fw-bold text-dark fs-6">Total Amount:</span>
              <span className="fw-bold text-primary fs-5">
                ₹
                {combinedTotalAmount.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </Card.Body>
          </Card>
        )}

        {/* Card 5: Description / Remarks */}
        <Card className="shadow-sm mb-4">
          <Card.Header className="bg-white py-3">
            <Card.Title as="h5" className="mb-0 text-dark fw-bold">
              5. Description &amp; Notes
            </Card.Title>
          </Card.Header>
          <Card.Body className="p-4">
            <Form.Control
              as="textarea"
              name="description"
              rows={3}
              placeholder="Add optional notes, instructions or breakdown remarks for this fee structure..."
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </Card.Body>
        </Card>

        {/* Action Buttons */}
        <Card className="shadow-sm mb-5">
          <Card.Body className="d-flex align-items-center justify-content-between flex-wrap gap-2 py-3">
            <Button as={Link} to="/admin/fees/structures" variant="outline-secondary" className="px-4">
              Cancel
            </Button>
            <Stack direction="horizontal" gap={2} className="flex-wrap">
              <Button
                type="button"
                variant="outline-primary"
                className="px-4"
                disabled={saving}
                onClick={(e) => handleSubmit(e, false)}
              >
                {saving ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Saving...
                  </>
                ) : (
                  <>
                    <i className="ti ti-device-floppy me-1"></i>Save as Draft
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="success"
                className="px-4"
                disabled={saving}
                onClick={(e) => handleSubmit(e, true)}
              >
                {saving ? (
                  <>
                    <Spinner animation="border" size="sm" className="me-1" />
                    Publishing...
                  </>
                ) : (
                  <>
                    <i className="ti ti-check me-1"></i>Publish Fee Structure
                  </>
                )}
              </Button>
            </Stack>
          </Card.Body>
        </Card>
      </Form>
    </div>
  );
};

export default CreateFeeStructure;
