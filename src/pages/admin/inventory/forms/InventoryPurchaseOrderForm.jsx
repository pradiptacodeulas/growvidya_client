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
  fetchInventorySuppliersApi,
  fetchInventoryStoresApi,
  fetchInventoryCategoriesApi,
  fetchInventoryItemsApi,
  fetchInventoryRequisitionsApi,
  fetchInventoryPurchaseOrderByIdApi,
  createInventoryPurchaseOrderApi,
} from '../../../../api/adminInventory.api';
import {
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../../utils/inventoryHelpers';

const createEmptyPoLine = () => ({
  category_id: '',
  item_id: '',
  ordered_qty: '1',
  unit_price: '0',
  discount_pct: '0',
  tax_pct: '0',
});

const computeLineTotal = (row) => {
  const qty = Math.max(0, Number(row.ordered_qty) || 0);
  const price = Math.max(0, Number(row.unit_price) || 0);
  const discountPct = Math.min(100, Math.max(0, Number(row.discount_pct) || 0));
  const taxPct = Math.max(0, Number(row.tax_pct) || 0);
  const discounted = qty * price * (1 - discountPct / 100);
  return discounted * (1 + taxPct / 100);
};

const formatInr = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDisplayDate = (val) => {
  if (!val) return '-';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString('en-GB');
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

const getPoStatusBadge = (status) => {
  const s = String(status || '').toUpperCase();
  if (s === 'FULLY_RECEIVED' || s === 'APPROVED' || s === 'CLOSED') {
    return { bg: 'success', text: undefined };
  }
  if (s === 'CANCELLED') return { bg: 'danger', text: undefined };
  if (s === 'PENDING_APPROVAL') return { bg: 'warning', text: 'dark' };
  if (s === 'DRAFT') return { bg: 'secondary', text: undefined };
  return { bg: 'info', text: 'dark' };
};

const InventoryPurchaseOrderForm = ({ readOnly = false }) => {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const isViewMode = Boolean(readOnly && id);
  const statePo = location.state?.purchaseOrder || null;

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [viewPo, setViewPo] = useState(() => (isViewMode && statePo ? statePo : null));

  const [suppliers, setSuppliers] = useState([]);
  const [stores, setStores] = useState([]);
  const [categories, setCategories] = useState([]);
  const [items, setItems] = useState([]);
  const [approvedRequisitions, setApprovedRequisitions] = useState([]);

  const [form, setForm] = useState({
    supplier_id: '',
    receiving_store_id: '',
    requisition_id: '',
    order_date: new Date().toISOString().slice(0, 10),
    expected_delivery_date: '',
    freight_charges: '0',
    remarks: '',
    items: [createEmptyPoLine()],
  });

  useEffect(() => {
    let active = true;

    const loadFormData = async () => {
      try {
        setLoading(true);
        setLoadError('');

        if (isViewMode) {
          const poRes = await fetchInventoryPurchaseOrderByIdApi(id);
          if (!active) return;
          const loadedPo = poRes?.data || null;
          if (!loadedPo) {
            setLoadError('Purchase order not found.');
            return;
          }
          setViewPo(loadedPo);
          return;
        }

        const [supRes, stRes, catRes, itRes, reqRes] = await Promise.all([
          fetchInventorySuppliersApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryCategoriesApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryItemsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryRequisitionsApi({ reqStatus: 'APPROVED', limit: 200 }).catch(() => ({
            data: [],
          })),
        ]);
        if (!active) return;

        setSuppliers(unwrapListResponse(supRes));
        setStores(unwrapListResponse(stRes));
        setCategories(unwrapListResponse(catRes));
        setItems(unwrapListResponse(itRes));

        const reqList = unwrapListResponse(reqRes).filter(
          (r) => !r.req_status || r.req_status === 'APPROVED'
        );
        setApprovedRequisitions(reqList);
      } catch (err) {
        if (active) {
          const msg = getApiErrorMessage(
            err,
            isViewMode
              ? 'Failed to load purchase order details.'
              : 'Failed to load purchase order form options.'
          );
          if (isViewMode) setLoadError(msg);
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
  }, [id, isViewMode]);

  const supplierOptions = useMemo(
    () => suppliers.map((s) => ({ value: String(s.id), label: s.company_name })),
    [suppliers]
  );

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const categoryOptions = useMemo(
    () => categories.map((c) => ({ value: String(c.id), label: c.category_name })),
    [categories]
  );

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

  const requisitionOptions = useMemo(
    () =>
      approvedRequisitions.map((r) => ({
        value: String(r.id),
        label: `${r.requisition_no}${r.target_store_name ? ` - ${r.target_store_name}` : ''}`,
      })),
    [approvedRequisitions]
  );

  const selectedRequisition = useMemo(
    () =>
      form.requisition_id
        ? approvedRequisitions.find((r) => String(r.id) === String(form.requisition_id)) || null
        : null,
    [approvedRequisitions, form.requisition_id]
  );

  const requisitionLineItems = useMemo(() => {
    if (!selectedRequisition || !Array.isArray(selectedRequisition.items)) return [];
    const seen = new Set();
    const list = [];
    for (const ri of selectedRequisition.items) {
      const idStr = ri.item_id ? String(ri.item_id) : '';
      if (!idStr || seen.has(idStr)) continue;
      seen.add(idStr);
      const catalogItem = items.find((it) => String(it.id) === idStr);
      const catId = ri.category_id ?? catalogItem?.category_id ?? '';
      const catName =
        ri.category_name ||
        catalogItem?.category_name ||
        categories.find((c) => String(c.id) === String(catId))?.category_name ||
        '';
      list.push({
        item_id: idStr,
        item_name: ri.item_name || catalogItem?.item_name || `Item #${idStr}`,
        sku_code: ri.sku_code || catalogItem?.sku_code || '',
        category_id: catId ? String(catId) : '',
        category_name: catName,
        standard_purchase_price:
          ri.standard_purchase_price ?? catalogItem?.standard_purchase_price ?? 0,
      });
    }
    return list;
  }, [selectedRequisition, items, categories]);

  const requisitionCategoryOptions = useMemo(() => {
    if (!selectedRequisition) return [];
    const seen = new Set();
    const opts = [];
    for (const ri of requisitionLineItems) {
      if (!ri.category_id || seen.has(ri.category_id)) continue;
      seen.add(ri.category_id);
      opts.push({
        value: ri.category_id,
        label: ri.category_name || `Category #${ri.category_id}`,
      });
    }
    return opts;
  }, [selectedRequisition, requisitionLineItems]);

  const requisitionItemOptions = useMemo(
    () =>
      requisitionLineItems.map((ri) => ({
        value: ri.item_id,
        label: ri.sku_code ? `${ri.item_name} (${ri.sku_code})` : ri.item_name,
        category_id: ri.category_id,
      })),
    [requisitionLineItems]
  );

  const { subtotal, freight, grandTotal } = useMemo(() => {
    const sub = form.items.reduce((sum, row) => sum + computeLineTotal(row), 0);
    const fr = Math.max(0, Number(form.freight_charges) || 0);
    return {
      subtotal: sub,
      freight: fr,
      grandTotal: sub + fr,
    };
  }, [form.items, form.freight_charges]);

  const handleRequisitionSelect = (opt) => {
    const reqId = opt ? opt.value : '';
    if (!reqId) {
      setForm((prev) => ({
        ...prev,
        requisition_id: '',
        items: [createEmptyPoLine()],
      }));
      return;
    }

    const selectedReq = approvedRequisitions.find((r) => String(r.id) === String(reqId));
    setForm((prev) => {
      let nextItems = [createEmptyPoLine()];

      if (Array.isArray(selectedReq?.items) && selectedReq.items.length > 0) {
        nextItems = selectedReq.items.map((ri) => {
          const catalogItem = items.find((it) => Number(it.id) === Number(ri.item_id));
          const resolvedCategoryId = ri.category_id ?? catalogItem?.category_id ?? '';
          const resolvedUnitPrice =
            ri.standard_purchase_price ?? catalogItem?.standard_purchase_price ?? 0;
          return {
            category_id: resolvedCategoryId ? String(resolvedCategoryId) : '',
            item_id: ri.item_id ? String(ri.item_id) : '',
            ordered_qty: String(ri.approved_qty ?? ri.requested_qty ?? 1),
            unit_price: String(resolvedUnitPrice),
            discount_pct: '0',
            tax_pct: '0',
          };
        });
        toast.info(`Loaded ${nextItems.length} item(s) from ${selectedReq.requisition_no}.`);
      }

      return {
        ...prev,
        requisition_id: reqId,
        receiving_store_id:
          selectedReq?.target_store_id
            ? String(selectedReq.target_store_id)
            : prev.receiving_store_id,
        items: nextItems,
      };
    });
  };

  const handleRowChange = (idx, patch) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  };

  const handleCategorySelect = (idx, opt) => {
    const nextCategoryId = opt ? opt.value : '';
    setForm((prev) => {
      const next = [...prev.items];
      const currentRow = next[idx];
      const currentItem =
        requisitionLineItems.find((it) => String(it.item_id) === String(currentRow.item_id)) ||
        items.find((it) => String(it.id) === String(currentRow.item_id));
      const itemStillMatches = selectedRequisition
        ? !nextCategoryId ||
          (currentItem && String(currentItem.category_id) === String(nextCategoryId))
        : Boolean(
            nextCategoryId &&
              currentItem &&
              String(currentItem.category_id) === String(nextCategoryId)
          );

      next[idx] = {
        ...currentRow,
        category_id: nextCategoryId,
        ...(itemStillMatches
          ? {}
          : {
              item_id: '',
              unit_price: '0',
              tax_pct: '0',
            }),
      };
      return { ...prev, items: next };
    });
  };

  const handleItemSelect = (idx, opt) => {
    const val = opt ? opt.value : '';
    const selectedReqItem = requisitionLineItems.find((it) => String(it.item_id) === String(val));
    const selectedCatalogItem = items.find((it) => String(it.id) === String(val));
    const selectedItem = selectedReqItem || selectedCatalogItem;
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = {
        ...next[idx],
        item_id: val,
        ...(selectedItem
          ? {
              category_id: selectedItem.category_id
                ? String(selectedItem.category_id)
                : next[idx].category_id,
              unit_price: String(selectedItem.standard_purchase_price ?? 0),
            }
          : {}),
      };
      return { ...prev, items: next };
    });
  };

  const handleAddLine = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyPoLine()],
    }));
  };

  const handleRemoveLine = (idx) => {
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
    if (saving) return;

    if (!form.supplier_id) {
      toast.warning('Please select a Supplier.');
      return;
    }
    if (!form.receiving_store_id) {
      toast.warning('Please select a Receiving Store.');
      return;
    }
    if (!form.order_date) {
      toast.warning('Please select an Order Date.');
      return;
    }

    const cleanItems = form.items
      .filter((row) => Number(row.item_id) > 0 && Number(row.ordered_qty) > 0)
      .map((row) => ({
        item_id: Number(row.item_id),
        ordered_qty: Number(row.ordered_qty),
        unit_price: Number(row.unit_price || 0),
        discount_pct: Number(row.discount_pct || 0),
        tax_pct: Number(row.tax_pct || 0),
      }));

    if (cleanItems.length === 0) {
      toast.warning('Please add at least one valid PO line item.');
      return;
    }

    const payload = {
      supplier_id: Number(form.supplier_id),
      receiving_store_id: Number(form.receiving_store_id),
      requisition_id: form.requisition_id ? Number(form.requisition_id) : null,
      order_date: form.order_date,
      expected_delivery_date: form.expected_delivery_date || null,
      freight_charges: Number(form.freight_charges || 0),
      remarks: form.remarks.trim() || '',
      items: cleanItems,
    };

    try {
      setSaving(true);
      await createInventoryPurchaseOrderApi(payload);
      toast.success('Purchase Order created successfully.');
      navigate('/admin/inventory/purchase-orders');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to create Purchase Order.'));
    } finally {
      setSaving(false);
    }
  };

  if (isViewMode) {
    const poBadge = getPoStatusBadge(viewPo?.po_status);
    const poItems = Array.isArray(viewPo?.items) ? viewPo.items : [];
    return (
      <div className="content">
        <Row className="align-items-center justify-content-between mb-3 g-2">
          <Col>
            <Stack direction="horizontal" gap={2} className="flex-wrap align-items-center">
              <h3 className="mb-0 fw-bold">View Purchase Order (PO)</h3>
              {viewPo?.po_number && (
                <Badge bg="light" text="primary" className="border fs-6">
                  {viewPo.po_number}
                </Badge>
              )}
              {viewPo?.po_status && (
                <Badge bg={poBadge.bg} text={poBadge.text}>
                  {viewPo.po_status}
                </Badge>
              )}
            </Stack>
          </Col>
          <Col xs="auto">
            <Button
              type="button"
              variant="outline-secondary"
              onClick={() => navigate('/admin/inventory/purchase-orders')}
            >
              &larr; Back to Purchase Orders
            </Button>
          </Col>
        </Row>

        {loading ? (
          <Card className="shadow-sm">
            <Card.Body className="text-center py-5 text-muted">
              <Spinner animation="border" className="mb-2" />
              <div>Loading purchase order details...</div>
            </Card.Body>
          </Card>
        ) : loadError || !viewPo ? (
          <Alert variant="danger" className="mb-0">
            <div className="fw-semibold mb-2">{loadError || 'Purchase order not found.'}</div>
            <Button
              variant="outline-danger"
              size="sm"
              onClick={() => navigate('/admin/inventory/purchase-orders')}
            >
              Back to Purchase Orders
            </Button>
          </Alert>
        ) : (
          <Card className="shadow-sm">
            <Card.Body>
              {/* Audit Metadata */}
              <div className="bg-light border rounded p-3 mb-4">
                <Row className="g-3 small">
                  <Col xs={6} md={3}>
                    <div className="text-muted">Created By</div>
                    <div className="fw-semibold">{viewPo.created_by_name?.trim() || '-'}</div>
                  </Col>
                  <Col xs={6} md={3}>
                    <div className="text-muted">Created At</div>
                    <div className="fw-semibold">{formatDisplayDateTime(viewPo.created_at)}</div>
                  </Col>
                  {viewPo.approved_at && (
                    <>
                      <Col xs={6} md={3}>
                        <div className="text-muted">Approved By</div>
                        <div className="fw-semibold">{viewPo.approved_by_name?.trim() || '-'}</div>
                      </Col>
                      <Col xs={6} md={3}>
                        <div className="text-muted">Approved At</div>
                        <div className="fw-semibold">
                          {formatDisplayDateTime(viewPo.approved_at)}
                        </div>
                      </Col>
                    </>
                  )}
                </Row>
              </div>

              {/* Section 1: PO Header */}
              <div className="mb-4">
                <h5 className="fw-bold border-bottom pb-2 mb-3">Purchase Order Header</h5>
                <Row className="g-3">
                  <Col md={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Supplier</Form.Label>
                      <Form.Control
                        type="text"
                        value={
                          viewPo.supplier_name
                            ? `${viewPo.supplier_name}${viewPo.supplier_code ? ` (${viewPo.supplier_code})` : ''}`
                            : '-'
                        }
                        disabled
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Receiving Store</Form.Label>
                      <Form.Control
                        type="text"
                        value={viewPo.receiving_store_name || '-'}
                        disabled
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Linked Requisition</Form.Label>
                      <Form.Control
                        type="text"
                        value={viewPo.requisition_no || 'None — Direct PO'}
                        disabled
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Order Date</Form.Label>
                      <Form.Control
                        type="text"
                        value={formatDisplayDate(viewPo.order_date)}
                        disabled
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Expected Delivery Date</Form.Label>
                      <Form.Control
                        type="text"
                        value={formatDisplayDate(viewPo.expected_delivery_date)}
                        disabled
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Freight Charges (₹)</Form.Label>
                      <Form.Control
                        type="text"
                        value={formatInr(viewPo.freight_charges)}
                        disabled
                      />
                    </Form.Group>
                  </Col>

                  {(viewPo.supplier_phone || viewPo.supplier_email) && (
                    <Col xs={12}>
                      <div className="small text-muted">
                        <strong>Supplier Contact:</strong>{' '}
                        {[viewPo.supplier_phone, viewPo.supplier_email].filter(Boolean).join(' • ')}
                      </div>
                    </Col>
                  )}

                  <Col xs={12}>
                    <Form.Group>
                      <Form.Label className="fw-semibold">Remarks</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={2}
                        value={viewPo.remarks || ''}
                        placeholder="No remarks provided"
                        disabled
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </div>

              {/* Section 2: Order Line Items Table */}
              <div>
                <h5 className="fw-bold border-bottom pb-2 mb-3">Order Line Items</h5>
                <Table bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th style={{ width: '44px' }} className="text-center">
                        #
                      </th>
                      <th>Category</th>
                      <th>Catalog Item</th>
                      <th className="text-end">Ordered Qty</th>
                      <th className="text-end">Received Qty</th>
                      <th className="text-end">Unit Price (₹)</th>
                      <th className="text-end">Discount (%)</th>
                      <th className="text-end">Tax (%)</th>
                      <th className="text-end">Line Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {poItems.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="text-center py-3 text-muted">
                          No line items recorded.
                        </td>
                      </tr>
                    ) : (
                      poItems.map((pi, idx) => {
                        const unitSuffix = pi.unit_symbol ? ` ${pi.unit_symbol}` : '';
                        return (
                          <tr key={pi.id || idx}>
                            <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                            <td>{pi.category_name || '-'}</td>
                            <td className="fw-semibold">
                              {pi.item_name}
                              {pi.sku_code ? (
                                <span className="text-muted small ms-1">({pi.sku_code})</span>
                              ) : null}
                            </td>
                            <td className="text-end">
                              {Number(pi.ordered_qty || 0)}
                              {unitSuffix}
                            </td>
                            <td className="text-end">
                              {Number(pi.received_accepted_qty || 0)}
                              {unitSuffix}
                            </td>
                            <td className="text-end">{formatInr(pi.unit_price)}</td>
                            <td className="text-end">{Number(pi.discount_pct || 0)}%</td>
                            <td className="text-end">{Number(pi.tax_pct || 0)}%</td>
                            <td className="text-end fw-semibold">{formatInr(pi.line_total)}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  <tfoot className="table-light">
                    <tr>
                      <td colSpan={8} className="text-end text-muted small fw-semibold">
                        Subtotal
                      </td>
                      <td className="text-end fw-semibold">{formatInr(viewPo.subtotal_amount)}</td>
                    </tr>
                    {Number(viewPo.discount_amount || 0) > 0 && (
                      <tr>
                        <td colSpan={8} className="text-end text-muted small fw-semibold">
                          Discount
                        </td>
                        <td className="text-end fw-semibold text-success">
                          -{formatInr(viewPo.discount_amount)}
                        </td>
                      </tr>
                    )}
                    {Number(viewPo.tax_amount || 0) > 0 && (
                      <tr>
                        <td colSpan={8} className="text-end text-muted small fw-semibold">
                          Tax
                        </td>
                        <td className="text-end fw-semibold">{formatInr(viewPo.tax_amount)}</td>
                      </tr>
                    )}
                    <tr>
                      <td colSpan={8} className="text-end text-muted small fw-semibold">
                        Freight Charges
                      </td>
                      <td className="text-end fw-semibold">{formatInr(viewPo.freight_charges)}</td>
                    </tr>
                    <tr>
                      <td colSpan={8} className="text-end fw-bold">
                        Grand Total
                      </td>
                      <td className="text-end fw-bold text-primary fs-6">
                        {formatInr(viewPo.grand_total)}
                      </td>
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end">
              <Button
                type="button"
                variant="secondary"
                onClick={() => navigate('/admin/inventory/purchase-orders')}
              >
                Back to Purchase Orders
              </Button>
            </Card.Footer>
          </Card>
        )}
      </div>
    );
  }

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-0 fw-bold">Create Purchase Order (PO)</h3>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/purchase-orders')}
          >
            &larr; Back to Purchase Orders
          </Button>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="text-center py-5 text-muted">
            <Spinner animation="border" className="mb-2" />
            <div>Loading purchase order form...</div>
          </Card.Body>
        </Card>
      ) : (
        <Card className="shadow-sm">
          <Form onSubmit={handleSubmit}>
            <Card.Body>
              {/* Section 1: PO Header */}
              <div className="mb-4">
                <h5 className="fw-bold border-bottom pb-2 mb-3">
                  Purchase Order Header
                </h5>
                <Row className="g-3">
                  <Col md={4}>
                    <Form.Group controlId="poSupplier">
                      <Form.Label className="fw-semibold">
                        Supplier <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="poSupplier"
                        options={supplierOptions}
                        value={findSelectOption(supplierOptions, form.supplier_id)}
                        onChange={(opt) =>
                          setForm({ ...form, supplier_id: opt ? opt.value : '' })
                        }
                        placeholder="Select Supplier"
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="poReceivingStore">
                      <Form.Label className="fw-semibold">
                        Receiving Store <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="poReceivingStore"
                        options={storeOptions}
                        value={findSelectOption(storeOptions, form.receiving_store_id)}
                        onChange={(opt) =>
                          setForm({ ...form, receiving_store_id: opt ? opt.value : '' })
                        }
                        placeholder="Select Receiving Store"
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="poRequisition">
                      <Form.Label className="fw-semibold">
                        Linked Approved Requisition (Optional)
                      </Form.Label>
                      <AppSelect
                        id="poRequisition"
                        options={requisitionOptions}
                        value={findSelectOption(requisitionOptions, form.requisition_id)}
                        onChange={handleRequisitionSelect}
                        placeholder="None — Direct PO"
                        isClearable
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="poOrderDate">
                      <Form.Label className="fw-semibold">
                        Order Date <span className="text-danger">*</span>
                      </Form.Label>
                      <Form.Control
                        type="date"
                        value={form.order_date}
                        onChange={(e) => setForm({ ...form, order_date: e.target.value })}
                        required
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="poExpectedDeliveryDate">
                      <Form.Label className="fw-semibold">
                        Expected Delivery Date
                      </Form.Label>
                      <Form.Control
                        type="date"
                        value={form.expected_delivery_date}
                        onChange={(e) =>
                          setForm({ ...form, expected_delivery_date: e.target.value })
                        }
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="poFreightCharges">
                      <Form.Label className="fw-semibold">
                        Freight Charges (₹)
                      </Form.Label>
                      <Form.Control
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        value={form.freight_charges}
                        onChange={(e) =>
                          setForm({ ...form, freight_charges: e.target.value })
                        }
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Form.Group controlId="poRemarks">
                      <Form.Label className="fw-semibold">Remarks</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={2}
                        placeholder="Payment terms, delivery schedule, or special instructions for vendor"
                        value={form.remarks}
                        onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </div>

              {/* Section 2: Order Line Items Table */}
              <div>
                <div className="d-flex flex-wrap justify-content-between align-items-center border-bottom pb-2 mb-3 gap-2">
                  <h5 className="fw-bold mb-0">
                    Order Line Items
                  </h5>
                  <Button
                    type="button"
                    variant="outline-primary"
                    onClick={handleAddLine}
                  >
                    + Add Line
                  </Button>
                </div>

                <Table bordered hover responsive className="align-middle mb-0">
                  <thead className="table-light">
                    <tr className="small text-muted">
                      <th style={{ width: '44px' }} className="text-center">
                        #
                      </th>
                      <th style={{ minWidth: '185px' }}>
                        Category <span className="text-danger">*</span>
                      </th>
                      <th style={{ minWidth: '230px' }}>
                        Catalog Item <span className="text-danger">*</span>
                      </th>
                      <th style={{ width: '110px' }}>
                        Ordered Qty <span className="text-danger">*</span>
                      </th>
                      <th style={{ width: '135px' }}>
                        Unit Price (₹) <span className="text-danger">*</span>
                      </th>
                      <th style={{ width: '110px' }}>Discount (%)</th>
                      <th style={{ width: '100px' }}>Tax (%)</th>
                      <th style={{ width: '140px' }} className="text-end">
                        Line Total
                      </th>
                      <th style={{ width: '64px' }} className="text-center">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.items.map((row, idx) => {
                      const lineTotal = computeLineTotal(row);
                      const rowCategoryOptions = selectedRequisition
                        ? requisitionCategoryOptions
                        : categoryOptions;
                      const filteredItemOptions = selectedRequisition
                        ? row.category_id
                          ? requisitionItemOptions.filter(
                              (opt) => String(opt.category_id) === String(row.category_id)
                            )
                          : requisitionItemOptions
                        : row.category_id
                          ? itemsByCategory.get(String(row.category_id)) || []
                          : [];
                      const isItemSelectDisabled = !selectedRequisition && !row.category_id;
                      return (
                        <tr key={idx}>
                          <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                          <td>
                            <AppSelect
                              options={rowCategoryOptions}
                              value={findSelectOption(rowCategoryOptions, row.category_id)}
                              onChange={(opt) => handleCategorySelect(idx, opt)}
                              placeholder="Select Category"
                              isClearable={Boolean(selectedRequisition)}
                            />
                          </td>
                          <td>
                            <AppSelect
                              options={filteredItemOptions}
                              value={findSelectOption(filteredItemOptions, row.item_id)}
                              onChange={(opt) => handleItemSelect(idx, opt)}
                              placeholder={
                                selectedRequisition
                                  ? 'Select Requisition Item'
                                  : row.category_id
                                    ? 'Select Catalog Item'
                                    : 'Select Category first'
                              }
                              isDisabled={isItemSelectDisabled}
                              noOptionsMessage={() =>
                                selectedRequisition
                                  ? 'No requisition items found'
                                  : 'No items found in this category'
                              }
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="1"
                              step="any"
                              value={row.ordered_qty}
                              onChange={(e) =>
                                handleRowChange(idx, { ordered_qty: e.target.value })
                              }
                              required
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="0"
                              step="0.01"
                              value={row.unit_price}
                              onChange={(e) =>
                                handleRowChange(idx, { unit_price: e.target.value })
                              }
                              required
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="0"
                              max="100"
                              step="0.01"
                              value={row.discount_pct}
                              onChange={(e) =>
                                handleRowChange(idx, { discount_pct: e.target.value })
                              }
                            />
                          </td>
                          <td>
                            <Form.Control
                              type="number"
                              min="0"
                              max="100"
                              step="0.01"
                              value={row.tax_pct}
                              onChange={(e) =>
                                handleRowChange(idx, { tax_pct: e.target.value })
                              }
                            />
                          </td>
                          <td className="text-end fw-semibold">{formatInr(lineTotal)}</td>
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
                  <tfoot className="table-light">
                    <tr>
                      <td colSpan={7} className="text-end text-muted small fw-semibold">
                        Subtotal (Net of Discount &amp; Tax)
                      </td>
                      <td className="text-end fw-semibold">{formatInr(subtotal)}</td>
                      <td />
                    </tr>
                    <tr>
                      <td colSpan={7} className="text-end text-muted small fw-semibold">
                        Freight Charges
                      </td>
                      <td className="text-end fw-semibold">{formatInr(freight)}</td>
                      <td />
                    </tr>
                    <tr>
                      <td colSpan={7} className="text-end fw-bold">
                        Estimated Grand Total
                      </td>
                      <td className="text-end fw-bold text-primary fs-6">
                        {formatInr(grandTotal)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </Table>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
              <Button
                type="button"
                variant="outline-secondary"
                onClick={() => navigate('/admin/inventory/purchase-orders')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={saving}>
                {saving && <Spinner animation="border" size="sm" className="me-2" />}
                Create Purchase Order
              </Button>
            </Card.Footer>
          </Form>
        </Card>
      )}
    </div>
  );
};

export default InventoryPurchaseOrderForm;
