import { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from '../../../../utils/toast';
import {
  Alert,
  Badge,
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../../components/common/AppSelect';
import {
  fetchInventoryStoresApi,
  fetchInventoryCategoriesApi,
  fetchInventoryItemsApi,
  fetchInventoryOptionsApi,
  fetchInventoryRequisitionByIdApi,
  createInventoryRequisitionApi,
  updateInventoryRequisitionApi,
} from '../../../../api/adminInventory.api';
import {
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../../utils/inventoryHelpers';

const createEmptyLine = () => ({
  category_id: '',
  _currentCategoryLabel: '',
  item_id: '',
  _currentItemLabel: '',
  requested_qty: '1',
  approved_qty: null,
  fulfilled_qty: 0,
  unit_symbol: '',
  remarks: '',
});

const EMPTY_FORM = {
  requisition_type: 'PURCHASE_PROCUREMENT',
  target_store_id: '',
  _currentStoreLabel: '',
  priority: 'NORMAL',
  required_by_date: '',
  remarks: '',
  items: [createEmptyLine()],
};

const formatDateInput = (val) => {
  if (!val) return '';
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const match = str.match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
};

const formatDisplayDateTime = (val) => {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

const getReqStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'APPROVED' || s === 'FULFILLED') return { bg: 'success', text: undefined };
  if (s === 'REJECTED' || s === 'CANCELLED') return { bg: 'danger', text: undefined };
  if (s === 'PARTIALLY_FULFILLED') return { bg: 'info', text: 'dark' };
  if (s === 'DRAFT') return { bg: 'secondary', text: undefined };
  return { bg: 'warning', text: 'dark' };
};

const mapRequisitionToForm = (reqData) => {
  if (!reqData) return { ...EMPTY_FORM, items: [createEmptyLine()] };
  const mappedItems =
    Array.isArray(reqData.items) && reqData.items.length > 0
      ? reqData.items.map((ri) => ({
          category_id: ri.category_id ? String(ri.category_id) : '',
          _currentCategoryLabel: ri.category_name || '',
          item_id: ri.item_id ? String(ri.item_id) : '',
          _currentItemLabel: ri.item_name
            ? `${ri.item_name}${ri.sku_code ? ` (${ri.sku_code})` : ''}`
            : '',
          requested_qty:
            ri.requested_qty !== null && ri.requested_qty !== undefined
              ? String(Number(ri.requested_qty))
              : '1',
          approved_qty:
            ri.approved_qty !== null && ri.approved_qty !== undefined
              ? Number(ri.approved_qty)
              : null,
          fulfilled_qty:
            ri.fulfilled_qty !== null && ri.fulfilled_qty !== undefined
              ? Number(ri.fulfilled_qty)
              : 0,
          unit_symbol: ri.unit_symbol || '',
          remarks: ri.remarks || '',
        }))
      : [createEmptyLine()];

  return {
    requisition_type: reqData.requisition_type || 'PURCHASE_PROCUREMENT',
    target_store_id: reqData.target_store_id ? String(reqData.target_store_id) : '',
    _currentStoreLabel: reqData.target_store_name || '',
    priority: reqData.priority || 'NORMAL',
    required_by_date: formatDateInput(reqData.required_by_date),
    remarks: reqData.remarks || '',
    items: mappedItems,
  };
};

const InventoryRequisitionForm = ({ readOnly = false }) => {
  const { id } = useParams();
  const isExisting = Boolean(id);
  const location = useLocation();
  const navigate = useNavigate();

  const stateRequisition = location.state?.requisition || null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  const [stores, setStores] = useState([]);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    requisitionTypes: [],
    priorities: [],
  });

  const [requisitionMeta, setRequisitionMeta] = useState(() =>
    isExisting && stateRequisition ? stateRequisition : null
  );
  const [form, setForm] = useState(() =>
    isExisting && stateRequisition
      ? mapRequisitionToForm(stateRequisition)
      : { ...EMPTY_FORM, items: [createEmptyLine()] }
  );

  useEffect(() => {
    let active = true;

    const loadFormData = async () => {
      try {
        setLoading(true);
        setLoadError('');

        const requests = [
          fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryCategoriesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryItemsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryOptionsApi().catch(() => ({ data: null })),
        ];

        if (isExisting) {
          requests.push(fetchInventoryRequisitionByIdApi(id));
        }

        const [stRes, catRes, itRes, optRes, reqRes] = await Promise.all(requests);
        if (!active) return;

        setStores(unwrapListResponse(stRes));
        setCategories(unwrapListResponse(catRes));
        setItems(unwrapListResponse(itRes));
        if (optRes?.data) {
          setDbOptions(optRes.data);
        }

        if (isExisting) {
          const loadedReq = reqRes?.data || null;
          if (!loadedReq) {
            setLoadError('Requisition not found.');
            return;
          }
          setRequisitionMeta(loadedReq);
          setForm(mapRequisitionToForm(loadedReq));
        } else {
          setRequisitionMeta(null);
          setForm({ ...EMPTY_FORM, items: [createEmptyLine()] });
        }
      } catch (err) {
        if (active) {
          const msg = getApiErrorMessage(err, 'Failed to load requisition details.');
          if (isExisting) {
            setLoadError(msg);
          }
          toast.error(msg);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadFormData();
    return () => {
      active = false;
    };
  }, [id, isExisting]);

  const currentStatus = String(requisitionMeta?.req_status || '').toUpperCase();
  const isPendingStatus = !isExisting || ['PENDING', 'DRAFT'].includes(currentStatus);
  const isViewMode = readOnly || (isExisting && Boolean(currentStatus) && !isPendingStatus);
  const attemptedLockedEdit = !readOnly && isExisting && Boolean(currentStatus) && !isPendingStatus;

  const storeOptions = useMemo(() => {
    const opts = stores.map((s) => ({ value: String(s.id), label: s.store_name }));
    if (
      form.target_store_id &&
      !opts.some((o) => o.value === String(form.target_store_id)) &&
      form._currentStoreLabel
    ) {
      opts.unshift({ value: String(form.target_store_id), label: form._currentStoreLabel });
    }
    return opts;
  }, [stores, form.target_store_id, form._currentStoreLabel]);

  const categoryOptions = useMemo(() => {
    const opts = categories.map((c) => ({ value: String(c.id), label: c.category_name }));
    const existingIds = new Set(opts.map((o) => o.value));
    for (const row of form.items) {
      if (row.category_id && !existingIds.has(String(row.category_id)) && row._currentCategoryLabel) {
        opts.unshift({ value: String(row.category_id), label: row._currentCategoryLabel });
        existingIds.add(String(row.category_id));
      }
    }
    return opts;
  }, [categories, form.items]);

  const itemsByCategory = useMemo(() => {
    const map = new Map();
    for (const it of items) {
      const catKey = it.category_id ? String(it.category_id) : '';
      if (!catKey) continue;
      if (!map.has(catKey)) {
        map.set(catKey, []);
      }
      map.get(catKey).push({
        value: String(it.id),
        label: `${it.item_name} (${it.sku_code})`,
      });
    }
    return map;
  }, [items]);

  const itemOptions = useMemo(() => {
    const opts = items.map((it) => ({
      value: String(it.id),
      label: `${it.item_name} (${it.sku_code})`,
    }));
    const existingIds = new Set(opts.map((o) => o.value));
    for (const row of form.items) {
      if (row.item_id && !existingIds.has(String(row.item_id)) && row._currentItemLabel) {
        opts.unshift({ value: String(row.item_id), label: row._currentItemLabel });
        existingIds.add(String(row.item_id));
      }
    }
    return opts;
  }, [items, form.items]);

  const requisitionTypeOptions = useMemo(
    () =>
      (dbOptions.requisitionTypes || []).map((opt) => ({
        value: opt.code,
        label: opt.label,
      })),
    [dbOptions.requisitionTypes]
  );

  const priorityOptions = useMemo(
    () => (dbOptions.priorities || []).map((opt) => ({ value: opt.code, label: opt.label })),
    [dbOptions.priorities]
  );

  const handleRowChange = (idx, patch) => {
    if (isViewMode) return;
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  };

  const handleCategorySelect = (idx, opt) => {
    if (isViewMode) return;
    const nextCategoryId = opt ? String(opt.value) : '';
    const nextCategoryLabel = opt ? opt.label : '';
    setForm((prev) => {
      const next = [...prev.items];
      const currentRow = next[idx];
      const currentItem = items.find((it) => String(it.id) === String(currentRow.item_id));
      const itemStillMatches = Boolean(
        nextCategoryId &&
          currentItem &&
          String(currentItem.category_id) === nextCategoryId
      );
      next[idx] = {
        ...currentRow,
        category_id: nextCategoryId,
        _currentCategoryLabel: nextCategoryLabel,
        ...(itemStillMatches
          ? {}
          : {
              item_id: '',
              _currentItemLabel: '',
            }),
      };
      return { ...prev, items: next };
    });
  };

  const handleAddLine = () => {
    if (isViewMode) return;
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyLine()],
    }));
  };

  const handleRemoveLine = (idx) => {
    if (isViewMode) return;
    setForm((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((_, i) => i !== idx),
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving || isViewMode) return;

    if (!form.requisition_type) {
      toast.warning('Please select a Requisition Type.');
      return;
    }
    if (!form.target_store_id) {
      toast.warning('Please select a Target Store.');
      return;
    }

    const cleanItems = form.items
      .filter((row) => Number(row.item_id) > 0 && Number(row.requested_qty) > 0)
      .map((row) => ({
        item_id: Number(row.item_id),
        requested_qty: Number(row.requested_qty),
        remarks: row.remarks?.trim() || '',
      }));

    if (cleanItems.length === 0) {
      toast.warning('Please add at least one requested item with a valid quantity.');
      return;
    }

    const payload = {
      requisition_type: form.requisition_type,
      target_store_id: Number(form.target_store_id),
      priority: form.priority || 'NORMAL',
      required_by_date: form.required_by_date || null,
      remarks: form.remarks.trim() || '',
      items: cleanItems,
    };

    try {
      setSaving(true);
      if (isExisting) {
        await updateInventoryRequisitionApi(id, payload);
        toast.success('Requisition updated successfully.');
      } else {
        await createInventoryRequisitionApi(payload);
        toast.success('Requisition submitted successfully.');
      }
      navigate('/admin/inventory/requisitions');
    } catch (err) {
      toast.error(
        getApiErrorMessage(
          err,
          isExisting ? 'Failed to update requisition.' : 'Failed to submit requisition.'
        )
      );
    } finally {
      setSaving(false);
    }
  };

  const statusBadge = getReqStatusBadge(currentStatus);
  const pageTitle = !isExisting
    ? 'Create Requisition'
    : isViewMode
    ? 'View Requisition'
    : 'Edit Requisition';

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
            <h3 className="mb-0 fw-bold">{pageTitle}</h3>
            {requisitionMeta?.requisition_no && (
              <Badge bg="light" text="primary" className="border fs-6">
                {requisitionMeta.requisition_no}
              </Badge>
            )}
            {currentStatus && (
              <Badge bg={statusBadge.bg} text={statusBadge.text}>
                {currentStatus}
              </Badge>
            )}
          </Stack>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/requisitions')}
          >
            &larr; Back to Requisitions
          </Button>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading requisition details...</div>
          </Card.Body>
        </Card>
      ) : loadError ? (
        <Alert variant="danger" className="mb-0">
          <div className="fw-semibold mb-2">{loadError}</div>
          <Button
            variant="outline-danger"
            size="sm"
            onClick={() => navigate('/admin/inventory/requisitions')}
          >
            Back to Requisitions
          </Button>
        </Alert>
      ) : (
        <Card className="shadow-sm">
          <Form onSubmit={handleSubmit}>
            <Card.Body>
              {attemptedLockedEdit && (
                <Alert variant="info" className="mb-4">
                  This requisition is <strong>{currentStatus}</strong> and can no longer be edited.
                  You are viewing it in read-only mode.
                </Alert>
              )}

              {isExisting && requisitionMeta && (
                <div className="bg-light border rounded p-3 mb-4">
                  <Row className="g-3 small">
                    <Col xs={6} md={3}>
                      <div className="text-muted">Requester</div>
                      <div className="fw-semibold">
                        {requisitionMeta.requester_name?.trim() ||
                          requisitionMeta.requester_role_type ||
                          '-'}
                      </div>
                    </Col>
                    <Col xs={6} md={3}>
                      <div className="text-muted">Created At</div>
                      <div className="fw-semibold">
                        {formatDisplayDateTime(requisitionMeta.created_at)}
                      </div>
                    </Col>
                    {requisitionMeta.reviewed_at && (
                      <>
                        <Col xs={6} md={3}>
                          <div className="text-muted">Reviewed By</div>
                          <div className="fw-semibold">
                            {requisitionMeta.reviewer_name?.trim() || '-'}
                          </div>
                        </Col>
                        <Col xs={6} md={3}>
                          <div className="text-muted">Reviewed At</div>
                          <div className="fw-semibold">
                            {formatDisplayDateTime(requisitionMeta.reviewed_at)}
                          </div>
                        </Col>
                      </>
                    )}
                  </Row>
                </div>
              )}

              {/* Section 1: Requisition Header */}
              <div className="mb-4">
                <h5 className="fw-bold border-bottom pb-2 mb-3">Requisition Details</h5>
                <Row className="g-3">
                  <Col md={3}>
                    <Form.Group controlId="reqType">
                      <Form.Label className="fw-semibold">
                        Requisition Type {!isViewMode && <span className="text-danger">*</span>}
                      </Form.Label>
                      <AppSelect
                        id="reqType"
                        options={requisitionTypeOptions}
                        value={findSelectOption(requisitionTypeOptions, form.requisition_type)}
                        onChange={(opt) =>
                          setForm({
                            ...form,
                            requisition_type: opt ? opt.value : 'PURCHASE_PROCUREMENT',
                          })
                        }
                        isSearchable={false}
                        isClearable={false}
                        isDisabled={isViewMode}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="reqTargetStore">
                      <Form.Label className="fw-semibold">
                        Target Store {!isViewMode && <span className="text-danger">*</span>}
                      </Form.Label>
                      <AppSelect
                        id="reqTargetStore"
                        options={storeOptions}
                        value={findSelectOption(storeOptions, form.target_store_id)}
                        onChange={(opt) =>
                          setForm({
                            ...form,
                            target_store_id: opt ? opt.value : '',
                            _currentStoreLabel: opt ? opt.label : '',
                          })
                        }
                        placeholder="Select Target Store"
                        isDisabled={isViewMode}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={2}>
                    <Form.Group controlId="reqPriority">
                      <Form.Label className="fw-semibold">Priority</Form.Label>
                      <AppSelect
                        id="reqPriority"
                        options={priorityOptions}
                        value={findSelectOption(priorityOptions, form.priority)}
                        onChange={(opt) =>
                          setForm({ ...form, priority: opt ? opt.value : 'NORMAL' })
                        }
                        isSearchable={false}
                        isClearable={false}
                        isDisabled={isViewMode}
                      />
                    </Form.Group>
                  </Col>

                  <Col md={3}>
                    <Form.Group controlId="reqRequiredBy">
                      <Form.Label className="fw-semibold">Required By Date</Form.Label>
                      <Form.Control
                        type="date"
                        value={form.required_by_date}
                        onChange={(e) =>
                          setForm({ ...form, required_by_date: e.target.value })
                        }
                        disabled={isViewMode}
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Form.Group controlId="reqRemarks">
                      <Form.Label className="fw-semibold">Remarks</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={2}
                        placeholder={
                          isViewMode
                            ? 'No remarks provided'
                            : 'Justification, department context, or delivery instructions'
                        }
                        value={form.remarks}
                        onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                        disabled={isViewMode}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </div>

              {/* Section 2: Requested Items Table */}
              <div>
                <div className="d-flex flex-wrap justify-content-between align-items-center border-bottom pb-2 mb-3 gap-2">
                  <h5 className="fw-bold mb-0">Requested Items</h5>
                  {!isViewMode && (
                    <Button type="button" variant="outline-primary" onClick={handleAddLine}>
                      + Add Line
                    </Button>
                  )}
                </div>

                {isViewMode ? (
                  <Table bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th style={{ width: '48px' }} className="text-center">
                          #
                        </th>
                        <th>Category</th>
                        <th>Catalog Item</th>
                        <th style={{ width: '140px' }} className="text-end">
                          Requested Qty
                        </th>
                        <th style={{ width: '140px' }} className="text-end">
                          Approved Qty
                        </th>
                        <th style={{ width: '140px' }} className="text-end">
                          Fulfilled Qty
                        </th>
                        <th>Line Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {form.items.map((row, idx) => {
                        const matchedCatOpt = findSelectOption(categoryOptions, row.category_id);
                        const categoryLabel =
                          row._currentCategoryLabel || matchedCatOpt?.label || '-';
                        const matchedOpt = findSelectOption(itemOptions, row.item_id);
                        const itemLabel =
                          row._currentItemLabel || matchedOpt?.label || `Item #${row.item_id}`;
                        const unitSuffix = row.unit_symbol ? ` ${row.unit_symbol}` : '';
                        return (
                          <tr key={idx}>
                            <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                            <td>{categoryLabel}</td>
                            <td className="fw-semibold">{itemLabel}</td>
                            <td className="text-end">
                              {Number(row.requested_qty || 0)}
                              {unitSuffix}
                            </td>
                            <td className="text-end">
                              {row.approved_qty !== null && row.approved_qty !== undefined
                                ? `${Number(row.approved_qty)}${unitSuffix}`
                                : '-'}
                            </td>
                            <td className="text-end">
                              {Number(row.fulfilled_qty || 0)}
                              {unitSuffix}
                            </td>
                            <td className="text-muted small">{row.remarks || '-'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                ) : (
                  <Table bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th style={{ width: '48px' }} className="text-center">
                          #
                        </th>
                        <th style={{ minWidth: '200px' }}>
                          Category <span className="text-danger">*</span>
                        </th>
                        <th style={{ minWidth: '260px' }}>
                          Catalog Item <span className="text-danger">*</span>
                        </th>
                        <th style={{ width: '150px' }}>
                          Requested Qty <span className="text-danger">*</span>
                        </th>
                        <th style={{ minWidth: '200px' }}>Line Remarks</th>
                        <th style={{ width: '70px' }} className="text-center">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {form.items.map((row, idx) => {
                        const baseCategoryItems = row.category_id
                          ? itemsByCategory.get(String(row.category_id)) || []
                          : [];
                        const filteredItemOptions =
                          row.item_id &&
                          row._currentItemLabel &&
                          row.category_id &&
                          !baseCategoryItems.some((o) => o.value === String(row.item_id))
                            ? [
                                { value: String(row.item_id), label: row._currentItemLabel },
                                ...baseCategoryItems,
                              ]
                            : baseCategoryItems;

                        return (
                          <tr key={idx}>
                            <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                            <td>
                              <AppSelect
                                options={categoryOptions}
                                value={findSelectOption(categoryOptions, row.category_id)}
                                onChange={(opt) => handleCategorySelect(idx, opt)}
                                placeholder="Select Category"
                                isClearable
                              />
                            </td>
                            <td>
                              <AppSelect
                                options={filteredItemOptions}
                                value={findSelectOption(filteredItemOptions, row.item_id)}
                                onChange={(opt) =>
                                  handleRowChange(idx, {
                                    item_id: opt ? opt.value : '',
                                    _currentItemLabel: opt ? opt.label : '',
                                  })
                                }
                                placeholder={
                                  row.category_id
                                    ? 'Select Catalog Item'
                                    : 'Select Category first'
                                }
                                isDisabled={!row.category_id}
                                noOptionsMessage={() => 'No items found in this category'}
                              />
                            </td>
                            <td>
                              <Form.Control
                                type="number"
                                min="1"
                                step="any"
                                value={row.requested_qty}
                                onChange={(e) =>
                                  handleRowChange(idx, { requested_qty: e.target.value })
                                }
                                required
                              />
                            </td>
                            <td>
                              <Form.Control
                                type="text"
                                placeholder="Optional line note"
                                value={row.remarks}
                                onChange={(e) => handleRowChange(idx, { remarks: e.target.value })}
                              />
                            </td>
                            <td className="text-center">
                              <Button
                                type="button"
                                variant="outline-danger"
                                size="sm"
                                title="Remove Line"
                                disabled={form.items.length <= 1}
                                onClick={() => handleRemoveLine(idx)}
                              >
                                Remove
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </Table>
                )}
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              {isViewMode ? (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => navigate('/admin/inventory/requisitions')}
                >
                  Back to Requisitions
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline-secondary"
                    onClick={() => navigate('/admin/inventory/requisitions')}
                    disabled={saving}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" disabled={saving}>
                    {saving && <Spinner animation="border" size="sm" className="me-2" />}
                    {isExisting ? 'Update Requisition' : 'Submit Requisition'}
                  </Button>
                </>
              )}
            </Card.Footer>
          </Form>
        </Card>
      )}
    </div>
  );
};

export default InventoryRequisitionForm;
