import { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Badge,
  Breadcrumb,
  Button,
  ButtonGroup,
  Card,
  Col,
  Form,
  Row,
  Spinner,
} from 'react-bootstrap';
import { toast } from '../../../utils/toast';
import {
  fetchNoticeByIdApi,
  createNoticeApi,
  updateNoticeApi,
  searchAnnouncementUsersApi,
} from '../../../api/adminAnnouncement.api';
import { fetchClassesApi, fetchSectionsApi } from '../../../api/adminAcademic.api';
import { fetchBranchesApi } from '../../../api/branch.api';
import adminPermissionApi from '../../../api/adminPermission.api';
import usePermission from '../../../hooks/usePermission';
import { useBranch } from '../../../context/BranchContext';
import AppSelect from '../../../components/common/AppSelect';
import RichTextEditor from '../../../components/common/RichTextEditor';
import { clearRichTextDraft, isRichTextEmpty } from '../../../utils/richText.util';
import { parsePositiveBranchId } from '../../../utils/branchHeader.util';
import { decodeParam } from '../../../utils/idHelper';

const NOTICE_DRAFT_KEY = 'growvidya_draft_notice';

const STATUS_OPTIONS = [
  { value: 1, label: 'Active' },
  { value: 2, label: 'Inactive' },
];

const CORE_ROLE_PILLS = [
  { id: 'student', label: 'Students', icon: 'ti-school' },
  { id: 'parent', label: 'Parents', icon: 'ti-users' },
  { id: 'teacher', label: 'Teachers', icon: 'ti-user-check' },
  { id: 'staff', label: 'Staff', icon: 'ti-users-group' },
];

const getCurrentDateTimeLocal = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date();
  const valid = isNaN(d.getTime()) ? new Date() : d;
  const year = valid.getFullYear();
  const month = String(valid.getMonth() + 1).padStart(2, '0');
  const day = String(valid.getDate()).padStart(2, '0');
  const hours = String(valid.getHours()).padStart(2, '0');
  const minutes = String(valid.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

const getInitialActiveBranchId = () => {
  if (typeof window === 'undefined') return null;
  return parsePositiveBranchId(localStorage.getItem('active_branch_id'));
};

const EditNotice = () => {
  const navigate = useNavigate();
  const { id: rawId } = useParams();
  const id = decodeParam(rawId);
  const isEdit = Boolean(id);
  const { isSuperAdmin } = usePermission();
  const { branches: contextBranches, activeBranchId } = useBranch();

  const activeGlobalBranchId = useMemo(
    () => parsePositiveBranchId(activeBranchId) || getInitialActiveBranchId(),
    [activeBranchId]
  );

  const [formData, setFormData] = useState({
    title: '',
    publish_on: getCurrentDateTimeLocal(),
    message: '',
    status: 1,
    branch_id: activeGlobalBranchId,
    target_type: 'all', // 'all' | 'class_section' | 'specific_users'
    target_classes: [],
    target_sections: [],
    target_roles: ['student', 'parent', 'teacher'],
    target_user_ids: [],
    selected_core_roles: ['student', 'parent', 'teacher', 'staff'],
    selected_staff_roles: [], // empty = all staff roles
  });

  const [classList, setClassList] = useState([]);
  const [sectionList, setSectionList] = useState([]);
  const [staffRoleList, setStaffRoleList] = useState([]);
  const [branchList, setBranchList] = useState(() =>
    isSuperAdmin && Array.isArray(contextBranches)
      ? contextBranches.filter((b) => b && Number(b.status ?? 1) === 1)
      : []
  );
  const [masterLoading, setMasterLoading] = useState(false);

  const prevGlobalBranchRef = useRef(activeGlobalBranchId);
  const hasManualCampusChoiceRef = useRef(false);

  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [userSuggestions, setUserSuggestions] = useState([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);

  const loadClassesAndSectionsForBranch = async (targetBranchId) => {
    const parsedBranch = parsePositiveBranchId(targetBranchId);
    const branchParam = parsedBranch ? { branch_id: parsedBranch } : { branch_id: 'all' };
    const [cRes, sRes] = await Promise.allSettled([
      fetchClassesApi(branchParam),
      fetchSectionsApi(branchParam),
    ]);
    if (cRes.status === 'fulfilled') {
      const raw =
        cRes.value?.data?.classes || cRes.value?.classes || cRes.value?.data || cRes.value;
      setClassList(Array.isArray(raw) ? raw : []);
    }
    if (sRes.status === 'fulfilled') {
      const raw =
        sRes.value?.data?.sections || sRes.value?.sections || sRes.value?.data || sRes.value;
      setSectionList(Array.isArray(raw) ? raw : []);
    }
  };

  // Sync Add mode default Target Campus when global active branch hydrates or switches
  useEffect(() => {
    if (isEdit) return;
    if (activeGlobalBranchId === prevGlobalBranchRef.current) return;
    const hadPrevious = Boolean(prevGlobalBranchRef.current);
    prevGlobalBranchRef.current = activeGlobalBranchId;

    if (!activeGlobalBranchId) return;
    if (!hadPrevious && hasManualCampusChoiceRef.current) return;

    hasManualCampusChoiceRef.current = false;
    setFormData((prev) => ({
      ...prev,
      branch_id: activeGlobalBranchId,
      ...(hadPrevious
        ? {
            target_classes: [],
            target_sections: [],
            target_user_ids: [],
          }
        : {}),
    }));
    if (hadPrevious) {
      setUserSuggestions([]);
      setUserSearchQuery('');
    }
    loadClassesAndSectionsForBranch(activeGlobalBranchId).catch(() => {});
  }, [activeGlobalBranchId, isEdit]);

  // 1. Load Classes, Sections, Dynamic Staff Roles & Active Branches (for Super Admin)
  useEffect(() => {
    const loadMasterData = async () => {
      try {
        setMasterLoading(true);
        const initialBranch = getInitialActiveBranchId();
        const branchParam = initialBranch ? { branch_id: initialBranch } : { branch_id: 'all' };
        const [cRes, sRes, rRes, bRes] = await Promise.allSettled([
          fetchClassesApi(branchParam),
          fetchSectionsApi(branchParam),
          adminPermissionApi.getAllRoles(),
          isSuperAdmin ? fetchBranchesApi({ status: 1 }) : Promise.resolve(null),
        ]);
        if (cRes.status === 'fulfilled') {
          const raw =
            cRes.value?.data?.classes || cRes.value?.classes || cRes.value?.data || cRes.value;
          setClassList(Array.isArray(raw) ? raw : []);
        }
        if (sRes.status === 'fulfilled') {
          const raw =
            sRes.value?.data?.sections || sRes.value?.sections || sRes.value?.data || sRes.value;
          setSectionList(Array.isArray(raw) ? raw : []);
        }
        if (rRes.status === 'fulfilled') {
          const rawRoles =
            rRes.value?.data?.roles || rRes.value?.roles || rRes.value?.data || [];
          if (Array.isArray(rawRoles)) {
            setStaffRoleList(
              rawRoles
                .filter((r) => r && r.role_name && Number(r.status ?? 1) !== 4)
                .map((r) => ({
                  id: String(r.role_name).trim(),
                  roleId: r.id,
                  label: String(r.role_name).trim(),
                }))
            );
          }
        }
        if (bRes.status === 'fulfilled' && bRes.value) {
          const rawBranches = Array.isArray(bRes.value?.data)
            ? bRes.value.data
            : Array.isArray(bRes.value)
            ? bRes.value
            : [];
          setBranchList(rawBranches.filter((b) => b && Number(b.status ?? 1) === 1));
        }
      } catch (err) {
        console.error('Error loading master data:', err);
      } finally {
        setMasterLoading(false);
      }
    };
    loadMasterData();
  }, [isSuperAdmin]);

  // 2. Load Notice if editing
  useEffect(() => {
    if (!isEdit) return;
    const loadNotice = async () => {
      try {
        setLoading(true);
        const res = await fetchNoticeByIdApi(id);
        const notice = res?.data || res;
        if (notice) {
          // Authoritative source is `target_roles` (JSON). Fall back to `message_to` only
          // for pre-JSON legacy rows, and always strip corrupt `'0'` / `0` values.
          const primaryRoles =
            Array.isArray(notice.target_roles) && notice.target_roles.length > 0
              ? notice.target_roles
              : Array.isArray(notice.message_to)
              ? notice.message_to
              : [];

          const rawRoleTokens = primaryRoles
            .map((item) => String(item ?? '').trim())
            .filter((val) => val !== '' && val !== '0');

          const coreSet = new Set();
          const customStaffRoles = [];

          if (rawRoleTokens.length === 0) {
            coreSet.add('student');
            coreSet.add('parent');
            coreSet.add('teacher');
            coreSet.add('staff');
          } else {
            rawRoleTokens.forEach((rawToken) => {
              const lower = rawToken.toLowerCase();
              if (lower === '1' || lower === 'student') coreSet.add('student');
              else if (lower === '2' || lower === 'parent') coreSet.add('parent');
              else if (lower === '3' || lower === 'teacher') coreSet.add('teacher');
              else if (lower === '4' || lower === '6' || lower === 'staff' || lower === 'admin') {
                coreSet.add('staff');
              } else if (lower === '5' || lower === 'super admin' || lower === 'super_admin') {
                coreSet.add('staff');
                customStaffRoles.push('Super Admin');
              } else {
                coreSet.add('staff');
                customStaffRoles.push(rawToken);
              }
            });
          }

          const parsedTargetUsers = Array.isArray(notice.target_user_ids)
            ? notice.target_user_ids.map((u) =>
                typeof u === 'object' && u !== null
                  ? u
                  : { id: Number(u), name: `User #${u}`, role: 'teacher' }
              )
            : [];

          // Status 3 = Scheduled -> maps to Active (1) in the form because Active + future publish_on
          // automatically resolves to Scheduled on save.
          const parsedStatus =
            notice.status !== undefined &&
            (Number(notice.status) === 2 || Number(notice.status) === 0)
              ? 2
              : 1;

          const parsedClassRoles = Array.isArray(notice.target_roles)
            ? Array.from(
                new Set(
                  notice.target_roles
                    .map((r) => String(r ?? '').trim().toLowerCase())
                    .filter((r) => ['student', 'parent', 'teacher'].includes(r))
                )
              )
            : [];

          const resolvedNoticeBranchId = parsePositiveBranchId(notice.branch_id);

          if (resolvedNoticeBranchId !== getInitialActiveBranchId()) {
            await loadClassesAndSectionsForBranch(resolvedNoticeBranchId).catch(() => {});
          }

          setFormData({
            title: notice.title || '',
            publish_on: getCurrentDateTimeLocal(notice.publish_on || notice.notice_date),
            message: notice.message || '',
            status: parsedStatus,
            branch_id: resolvedNoticeBranchId,
            target_type: notice.target_type || 'all',
            target_classes: Array.isArray(notice.target_classes)
              ? notice.target_classes.map(Number)
              : [],
            target_sections: Array.isArray(notice.target_sections)
              ? notice.target_sections.map(Number)
              : [],
            target_roles:
              parsedClassRoles.length > 0 ? parsedClassRoles : ['student', 'parent', 'teacher'],
            target_user_ids: parsedTargetUsers,
            selected_core_roles: Array.from(coreSet),
            selected_staff_roles: Array.from(new Set(customStaffRoles)),
          });
        }
      } catch (err) {
        console.error('Error loading notice:', err);
        toast.error('Failed to load notice details.');
      } finally {
        setLoading(false);
      }
    };
    loadNotice();
  }, [id, isEdit]);

  // Debounced user search for Specific People
  useEffect(() => {
    if (formData.target_type !== 'specific_users') return;
    const timer = setTimeout(async () => {
      try {
        setLoadingSuggestions(true);
        const res = await searchAnnouncementUsersApi(
          userSearchQuery,
          userRoleFilter,
          formData.branch_id
        );
        setUserSuggestions(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        console.error('Error fetching user suggestions:', err);
      } finally {
        setLoadingSuggestions(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [userSearchQuery, userRoleFilter, formData.target_type, formData.branch_id]);

  const classSectionsMap = useMemo(() => {
    const map = {};
    for (const c of classList) {
      map[c.id] = sectionList.filter((s) => Number(s.class_id) === Number(c.id));
    }
    return map;
  }, [classList, sectionList]);

  const availableSectionsForSelectedClasses = useMemo(() => {
    if (formData.target_classes.length === 0) return [];
    const list = [];
    for (const cid of formData.target_classes) {
      const cls = classList.find((c) => Number(c.id) === Number(cid));
      const secs = classSectionsMap[cid] || [];
      for (const s of secs) {
        list.push({
          ...s,
          className: cls ? cls.class_name || cls.name : `Class ${cid}`,
        });
      }
    }
    return list;
  }, [formData.target_classes, classList, classSectionsMap]);

  const staffRoleOptions = useMemo(
    () => staffRoleList.map((sr) => ({ value: sr.label, label: sr.label })),
    [staffRoleList]
  );

  const selectedStaffRoleOptions = useMemo(
    () =>
      formData.selected_staff_roles.map(
        (roleLabel) =>
          staffRoleOptions.find(
            (opt) => opt.value.toLowerCase() === roleLabel.toLowerCase()
          ) || { value: roleLabel, label: roleLabel }
      ),
    [formData.selected_staff_roles, staffRoleOptions]
  );

  const classOptions = useMemo(
    () =>
      classList.map((c) => ({
        value: Number(c.id),
        label: `Class ${c.class_name || c.name}`,
      })),
    [classList]
  );

  const selectedClassOptions = useMemo(
    () => classOptions.filter((opt) => formData.target_classes.includes(opt.value)),
    [classOptions, formData.target_classes]
  );

  const sectionOptions = useMemo(
    () =>
      availableSectionsForSelectedClasses.map((sec) => ({
        value: Number(sec.id),
        label: `Sec ${sec.section_name || sec.name} (${sec.className})`,
      })),
    [availableSectionsForSelectedClasses]
  );

  const selectedSectionOptions = useMemo(
    () => sectionOptions.filter((opt) => formData.target_sections.includes(opt.value)),
    [sectionOptions, formData.target_sections]
  );

  const showCampusSelector = isSuperAdmin && branchList.length > 1;

  const branchOptions = useMemo(
    () => [
      { value: 'all', label: 'All Campuses (School-Wide)' },
      ...branchList.map((b) => ({
        value: Number(b.id),
        label: b.is_main_branch ? `${b.branch_name} (Main)` : b.branch_name,
      })),
    ],
    [branchList]
  );

  const selectedBranchOption = useMemo(() => {
    if (!formData.branch_id) return branchOptions[0];
    return (
      branchOptions.find((opt) => Number(opt.value) === Number(formData.branch_id)) ||
      branchOptions[0]
    );
  }, [branchOptions, formData.branch_id]);

  // Active status + publish_on > 60 seconds in the future -> auto-scheduled on backend
  const isScheduledFuture = useMemo(() => {
    if (Number(formData.status) !== 1 || !formData.publish_on) return false;
    const parsed = new Date(formData.publish_on);
    if (Number.isNaN(parsed.getTime())) return false;
    return parsed.getTime() > nowMs + 60 * 1000;
  }, [formData.status, formData.publish_on, nowMs]);

  const userSuggestionOptions = useMemo(
    () =>
      userSuggestions.map((user) => {
        const added = formData.target_user_ids.some(
          (u) =>
            Number(u.id) === Number(user.id) &&
            String(u.role).toLowerCase() === String(user.role).toLowerCase()
        );
        return {
          value: `${user.role}_${user.id}`,
          label: user.name || `User #${user.id}`,
          user,
          isAdded: added,
        };
      }),
    [userSuggestions, formData.target_user_ids]
  );

  const handleTargetCampusChange = async (opt) => {
    hasManualCampusChoiceRef.current = true;
    const nextBranchId = opt && opt.value !== 'all' ? parsePositiveBranchId(opt.value) : null;
    if (nextBranchId === formData.branch_id) return;

    setFormData((prev) => ({
      ...prev,
      branch_id: nextBranchId,
      target_classes: [],
      target_sections: [],
      target_user_ids: [],
    }));
    setUserSuggestions([]);
    setUserSearchQuery('');

    try {
      setMasterLoading(true);
      await loadClassesAndSectionsForBranch(nextBranchId);
    } catch (err) {
      console.error('Error reloading classes/sections for selected campus:', err);
    } finally {
      setMasterLoading(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'status' ? Number(value) : value,
    }));
  };

  // Toggle Core Role in "By Role"
  const handleToggleCoreRole = (roleId) => {
    setFormData((prev) => {
      const exists = prev.selected_core_roles.includes(roleId);
      const updated = exists
        ? prev.selected_core_roles.filter((r) => r !== roleId)
        : [...prev.selected_core_roles, roleId];
      return {
        ...prev,
        selected_core_roles: updated,
        selected_staff_roles: roleId === 'staff' && exists ? [] : prev.selected_staff_roles,
      };
    });
  };

  // Cascading Class -> Section multi-select handler
  const handleClassesChange = (selectedOpts) => {
    const nextClassIds = (selectedOpts || []).map((opt) => Number(opt.value));
    setFormData((prev) => {
      const prevClassIds = prev.target_classes;
      const addedClasses = nextClassIds.filter((cid) => !prevClassIds.includes(cid));
      const removedClasses = prevClassIds.filter((cid) => !nextClassIds.includes(cid));

      let nextSections = [...prev.target_sections];
      if (removedClasses.length > 0) {
        const removedSecIds = new Set(
          removedClasses.flatMap((cid) => (classSectionsMap[cid] || []).map((s) => Number(s.id)))
        );
        nextSections = nextSections.filter((sid) => !removedSecIds.has(sid));
      }
      if (addedClasses.length > 0) {
        const addedSecIds = addedClasses.flatMap((cid) =>
          (classSectionsMap[cid] || []).map((s) => Number(s.id))
        );
        nextSections = Array.from(new Set([...nextSections, ...addedSecIds]));
      }
      return {
        ...prev,
        target_classes: nextClassIds,
        target_sections: nextSections,
      };
    });
  };

  const handleSectionsChange = (selectedOpts) => {
    const nextSectionIds = (selectedOpts || []).map((opt) => Number(opt.value));
    setFormData((prev) => ({ ...prev, target_sections: nextSectionIds }));
  };

  const handleToggleClassRole = (role) => {
    setFormData((prev) => {
      const exists = prev.target_roles.includes(role);
      return {
        ...prev,
        target_roles: exists
          ? prev.target_roles.filter((r) => r !== role)
          : [...prev.target_roles, role],
      };
    });
  };

  const handleAddUser = (user) => {
    setFormData((prev) => {
      const exists = prev.target_user_ids.some(
        (u) =>
          Number(u.id) === Number(user.id) &&
          String(u.role).toLowerCase() === String(user.role).toLowerCase()
      );
      if (exists) return prev;
      return {
        ...prev,
        target_user_ids: [
          ...prev.target_user_ids,
          {
            id: Number(user.id),
            name: user.name,
            role: user.role,
            role_label: user.role_label,
            code: user.code,
            info: user.info,
            picture: user.picture,
          },
        ],
      };
    });
    setUserSearchQuery('');
  };

  const handleRemoveUser = (userId, role) => {
    setFormData((prev) => ({
      ...prev,
      target_user_ids: prev.target_user_ids.filter(
        (u) =>
          !(
            Number(u.id) === Number(userId) &&
            String(u.role).toLowerCase() === String(role).toLowerCase()
          )
      ),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.title.trim()) {
      toast.error('Please enter a notice title.');
      return;
    }
    if (!formData.publish_on) {
      toast.error('Please select a publish date and time.');
      return;
    }
    if (isRichTextEmpty(formData.message)) {
      toast.error('Please enter the notice content.');
      return;
    }

    let finalMessageTo = [];
    let finalTargetRoles = [];

    if (formData.target_type === 'all') {
      if (formData.selected_core_roles.length === 0) {
        toast.error('Please select at least one recipient role.');
        return;
      }
      for (const core of formData.selected_core_roles) {
        if (core === 'staff') {
          if (formData.selected_staff_roles.length > 0) {
            finalMessageTo.push(...formData.selected_staff_roles);
          } else {
            finalMessageTo.push('Staff');
          }
        } else if (core === 'student') {
          finalMessageTo.push('Student');
        } else if (core === 'parent') {
          finalMessageTo.push('Parent');
        } else if (core === 'teacher') {
          finalMessageTo.push('Teacher');
        }
      }
      finalTargetRoles = [...finalMessageTo];
    } else if (formData.target_type === 'class_section') {
      if (formData.target_classes.length === 0) {
        toast.error('Please select at least one class.');
        return;
      }
      if (formData.target_roles.length === 0) {
        toast.error('Please select at least one group (Students, Parents, or Teachers).');
        return;
      }
      finalTargetRoles = formData.target_roles;
      finalMessageTo = formData.target_roles;
    } else if (formData.target_type === 'specific_users') {
      if (formData.target_user_ids.length === 0) {
        toast.error('Please add at least one recipient.');
        return;
      }
    }

    try {
      setSubmitting(true);
      const datePart = formData.publish_on ? formData.publish_on.split('T')[0] : '';
      const payload = {
        title: formData.title.trim(),
        notice_date: datePart,
        publish_on: formData.publish_on,
        message: formData.message,
        status: Number(formData.status) === 2 ? 2 : 1,
        target_type: formData.target_type,
        // Strip stale fields from inactive audience modes so DB stays clean
        target_classes: formData.target_type === 'class_section' ? formData.target_classes : [],
        target_sections: formData.target_type === 'class_section' ? formData.target_sections : [],
        target_roles: formData.target_type === 'specific_users' ? [] : finalTargetRoles,
        target_user_ids: formData.target_type === 'specific_users' ? formData.target_user_ids : [],
        message_to: formData.target_type === 'specific_users' ? [] : finalMessageTo,
      };

      // Multi-branch Super Admins explicitly control whether the notice targets one campus or All Campuses
      if (showCampusSelector) {
        payload.branch_id = formData.branch_id ? Number(formData.branch_id) : null;
      }

      if (isEdit) {
        const res = await updateNoticeApi(id, payload);
        toast.success(res?.message || 'Notice updated successfully.');
      } else {
        const res = await createNoticeApi(payload);
        clearRichTextDraft(NOTICE_DRAFT_KEY);
        toast.success(res?.message || 'Notice published successfully.');
      }
      navigate('/admin/announcement/notice');
    } catch (err) {
      console.error('Error saving notice:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to save notice.');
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
            <span className="text-muted">Loading notice...</span>
          </Card.Body>
        </Card>
      </div>
    );
  }

  const isStaffSelected = formData.selected_core_roles.includes('staff');

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">{isEdit ? 'Edit Notice' : 'Add Notice'}</h3>
          <Breadcrumb className="mb-0">
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/dashboard' }}>
              Dashboard
            </Breadcrumb.Item>
            <Breadcrumb.Item linkAs={Link} linkProps={{ to: '/admin/announcement/notice' }}>
              Notice Board
            </Breadcrumb.Item>
            <Breadcrumb.Item active>{isEdit ? 'Edit Notice' : 'Add Notice'}</Breadcrumb.Item>
          </Breadcrumb>
        </Col>
      </Row>

      <Form onSubmit={handleSubmit}>
        <Card className="shadow-sm">
          <Card.Body className="p-4">
            {/* Row 1: Title, Publish Date, Status (+ Target Campus for multi-branch Super Admin) */}
            <Row className="g-3 mb-4">
              <Col md={showCampusSelector ? 4 : 6}>
                <Form.Group controlId="noticeTitle">
                  <Form.Label className="fw-semibold">
                    Title <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="text"
                    name="title"
                    required
                    placeholder="Enter notice title"
                    value={formData.title}
                    onChange={handleChange}
                  />
                </Form.Group>
              </Col>

              {showCampusSelector && (
                <Col md={3}>
                  <Form.Group controlId="noticeTargetCampus">
                    <Form.Label className="fw-semibold">Target Campus</Form.Label>
                    <AppSelect
                      id="noticeTargetCampus"
                      name="branch_id"
                      options={branchOptions}
                      value={selectedBranchOption}
                      onChange={handleTargetCampusChange}
                      isSearchable={false}
                      isClearable={false}
                      isDisabled={submitting || masterLoading}
                    />
                  </Form.Group>
                </Col>
              )}

              <Col md={3}>
                <Form.Group controlId="noticePublishOn">
                  <Form.Label className="fw-semibold">
                    Publish Date &amp; Time <span className="text-danger">*</span>
                  </Form.Label>
                  <Form.Control
                    type="datetime-local"
                    name="publish_on"
                    required
                    value={formData.publish_on}
                    onChange={handleChange}
                  />
                  {isScheduledFuture && (
                    <Form.Text className="text-info d-flex align-items-center gap-1 mt-1">
                      <i className="ti ti-clock-hour-4"></i>
                      <span>Will be scheduled and auto-published at this time.</span>
                    </Form.Text>
                  )}
                </Form.Group>
              </Col>

              <Col md={showCampusSelector ? 2 : 3}>
                <Form.Group controlId="noticeStatus">
                  <Form.Label className="fw-semibold">Status</Form.Label>
                  <AppSelect
                    id="noticeStatus"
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
            </Row>

            {/* Row 2: Compact Audience Selector */}
            <div className="mb-4 p-3 rounded-3 border bg-light">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <Form.Label className="fw-semibold mb-0">
                  Send To <span className="text-danger">*</span>
                </Form.Label>

                {/* Segmented 3-Tab Switch */}
                <ButtonGroup size="sm" aria-label="Target audience mode">
                  {[
                    { id: 'all', label: 'By Role' },
                    { id: 'class_section', label: 'By Class' },
                    { id: 'specific_users', label: 'Specific People' },
                  ].map((tab) => (
                    <Button
                      key={tab.id}
                      type="button"
                      variant={formData.target_type === tab.id ? 'primary' : 'outline-secondary'}
                      onClick={() => setFormData((prev) => ({ ...prev, target_type: tab.id }))}
                    >
                      {tab.label}
                    </Button>
                  ))}
                </ButtonGroup>
              </div>

              {/* TAB 1: BY ROLE */}
              {formData.target_type === 'all' && (
                <div className="d-flex flex-wrap align-items-center gap-2">
                  {CORE_ROLE_PILLS.map((role) => {
                    const active = formData.selected_core_roles.includes(role.id);
                    return (
                      <Button
                        key={role.id}
                        type="button"
                        size="sm"
                        variant={active ? 'primary' : 'outline-secondary'}
                        onClick={() => handleToggleCoreRole(role.id)}
                        className="d-inline-flex align-items-center gap-2 py-2 px-3"
                      >
                        <i className={`ti ${role.icon}`}></i>
                        <span>{role.label}</span>
                        {active && <i className="ti ti-check small"></i>}
                      </Button>
                    );
                  })}

                  {/* Inline Staff Roles Sub-Select when Staff is active */}
                  {isStaffSelected && staffRoleList.length > 0 && (
                    <div className="ms-md-2 flex-grow-1" style={{ maxWidth: '380px', minWidth: '240px' }}>
                      <AppSelect
                        id="notice-staff-roles"
                        isMulti
                        isClearable
                        isLoading={masterLoading}
                        options={staffRoleOptions}
                        value={selectedStaffRoleOptions}
                        placeholder="All Staff Roles (or select specific)..."
                        onChange={(selected) =>
                          setFormData((prev) => ({
                            ...prev,
                            selected_staff_roles: (selected || []).map((opt) => opt.value),
                          }))
                        }
                      />
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: BY CLASS */}
              {formData.target_type === 'class_section' && (
                <Row className="g-3 align-items-end">
                  {/* Classes Multi-Select */}
                  <Col md={5}>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <Form.Label htmlFor="notice-target-classes" className="small fw-semibold mb-0">
                        Classes
                      </Form.Label>
                      {classList.length > 0 && (
                        <div className="d-flex gap-2">
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="p-0 text-decoration-none small"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                target_classes: classList.map((c) => Number(c.id)),
                                target_sections: sectionList.map((s) => Number(s.id)),
                              }))
                            }
                          >
                            All
                          </Button>
                          {formData.target_classes.length > 0 && (
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              className="p-0 text-danger text-decoration-none small"
                              onClick={() =>
                                setFormData((prev) => ({
                                  ...prev,
                                  target_classes: [],
                                  target_sections: [],
                                }))
                              }
                            >
                              Clear
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                    <AppSelect
                      id="notice-target-classes"
                      isMulti
                      isClearable
                      isLoading={masterLoading}
                      options={classOptions}
                      value={selectedClassOptions}
                      placeholder="Select classes..."
                      onChange={handleClassesChange}
                    />
                  </Col>

                  {/* Sections Multi-Select */}
                  <Col md={4}>
                    <div className="d-flex align-items-center justify-content-between mb-1">
                      <Form.Label htmlFor="notice-target-sections" className="small fw-semibold mb-0">
                        Sections
                      </Form.Label>
                      {availableSectionsForSelectedClasses.length > 0 && (
                        <div className="d-flex gap-2">
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="p-0 text-decoration-none small"
                            onClick={() =>
                              setFormData((prev) => ({
                                ...prev,
                                target_sections: availableSectionsForSelectedClasses.map((s) =>
                                  Number(s.id)
                                ),
                              }))
                            }
                          >
                            All
                          </Button>
                          {formData.target_sections.length > 0 && (
                            <Button
                              type="button"
                              variant="link"
                              size="sm"
                              className="p-0 text-danger text-decoration-none small"
                              onClick={() =>
                                setFormData((prev) => ({ ...prev, target_sections: [] }))
                              }
                            >
                              Clear
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                    <AppSelect
                      id="notice-target-sections"
                      isMulti
                      isClearable
                      isLoading={masterLoading}
                      isDisabled={formData.target_classes.length === 0}
                      options={sectionOptions}
                      value={selectedSectionOptions}
                      placeholder={
                        formData.target_classes.length === 0
                          ? 'Select class first'
                          : 'Select sections...'
                      }
                      onChange={handleSectionsChange}
                    />
                  </Col>

                  {/* Recipients in Selected Classes */}
                  <Col md={3}>
                    <Form.Label className="small fw-semibold mb-1 d-block">Recipients</Form.Label>
                    <div className="d-flex gap-1">
                      {[
                        { id: 'student', label: 'Students' },
                        { id: 'parent', label: 'Parents' },
                        { id: 'teacher', label: 'Teachers' },
                      ].map((r) => {
                        const active = formData.target_roles.includes(r.id);
                        return (
                          <Button
                            key={r.id}
                            type="button"
                            size="sm"
                            variant={active ? 'primary' : 'outline-secondary'}
                            onClick={() => handleToggleClassRole(r.id)}
                            className="flex-fill py-2 px-2"
                          >
                            {r.label}
                          </Button>
                        );
                      })}
                    </div>
                  </Col>
                </Row>
              )}

              {/* TAB 3: SPECIFIC PEOPLE */}
              {formData.target_type === 'specific_users' && (
                <div>
                  <Row className="g-2 mb-2 align-items-center">
                    <Col md={7}>
                      <AppSelect
                        id="notice-specific-users"
                        isClearable={false}
                        isLoading={loadingSuggestions}
                        options={userSuggestionOptions}
                        value={null}
                        inputValue={userSearchQuery}
                        onInputChange={(val, meta) => {
                          if (meta.action === 'input-change' || meta.action === 'set-value') {
                            setUserSearchQuery(val);
                          }
                        }}
                        filterOption={null}
                        isOptionDisabled={(opt) => opt.isAdded}
                        placeholder="Search by name, ID, phone, or role..."
                        noOptionsMessage="No users found."
                        onChange={(opt) => {
                          if (opt?.user && !opt.isAdded) {
                            handleAddUser(opt.user);
                          }
                        }}
                        formatOptionLabel={(opt) => (
                          <div className="d-flex align-items-center justify-content-between gap-2">
                            <div className="d-flex align-items-center flex-wrap gap-2">
                              <span className="fw-semibold">{opt.user.name}</span>
                              <Badge bg="light" text="dark" className="border fw-normal">
                                {opt.user.role_label || opt.user.role}
                              </Badge>
                              {opt.user.info && (
                                <small className="text-muted">{opt.user.info}</small>
                              )}
                            </div>
                            <span className="small fw-medium text-primary">
                              {opt.isAdded ? 'Added' : '+ Add'}
                            </span>
                          </div>
                        )}
                      />
                    </Col>

                    <Col md={5} className="d-flex justify-content-md-end">
                      <ButtonGroup size="sm" aria-label="Filter user search by role">
                        {[
                          { id: '', label: 'All' },
                          { id: 'teacher', label: 'Teachers' },
                          { id: 'student', label: 'Students' },
                          { id: 'parent', label: 'Parents' },
                          { id: 'staff', label: 'Staff' },
                        ].map((r) => (
                          <Button
                            key={r.id}
                            type="button"
                            size="sm"
                            variant={userRoleFilter === r.id ? 'primary' : 'outline-secondary'}
                            onClick={() => setUserRoleFilter(r.id)}
                          >
                            {r.label}
                          </Button>
                        ))}
                      </ButtonGroup>
                    </Col>
                  </Row>

                  {formData.target_user_ids.length > 0 && (
                    <div className="d-flex flex-wrap gap-2 mt-2">
                      {formData.target_user_ids.map((u) => (
                        <Badge
                          key={`${u.role}_${u.id}`}
                          bg="white"
                          text="dark"
                          className="border py-1 px-2 d-inline-flex align-items-center gap-2 fw-normal"
                        >
                          <span className="fw-medium">{u.name || `User #${u.id}`}</span>
                          <span className="text-muted">({u.role_label || u.role})</span>
                          <Button
                            type="button"
                            variant="link"
                            size="sm"
                            className="p-0 text-danger lh-1"
                            aria-label={`Remove ${u.name || `User #${u.id}`}`}
                            onClick={() => handleRemoveUser(u.id, u.role)}
                          >
                            <i className="ti ti-x"></i>
                          </Button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Row 3: Rich Text Message */}
            <Form.Group className="mb-2">
              <Form.Label className="fw-semibold">
                Notice Content <span className="text-danger">*</span>
              </Form.Label>
              <RichTextEditor
                value={formData.message}
                onChange={(html) => setFormData((prev) => ({ ...prev, message: html }))}
                placeholder="Write notice details..."
                disabled={submitting}
                draftKey={!isEdit ? NOTICE_DRAFT_KEY : null}
              />
            </Form.Group>
          </Card.Body>

          <Card.Footer className="bg-white border-top d-flex justify-content-end gap-2 py-3 px-4">
            <Button
              type="button"
              variant="outline-secondary"
              className="px-4"
              disabled={submitting}
              onClick={() => navigate('/admin/announcement/notice')}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              className="px-4 d-inline-flex align-items-center"
              disabled={submitting}
            >
              {submitting && <Spinner animation="border" size="sm" className="me-2" />}
              {submitting
                ? 'Saving...'
                : isEdit
                ? isScheduledFuture
                  ? 'Update Schedule'
                  : 'Update Notice'
                : isScheduledFuture
                ? 'Schedule Notice'
                : 'Publish Notice'}
            </Button>
          </Card.Footer>
        </Card>
      </Form>
    </div>
  );
};

export default EditNotice;
