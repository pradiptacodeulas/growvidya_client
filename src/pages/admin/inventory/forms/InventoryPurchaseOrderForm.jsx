import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../../utils/toast';
import {
  Button,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Table,
} from 'react-bootstrap';
import AppSelect from '../../../../components/common/AppSelect';
import {
  fetchInventorySuppliersApi,
  fetchInventoryStoresApi,
  fetchInventoryCategoriesApi,
  fetchInventoryItemsApi,
  fetchInventoryRequisitionsApi,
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

const InventoryPurchaseOrderForm = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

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

    const loadDropdowns = async () => {
      try {
        setLoading(true);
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
          toast.error(getApiErrorMessage(err, 'Failed to load purchase order form options.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadDropdowns();
    return () => {
      active = false;
    };
  }, []);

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
      setForm((prev) => ({ ...prev, requisition_id: '' }));
      return;
    }

    const selectedReq = approvedRequisitions.find((r) => String(r.id) === String(reqId));
    setForm((prev) => {
      const hasAnySelectedItem = prev.items.some((row) => Number(row.item_id) > 0);
      let nextItems = prev.items;

      if (!hasAnySelectedItem && Array.isArray(selectedReq?.items) && selectedReq.items.length > 0) {
        nextItems = selectedReq.items.map((ri) => {
          const catalogItem = items.find((it) => Number(it.id) === Number(ri.item_id));
          return {
            category_id: catalogItem?.category_id ? String(catalogItem.category_id) : '',
            item_id: ri.item_id ? String(ri.item_id) : '',
            ordered_qty: String(ri.approved_qty ?? ri.requested_qty ?? 1),
            unit_price: String(catalogItem?.standard_purchase_price ?? 0),
            discount_pct: '0',
            tax_pct: String(catalogItem?.tax_rate_pct ?? 0),
          };
        });
        toast.info(`Loaded ${nextItems.length} item(s) from ${selectedReq.requisition_no}.`);
      }

      return {
        ...prev,
        requisition_id: reqId,
        receiving_store_id:
          prev.receiving_store_id ||
          (selectedReq?.target_store_id ? String(selectedReq.target_store_id) : ''),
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
      const currentItem = items.find((it) => String(it.id) === String(currentRow.item_id));
      const itemStillMatches =
        nextCategoryId && currentItem && String(currentItem.category_id) === String(nextCategoryId);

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
    const selectedItem = items.find((it) => String(it.id) === String(val));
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
              tax_pct: String(selectedItem.tax_rate_pct ?? 0),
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
                      const filteredItemOptions = row.category_id
                        ? itemsByCategory.get(String(row.category_id)) || []
                        : [];
                      return (
                        <tr key={idx}>
                          <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                          <td>
                            <AppSelect
                              options={categoryOptions}
                              value={findSelectOption(categoryOptions, row.category_id)}
                              onChange={(opt) => handleCategorySelect(idx, opt)}
                              placeholder="Select Category"
                            />
                          </td>
                          <td>
                            <AppSelect
                              options={filteredItemOptions}
                              value={findSelectOption(filteredItemOptions, row.item_id)}
                              onChange={(opt) => handleItemSelect(idx, opt)}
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
