import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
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
  fetchInventoryPurchaseOrdersApi,
  fetchInventorySuppliersApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventoryOptionsApi,
  postInventoryGrnApi,
} from '../../../../api/adminInventory.api';
import {
  findSelectOption,
  getApiErrorMessage,
  unwrapListResponse,
} from '../../../../utils/inventoryHelpers';

const createEmptyLine = () => ({
  po_item_id: '',
  item_id: '',
  challan_qty: 1,
  accepted_qty: 1,
  rejected_qty: 0,
  free_qty: 0,
  landed_unit_cost: 0,
  batch_no: '',
  expiry_date: '',
});

const InventoryGrnForm = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const initialPoId = location.state?.poId;

  const idempotencyKeyRef = useRef(
    `GRN-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  );
  const initialPoAppliedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [dbOptions, setDbOptions] = useState({ paymentStatuses: [] });

  const [form, setForm] = useState({
    po_id: '',
    supplier_id: '',
    store_id: '',
    delivery_challan_no: '',
    vendor_invoice_no: '',
    vendor_invoice_date: new Date().toISOString().slice(0, 10),
    payment_status: 'UNPAID',
    remarks: '',
    items: [createEmptyLine()],
  });

  const loadReferenceData = useCallback(async () => {
    try {
      setLoading(true);
      const [poRes, supRes, stRes, itRes, optRes] = await Promise.all([
        fetchInventoryPurchaseOrdersApi({ limit: 500 }).catch(() => ({ data: [] })),
        fetchInventorySuppliersApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryItemsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryOptionsApi().catch(() => ({ data: null })),
      ]);

      setPurchaseOrders(unwrapListResponse(poRes));
      setSuppliers(unwrapListResponse(supRes));
      setStores(unwrapListResponse(stRes));
      setItems(unwrapListResponse(itRes));
      if (optRes?.data) {
        setDbOptions(optRes.data);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load GRN reference data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReferenceData();
    const onBranchChange = () => loadReferenceData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadReferenceData]);

  const applyPurchaseOrder = useCallback((poId, poList) => {
    if (!poId) {
      setForm((prev) => ({
        ...prev,
        po_id: '',
        items: prev.items.map((row) => ({ ...row, po_item_id: '' })),
      }));
      return;
    }

    const selectedPo = (poList || []).find((p) => String(p.id) === String(poId));
    if (!selectedPo) {
      setForm((prev) => ({ ...prev, po_id: '' }));
      return;
    }

    const allMapped = (selectedPo.items || []).map((pi) => {
      const rem = Math.max(0, Number(pi.ordered_qty || 0) - Number(pi.received_accepted_qty || 0));
      return {
        po_item_id: pi.id,
        item_id: String(pi.item_id),
        challan_qty: rem,
        accepted_qty: rem,
        rejected_qty: 0,
        free_qty: 0,
        landed_unit_cost: Number(pi.unit_price || 0),
        batch_no: '',
        expiry_date: '',
      };
    });

    const pendingItems = allMapped.filter((line) => Number(line.accepted_qty) > 0);
    const nextItems =
      pendingItems.length > 0
        ? pendingItems
        : allMapped.length > 0
        ? allMapped
        : [createEmptyLine()];

    setForm((prev) => ({
      ...prev,
      po_id: String(selectedPo.id),
      supplier_id: selectedPo.supplier_id ? String(selectedPo.supplier_id) : prev.supplier_id,
      store_id: selectedPo.receiving_store_id
        ? String(selectedPo.receiving_store_id)
        : prev.store_id,
      items: nextItems,
    }));
  }, []);

  useEffect(() => {
    if (
      !loading &&
      initialPoId &&
      !initialPoAppliedRef.current &&
      purchaseOrders.length > 0
    ) {
      initialPoAppliedRef.current = true;
      applyPurchaseOrder(initialPoId, purchaseOrders);
    }
  }, [loading, initialPoId, purchaseOrders, applyPurchaseOrder]);

  const openPoOptions = useMemo(
    () =>
      purchaseOrders
        .filter(
          (p) =>
            ['APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'].includes(p.po_status) ||
            (initialPoId && String(p.id) === String(initialPoId))
        )
        .map((p) => ({
          value: String(p.id),
          label: `${p.po_number} - ${p.supplier_name || 'Vendor'} (${p.po_status})`,
        })),
    [purchaseOrders, initialPoId]
  );

  const supplierOptions = useMemo(
    () => suppliers.map((s) => ({ value: String(s.id), label: s.company_name })),
    [suppliers]
  );

  const storeOptions = useMemo(
    () =>
      stores.map((s) => ({
        value: String(s.id),
        label: s.branch_name ? `${s.store_name} (${s.branch_name})` : s.store_name,
      })),
    [stores]
  );

  const itemOptions = useMemo(
    () =>
      items.map((it) => ({
        value: String(it.id),
        label: `${it.item_name} (${it.sku_code})`,
      })),
    [items]
  );

  const paymentStatusOptions = useMemo(() => {
    const list = dbOptions.paymentStatuses || [];
    if (list.length > 0) {
      return list.map((opt) => ({ value: opt.code, label: opt.label }));
    }
    return [
      { value: 'UNPAID', label: 'Unpaid' },
      { value: 'PARTIALLY_PAID', label: 'Partially Paid' },
      { value: 'PAID', label: 'Paid' },
    ];
  }, [dbOptions.paymentStatuses]);

  const totalAcceptedValue = useMemo(
    () =>
      form.items.reduce(
        (sum, row) =>
          sum + Number(row.accepted_qty || 0) * Number(row.landed_unit_cost || 0),
        0
      ),
    [form.items]
  );

  const handleUpdateLine = (idx, patch) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, items: next };
    });
  };

  const handleAddLine = () => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyLine()],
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
    if (!form.store_id) {
      toast.warning('Please select a Receiving Store.');
      return;
    }

    const cleanItems = form.items
      .filter(
        (i) =>
          Number(i.item_id) > 0 &&
          (Number(i.accepted_qty) > 0 ||
            Number(i.rejected_qty) > 0 ||
            Number(i.free_qty) > 0)
      )
      .map((i) => ({
        po_item_id: i.po_item_id || '',
        item_id: i.item_id,
        challan_qty: Number(i.challan_qty || 0),
        accepted_qty: Number(i.accepted_qty || 0),
        rejected_qty: Number(i.rejected_qty || 0),
        free_qty: Number(i.free_qty || 0),
        landed_unit_cost: Number(i.landed_unit_cost || 0),
        batch_no: i.batch_no || '',
        expiry_date: i.expiry_date || '',
      }));

    if (cleanItems.length === 0) {
      toast.warning(
        'Please add at least one received line item with accepted, rejected, or free quantity.'
      );
      return;
    }

    try {
      setSaving(true);
      await postInventoryGrnApi({
        ...form,
        items: cleanItems,
        idempotency_key: idempotencyKeyRef.current,
      });
      toast.success('GRN posted and stock balances + weighted average cost updated.');
      navigate('/admin/inventory/grn');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to post Goods Receipt Note.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Post Goods Receipt Note (GRN)</h3>
          <p className="text-muted small mb-0">
            Receive inward goods against a Purchase Order or direct vendor invoice and update store
            stock &amp; weighted average valuation.
          </p>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/grn')}
          >
            Back to GRN List
          </Button>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="py-5 text-center text-muted">
            <Spinner animation="border" size="sm" className="me-2" />
            Loading procurement reference data...
          </Card.Body>
        </Card>
      ) : (
        <Form onSubmit={handleSubmit}>
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center">
              <Card.Title as="h5" className="mb-0 fw-bold">
                GRN Header Details
              </Card.Title>
              {form.po_id && (
                <Badge bg="info" text="dark">
                  Linked to Purchase Order
                </Badge>
              )}
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="grnPoId">
                    <Form.Label className="fw-semibold">
                      Linked Purchase Order (Optional)
                    </Form.Label>
                    <AppSelect
                      id="grnPoId"
                      options={openPoOptions}
                      value={findSelectOption(openPoOptions, form.po_id)}
                      onChange={(opt) =>
                        applyPurchaseOrder(opt ? opt.value : '', purchaseOrders)
                      }
                      placeholder="Direct GRN (Without Purchase Order)"
                      isClearable
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group controlId="grnSupplier">
                    <Form.Label className="fw-semibold">
                      Supplier <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="grnSupplier"
                      options={supplierOptions}
                      value={findSelectOption(supplierOptions, form.supplier_id)}
                      onChange={(opt) =>
                        setForm((prev) => ({ ...prev, supplier_id: opt ? opt.value : '' }))
                      }
                      placeholder="Select Supplier"
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group controlId="grnStore">
                    <Form.Label className="fw-semibold">
                      Receiving Store <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="grnStore"
                      options={storeOptions}
                      value={findSelectOption(storeOptions, form.store_id)}
                      onChange={(opt) =>
                        setForm((prev) => ({ ...prev, store_id: opt ? opt.value : '' }))
                      }
                      placeholder="Select Receiving Store"
                    />
                  </Form.Group>
                </Col>

                <Col md={3}>
                  <Form.Group controlId="grnChallanNo">
                    <Form.Label className="fw-semibold">Delivery Challan No</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="e.g. DC-2026-041"
                      value={form.delivery_challan_no}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, delivery_challan_no: e.target.value }))
                      }
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group controlId="grnInvoiceNo">
                    <Form.Label className="fw-semibold">Vendor Invoice No</Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="e.g. INV-8831"
                      value={form.vendor_invoice_no}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, vendor_invoice_no: e.target.value }))
                      }
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group controlId="grnInvoiceDate">
                    <Form.Label className="fw-semibold">Vendor Invoice Date</Form.Label>
                    <Form.Control
                      type="date"
                      value={form.vendor_invoice_date}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, vendor_invoice_date: e.target.value }))
                      }
                    />
                  </Form.Group>
                </Col>
                <Col md={3}>
                  <Form.Group controlId="grnPaymentStatus">
                    <Form.Label className="fw-semibold">Payment Status</Form.Label>
                    <AppSelect
                      id="grnPaymentStatus"
                      options={paymentStatusOptions}
                      value={findSelectOption(paymentStatusOptions, form.payment_status)}
                      onChange={(opt) =>
                        setForm((prev) => ({
                          ...prev,
                          payment_status: opt ? opt.value : 'UNPAID',
                        }))
                      }
                      isSearchable={false}
                      isClearable={false}
                    />
                  </Form.Group>
                </Col>

                <Col xs={12}>
                  <Form.Group controlId="grnRemarks">
                    <Form.Label className="fw-semibold">Remarks</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      placeholder="Inspection notes, discrepancy remarks, or delivery notes..."
                      value={form.remarks}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, remarks: e.target.value }))
                      }
                    />
                  </Form.Group>
                </Col>
              </Row>
            </Card.Body>
          </Card>

          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
              <div>
                <Card.Title as="h5" className="mb-0 fw-bold">
                  Received Line Items
                </Card.Title>
                <span className="small text-muted">
                  Enter challan, accepted, rejected, and free quantities along with landed unit
                  cost.
                </span>
              </div>
              <Button
                type="button"
                variant="outline-primary"
                onClick={handleAddLine}
              >
                Add Line
              </Button>
            </Card.Header>
            <Card.Body className="p-0">
              <Table bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th style={{ minWidth: '240px' }}>
                      Catalog Item <span className="text-danger">*</span>
                    </th>
                    <th style={{ minWidth: '95px' }}>Challan Qty</th>
                    <th style={{ minWidth: '105px' }}>
                      Accepted Qty <span className="text-danger">*</span>
                    </th>
                    <th style={{ minWidth: '95px' }}>Rejected Qty</th>
                    <th style={{ minWidth: '90px' }}>Free Qty</th>
                    <th style={{ minWidth: '125px' }}>
                      Landed Cost (₹) <span className="text-danger">*</span>
                    </th>
                    <th style={{ minWidth: '120px' }}>Batch No</th>
                    <th style={{ minWidth: '140px' }}>Expiry Date</th>
                    <th className="text-end" style={{ minWidth: '110px' }}>
                      Line Value
                    </th>
                    <th className="text-center" style={{ width: '48px' }}>
                      &nbsp;
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((row, idx) => {
                    const lineVal =
                      Number(row.accepted_qty || 0) * Number(row.landed_unit_cost || 0);
                    return (
                      <tr key={idx}>
                        <td>
                          <AppSelect
                            options={itemOptions}
                            value={findSelectOption(itemOptions, row.item_id)}
                            onChange={(opt) => {
                              const val = opt ? opt.value : '';
                              const sel = items.find((it) => String(it.id) === String(val));
                              handleUpdateLine(idx, {
                                item_id: val,
                                ...(sel
                                  ? {
                                      landed_unit_cost: Number(
                                        sel.standard_purchase_price || 0
                                      ),
                                    }
                                  : {}),
                              });
                            }}
                            placeholder="Select Item"
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.challan_qty}
                            onChange={(e) =>
                              handleUpdateLine(idx, { challan_qty: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.accepted_qty}
                            onChange={(e) =>
                              handleUpdateLine(idx, { accepted_qty: e.target.value })
                            }
                            required
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.rejected_qty}
                            onChange={(e) =>
                              handleUpdateLine(idx, { rejected_qty: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.free_qty}
                            onChange={(e) =>
                              handleUpdateLine(idx, { free_qty: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.landed_unit_cost}
                            onChange={(e) =>
                              handleUpdateLine(idx, { landed_unit_cost: e.target.value })
                            }
                            required
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="text"
                            placeholder="Batch"
                            value={row.batch_no}
                            onChange={(e) =>
                              handleUpdateLine(idx, { batch_no: e.target.value })
                            }
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="date"
                            value={row.expiry_date}
                            onChange={(e) =>
                              handleUpdateLine(idx, { expiry_date: e.target.value })
                            }
                          />
                        </td>
                        <td className="text-end fw-semibold text-dark">
                          ₹
                          {lineVal.toLocaleString('en-IN', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="text-center">
                          <Button
                            type="button"
                            variant="outline-danger"
                            size="sm"
                            disabled={form.items.length <= 1}
                            onClick={() => handleRemoveLine(idx)}
                            title="Remove Line"
                          >
                            &times;
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="table-light">
                  <tr>
                    <td colSpan={8} className="text-end fw-bold">
                      Total Accepted Value:
                    </td>
                    <td className="text-end fw-bold text-success fs-6">
                      ₹
                      {totalAcceptedValue.toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </Table>
            </Card.Body>
            <Card.Footer className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
              <Alert variant="light" className="mb-0 py-1 px-2 border small text-muted">
                Idempotency protected &mdash; posting atomically updates stock balance &amp;
                weighted average cost.
              </Alert>
              <Stack direction="horizontal" gap={2}>
                <Button
                  type="button"
                  variant="outline-secondary"
                  disabled={saving}
                  onClick={() => navigate('/admin/inventory/grn')}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="success" disabled={saving}>
                  {saving ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Posting GRN...
                    </>
                  ) : (
                    <>
                      Post GRN &amp; Update Stock Ledger
                    </>
                  )}
                </Button>
              </Stack>
            </Card.Footer>
          </Card>
        </Form>
      )}
    </div>
  );
};

export default InventoryGrnForm;
