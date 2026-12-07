import { useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  ButtonGroup,
  Card,
  Col,
  Form,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchInventoryRequisitionsApi,
  createInventoryRequisitionApi,
  reviewInventoryRequisitionApi,
  fetchInventoryPurchaseOrdersApi,
  createInventoryPurchaseOrderApi,
  updateInventoryPurchaseOrderStatusApi,
  fetchInventoryGrnsApi,
  postInventoryGrnApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventorySuppliersApi,
  fetchInventoryOptionsApi,
} from '../../../api/adminInventory.api';

const findOption = (options, value) =>
  value !== '' && value !== null && value !== undefined
    ? options.find((opt) => String(opt.value) === String(value)) || null
    : null;

const InventoryProcurement = () => {
  const location = useLocation();
  const resolveTab = (path) => {
    if (path.includes('/requisitions')) return 'requisitions';
    if (path.includes('/grn')) return 'grn';
    return 'po';
  };

  const [activeTab, setActiveTab] = useState(() => resolveTab(location.pathname));
  const [loading, setLoading] = useState(false);

  const [requisitions, setRequisitions] = useState([]);
  const [purchaseOrders, setPurchaseOrders] = useState([]);
  const [grns, setGrns] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    requisitionTypes: [],
    priorities: [],
    paymentStatuses: [],
  });

  const [reqForm, setReqForm] = useState({
    requisition_type: 'PURCHASE_PROCUREMENT',
    target_store_id: '',
    priority: 'NORMAL',
    required_by_date: '',
    remarks: '',
    items: [{ item_id: '', requested_qty: 1, remarks: '' }],
  });

  const [poForm, setPoForm] = useState({
    supplier_id: '',
    receiving_store_id: '',
    requisition_id: '',
    order_date: new Date().toISOString().slice(0, 10),
    expected_delivery_date: '',
    freight_charges: 0,
    remarks: '',
    items: [{ item_id: '', ordered_qty: 1, unit_price: 0, discount_pct: 0, tax_pct: 0 }],
  });

  const [grnForm, setGrnForm] = useState({
    po_id: '',
    supplier_id: '',
    store_id: '',
    delivery_challan_no: '',
    vendor_invoice_no: '',
    vendor_invoice_date: new Date().toISOString().slice(0, 10),
    payment_status: 'UNPAID',
    remarks: '',
    items: [
      {
        po_item_id: '',
        item_id: '',
        challan_qty: 1,
        accepted_qty: 1,
        rejected_qty: 0,
        landed_unit_cost: 0,
        batch_no: '',
        expiry_date: '',
      },
    ],
  });

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const supplierOptions = useMemo(
    () => suppliers.map((s) => ({ value: String(s.id), label: s.company_name })),
    [suppliers]
  );

  const itemOptions = useMemo(
    () => items.map((it) => ({ value: String(it.id), label: `${it.item_name} (${it.sku_code})` })),
    [items]
  );

  const openPoOptions = useMemo(
    () =>
      purchaseOrders
        .filter((p) => ['APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'].includes(p.po_status))
        .map((p) => ({
          value: String(p.id),
          label: `${p.po_number} - ${p.supplier_name}`,
        })),
    [purchaseOrders]
  );

  useEffect(() => {
    setActiveTab(resolveTab(location.pathname));
  }, [location.pathname]);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [reqRes, poRes, grnRes, stRes, itRes, supRes, optRes] = await Promise.all([
        fetchInventoryRequisitionsApi().catch(() => ({ data: [] })),
        fetchInventoryPurchaseOrdersApi().catch(() => ({ data: [] })),
        fetchInventoryGrnsApi().catch(() => ({ data: [] })),
        fetchInventoryStoresApi().catch(() => ({ data: [] })),
        fetchInventoryItemsApi().catch(() => ({ data: [] })),
        fetchInventorySuppliersApi().catch(() => ({ data: [] })),
        fetchInventoryOptionsApi().catch(() => ({ data: null })),
      ]);

      if (optRes?.data) {
        setDbOptions(optRes.data);
      }

      setRequisitions(Array.isArray(reqRes?.data) ? reqRes.data : []);
      setPurchaseOrders(Array.isArray(poRes?.data) ? poRes.data : []);
      setGrns(Array.isArray(grnRes?.data) ? grnRes.data : []);
      setStores(Array.isArray(stRes?.data) ? stRes.data : []);
      setItems(Array.isArray(itRes?.data) ? itRes.data : []);
      setSuppliers(Array.isArray(supRes?.data) ? supRes.data : []);
    } catch (err) {
      toast.error('Failed to load procurement records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  const handleCreateRequisition = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = reqForm.items.filter((i) => Number(i.item_id) > 0);
      await createInventoryRequisitionApi({ ...reqForm, items: cleanItems });
      toast.success('Requisition submitted.');
      setReqForm({
        requisition_type: 'PURCHASE_PROCUREMENT',
        target_store_id: '',
        priority: 'NORMAL',
        required_by_date: '',
        remarks: '',
        items: [{ item_id: '', requested_qty: 1, remarks: '' }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit requisition.');
    }
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = poForm.items.filter((i) => Number(i.item_id) > 0);
      await createInventoryPurchaseOrderApi({ ...poForm, items: cleanItems });
      toast.success('Purchase Order created.');
      setPoForm({
        supplier_id: '',
        receiving_store_id: '',
        requisition_id: '',
        order_date: new Date().toISOString().slice(0, 10),
        expected_delivery_date: '',
        freight_charges: 0,
        remarks: '',
        items: [{ item_id: '', ordered_qty: 1, unit_price: 0, discount_pct: 0, tax_pct: 0 }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to create Purchase Order.');
    }
  };

  const handleSelectPoForGrn = (poId) => {
    const selectedPo = purchaseOrders.find((p) => Number(p.id) === Number(poId));
    if (!selectedPo) {
      setGrnForm({ ...grnForm, po_id: '' });
      return;
    }
    const mappedItems = (selectedPo.items || []).map((pi) => {
      const rem = Math.max(0, Number(pi.ordered_qty) - Number(pi.received_accepted_qty || 0));
      return {
        po_item_id: pi.id,
        item_id: pi.item_id,
        challan_qty: rem,
        accepted_qty: rem,
        rejected_qty: 0,
        landed_unit_cost: pi.unit_price,
        batch_no: '',
        expiry_date: '',
      };
    });
    setGrnForm({
      ...grnForm,
      po_id: selectedPo.id,
      supplier_id: selectedPo.supplier_id,
      store_id: selectedPo.receiving_store_id,
      items: mappedItems.length > 0 ? mappedItems : grnForm.items,
    });
  };

  const handlePostGrn = async (e) => {
    e.preventDefault();
    try {
      const cleanItems = grnForm.items.filter(
        (i) => Number(i.item_id) > 0 && (Number(i.accepted_qty) > 0 || Number(i.rejected_qty) > 0)
      );
      await postInventoryGrnApi({ ...grnForm, items: cleanItems });
      toast.success('GRN posted and stock balances + weighted average cost updated.');
      setGrnForm({
        po_id: '',
        supplier_id: '',
        store_id: '',
        delivery_challan_no: '',
        vendor_invoice_no: '',
        vendor_invoice_date: new Date().toISOString().slice(0, 10),
        payment_status: 'UNPAID',
        remarks: '',
        items: [
          {
            po_item_id: '',
            item_id: '',
            challan_qty: 1,
            accepted_qty: 1,
            rejected_qty: 0,
            landed_unit_cost: 0,
            batch_no: '',
            expiry_date: '',
          },
        ],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to post GRN.');
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Procurement Pipeline (PR &rarr; PO &rarr; GRN)</h3>
          <p className="text-muted small mb-0">
            Requisitions, approval-gated Purchase Orders, and Goods Receipt Notes with Weighted
            Average Valuation
          </p>
        </Col>
        <Col xs="auto">
          <Button variant="outline-primary" size="sm" onClick={loadData} disabled={loading}>
            {loading ? (
              <Spinner animation="border" size="sm" className="me-2" />
            ) : (
              <i className="ti ti-refresh me-2"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      <Tabs
        id="inventory-procurement-tabs"
        activeKey={activeTab}
        onSelect={(key) => key && setActiveTab(key)}
        className="mb-3"
      >
        {/* TAB 1: REQUISITIONS */}
        <Tab
          eventKey="requisitions"
          title={
            <>
              <i className="ti ti-file-description me-1"></i>
              1. Requisitions ({requisitions.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    New Requisition
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreateRequisition}>
                    <Form.Group className="mb-2" controlId="reqType">
                      <Form.Label className="small fw-semibold">Type</Form.Label>
                      <Form.Select
                        size="sm"
                        value={reqForm.requisition_type}
                        onChange={(e) =>
                          setReqForm({ ...reqForm, requisition_type: e.target.value })
                        }
                      >
                        {(dbOptions.requisitionTypes || []).map((opt) => (
                          <option key={opt.code} value={opt.code}>
                            {opt.label}
                          </option>
                        ))}
                      </Form.Select>
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="reqTargetStore">
                      <Form.Label className="small fw-semibold">
                        Target Store <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="reqTargetStore"
                        size="sm"
                        options={storeOptions}
                        value={findOption(storeOptions, reqForm.target_store_id)}
                        onChange={(opt) =>
                          setReqForm({ ...reqForm, target_store_id: opt ? opt.value : '' })
                        }
                        placeholder="Select Store"
                        required
                      />
                    </Form.Group>

                    <Row className="g-2 mb-3">
                      <Col xs={6}>
                        <Form.Group controlId="reqPriority">
                          <Form.Label className="small fw-semibold">Priority</Form.Label>
                          <Form.Select
                            size="sm"
                            value={reqForm.priority}
                            onChange={(e) => setReqForm({ ...reqForm, priority: e.target.value })}
                          >
                            {(dbOptions.priorities || []).map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </Form.Select>
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="reqRequiredBy">
                          <Form.Label className="small fw-semibold">Required By</Form.Label>
                          <Form.Control
                            type="date"
                            size="sm"
                            value={reqForm.required_by_date}
                            onChange={(e) =>
                              setReqForm({ ...reqForm, required_by_date: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <div className="border-top pt-2 mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-bold">Requested Items</span>
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={() =>
                            setReqForm({
                              ...reqForm,
                              items: [...reqForm.items, { item_id: '', requested_qty: 1 }],
                            })
                          }
                        >
                          + Add Line
                        </Button>
                      </div>
                      {reqForm.items.map((row, idx) => (
                        <Row className="g-1 mb-2 align-items-center" key={idx}>
                          <Col xs={8}>
                            <AppSelect
                              size="sm"
                              options={itemOptions}
                              value={findOption(itemOptions, row.item_id)}
                              onChange={(opt) => {
                                const next = [...reqForm.items];
                                next[idx] = { ...next[idx], item_id: opt ? opt.value : '' };
                                setReqForm({ ...reqForm, items: next });
                              }}
                              placeholder="Select Item"
                              required
                            />
                          </Col>
                          <Col xs={4}>
                            <Form.Control
                              type="number"
                              size="sm"
                              min="1"
                              value={row.requested_qty}
                              onChange={(e) => {
                                const next = [...reqForm.items];
                                next[idx] = { ...next[idx], requested_qty: e.target.value };
                                setReqForm({ ...reqForm, items: next });
                              }}
                              required
                            />
                          </Col>
                        </Row>
                      ))}
                    </div>

                    <Button type="submit" variant="primary" size="sm" className="w-100 mt-2">
                      Submit Requisition
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Requisitions Queue
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Voucher No</th>
                        <th>Store / Type</th>
                        <th>Requester</th>
                        <th>Items</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {requisitions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-4 text-muted">
                            No requisitions found.
                          </td>
                        </tr>
                      ) : (
                        requisitions.map((r) => (
                          <tr key={r.id}>
                            <td className="fw-bold text-primary">{r.requisition_no}</td>
                            <td>
                              <span className="d-block fw-semibold">{r.target_store_name}</span>
                              <span className="small text-muted">{r.requisition_type}</span>
                            </td>
                            <td>
                              {r.requester_name || r.requester_role_type}
                              <Badge bg="light" text="dark" className="border ms-1">
                                {r.priority}
                              </Badge>
                            </td>
                            <td className="small">
                              {(r.items || [])
                                .map((ri) => `${ri.item_name} (${Number(ri.requested_qty)})`)
                                .join(', ')}
                            </td>
                            <td>
                              <Badge
                                bg={
                                  r.req_status === 'APPROVED' || r.req_status === 'FULFILLED'
                                    ? 'success'
                                    : r.req_status === 'REJECTED'
                                    ? 'danger'
                                    : 'warning'
                                }
                                text={
                                  r.req_status !== 'APPROVED' &&
                                  r.req_status !== 'FULFILLED' &&
                                  r.req_status !== 'REJECTED'
                                    ? 'dark'
                                    : undefined
                                }
                              >
                                {r.req_status}
                              </Badge>
                            </td>
                            <td className="text-end">
                              {r.req_status === 'PENDING' && (
                                <ButtonGroup size="sm">
                                  <Button
                                    type="button"
                                    variant="outline-success"
                                    onClick={async () => {
                                      await reviewInventoryRequisitionApi(r.id, {
                                        action: 'APPROVE',
                                      });
                                      toast.success('Requisition approved.');
                                      loadData();
                                    }}
                                  >
                                    Approve
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline-danger"
                                    onClick={async () => {
                                      await reviewInventoryRequisitionApi(r.id, {
                                        action: 'REJECT',
                                      });
                                      toast.info('Requisition rejected.');
                                      loadData();
                                    }}
                                  >
                                    Reject
                                  </Button>
                                </ButtonGroup>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 2: PURCHASE ORDERS */}
        <Tab
          eventKey="po"
          title={
            <>
              <i className="ti ti-shopping-cart me-1"></i>
              2. Purchase Orders ({purchaseOrders.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={5}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Create Purchase Order (PO)
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handleCreatePo}>
                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="poSupplier">
                          <Form.Label className="small fw-semibold">
                            Supplier <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="poSupplier"
                            size="sm"
                            options={supplierOptions}
                            value={findOption(supplierOptions, poForm.supplier_id)}
                            onChange={(opt) =>
                              setPoForm({ ...poForm, supplier_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Supplier"
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="poReceivingStore">
                          <Form.Label className="small fw-semibold">
                            Receiving Store <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="poReceivingStore"
                            size="sm"
                            options={storeOptions}
                            value={findOption(storeOptions, poForm.receiving_store_id)}
                            onChange={(opt) =>
                              setPoForm({ ...poForm, receiving_store_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Store"
                            required
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Row className="g-2 mb-3">
                      <Col xs={6}>
                        <Form.Group controlId="poOrderDate">
                          <Form.Label className="small fw-semibold">Order Date</Form.Label>
                          <Form.Control
                            type="date"
                            size="sm"
                            value={poForm.order_date}
                            onChange={(e) => setPoForm({ ...poForm, order_date: e.target.value })}
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="poFreightCharges">
                          <Form.Label className="small fw-semibold">
                            Freight Charges (₹)
                          </Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            step="0.01"
                            value={poForm.freight_charges}
                            onChange={(e) =>
                              setPoForm({ ...poForm, freight_charges: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <div className="border-top pt-2 mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-bold">PO Line Items</span>
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={() =>
                            setPoForm({
                              ...poForm,
                              items: [
                                ...poForm.items,
                                {
                                  item_id: '',
                                  ordered_qty: 1,
                                  unit_price: 0,
                                  discount_pct: 0,
                                  tax_pct: 0,
                                },
                              ],
                            })
                          }
                        >
                          + Add Line
                        </Button>
                      </div>
                      {poForm.items.map((row, idx) => (
                        <Row className="g-1 mb-2 align-items-center" key={idx}>
                          <Col xs={6}>
                            <AppSelect
                              size="sm"
                              options={itemOptions}
                              value={findOption(itemOptions, row.item_id)}
                              onChange={(opt) => {
                                const val = opt ? opt.value : '';
                                const selected = items.find((it) => Number(it.id) === Number(val));
                                const next = [...poForm.items];
                                next[idx] = {
                                  ...next[idx],
                                  item_id: val,
                                  ...(selected
                                    ? {
                                        unit_price: selected.standard_purchase_price || 0,
                                        tax_pct: selected.tax_rate_pct || 0,
                                      }
                                    : {}),
                                };
                                setPoForm({ ...poForm, items: next });
                              }}
                              placeholder="Select Item"
                              required
                            />
                          </Col>
                          <Col xs={3}>
                            <Form.Control
                              type="number"
                              size="sm"
                              min="1"
                              placeholder="Qty"
                              value={row.ordered_qty}
                              onChange={(e) => {
                                const next = [...poForm.items];
                                next[idx] = { ...next[idx], ordered_qty: e.target.value };
                                setPoForm({ ...poForm, items: next });
                              }}
                              required
                            />
                          </Col>
                          <Col xs={3}>
                            <Form.Control
                              type="number"
                              size="sm"
                              step="0.01"
                              placeholder="Price"
                              value={row.unit_price}
                              onChange={(e) => {
                                const next = [...poForm.items];
                                next[idx] = { ...next[idx], unit_price: e.target.value };
                                setPoForm({ ...poForm, items: next });
                              }}
                              required
                            />
                          </Col>
                        </Row>
                      ))}
                    </div>

                    <Button type="submit" variant="primary" size="sm" className="w-100 mt-2">
                      Create Purchase Order
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={7}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Purchase Orders
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>PO Number</th>
                        <th>Supplier / Store</th>
                        <th>Items</th>
                        <th className="text-end">Grand Total</th>
                        <th>Status</th>
                        <th className="text-end">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchaseOrders.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="text-center py-4 text-muted">
                            No purchase orders found.
                          </td>
                        </tr>
                      ) : (
                        purchaseOrders.map((po) => (
                          <tr key={po.id}>
                            <td className="fw-bold text-primary">{po.po_number}</td>
                            <td>
                              <span className="fw-bold d-block">{po.supplier_name}</span>
                              <span className="small text-muted">{po.receiving_store_name}</span>
                            </td>
                            <td className="small">
                              {(po.items || [])
                                .map(
                                  (pi) =>
                                    `${pi.item_name} (${Number(pi.received_accepted_qty)}/${Number(
                                      pi.ordered_qty
                                    )})`
                                )
                                .join(', ')}
                            </td>
                            <td className="text-end fw-bold">
                              ₹{Number(po.grand_total || 0).toLocaleString('en-IN')}
                            </td>
                            <td>
                              <Badge
                                bg={
                                  po.po_status === 'FULLY_RECEIVED' || po.po_status === 'APPROVED'
                                    ? 'success'
                                    : po.po_status === 'PENDING_APPROVAL'
                                    ? 'warning'
                                    : 'info'
                                }
                                text={
                                  po.po_status !== 'FULLY_RECEIVED' && po.po_status !== 'APPROVED'
                                    ? 'dark'
                                    : undefined
                                }
                              >
                                {po.po_status}
                              </Badge>
                            </td>
                            <td className="text-end">
                              <Stack
                                direction="horizontal"
                                gap={1}
                                className="justify-content-end"
                              >
                                {po.po_status === 'PENDING_APPROVAL' && (
                                  <Button
                                    type="button"
                                    variant="outline-success"
                                    size="sm"
                                    onClick={async () => {
                                      try {
                                        await updateInventoryPurchaseOrderStatusApi(po.id, {
                                          po_status: 'APPROVED',
                                        });
                                        toast.success('PO approved.');
                                        loadData();
                                      } catch (err) {
                                        toast.error(
                                          err?.response?.data?.message || 'Approval failed.'
                                        );
                                      }
                                    }}
                                  >
                                    Approve
                                  </Button>
                                )}
                                {['APPROVED', 'SENT_TO_VENDOR', 'PARTIALLY_RECEIVED'].includes(
                                  po.po_status
                                ) && (
                                  <Button
                                    type="button"
                                    variant="primary"
                                    size="sm"
                                    onClick={() => {
                                      handleSelectPoForGrn(po.id);
                                      setActiveTab('grn');
                                    }}
                                  >
                                    Receive GRN
                                  </Button>
                                )}
                              </Stack>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 3: GOODS RECEIPT NOTE (GRN) */}
        <Tab
          eventKey="grn"
          title={
            <>
              <i className="ti ti-truck-delivery me-1"></i>
              3. Goods Receipt / GRN ({grns.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={5}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Post Goods Receipt Note (GRN)
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handlePostGrn}>
                    <Form.Group className="mb-2" controlId="grnPoId">
                      <Form.Label className="small fw-semibold">
                        Link Purchase Order (Optional)
                      </Form.Label>
                      <AppSelect
                        id="grnPoId"
                        size="sm"
                        options={openPoOptions}
                        value={findOption(openPoOptions, grnForm.po_id)}
                        onChange={(opt) => handleSelectPoForGrn(opt ? opt.value : '')}
                        placeholder="Direct GRN (Without PO)"
                        isClearable
                      />
                    </Form.Group>

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="grnSupplier">
                          <Form.Label className="small fw-semibold">
                            Supplier <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="grnSupplier"
                            size="sm"
                            options={supplierOptions}
                            value={findOption(supplierOptions, grnForm.supplier_id)}
                            onChange={(opt) =>
                              setGrnForm({ ...grnForm, supplier_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Supplier"
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="grnStore">
                          <Form.Label className="small fw-semibold">
                            Receiving Store <span className="text-danger">*</span>
                          </Form.Label>
                          <AppSelect
                            id="grnStore"
                            size="sm"
                            options={storeOptions}
                            value={findOption(storeOptions, grnForm.store_id)}
                            onChange={(opt) =>
                              setGrnForm({ ...grnForm, store_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Store"
                            required
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Row className="g-2 mb-3">
                      <Col xs={6}>
                        <Form.Group controlId="grnVendorInvoice">
                          <Form.Label className="small fw-semibold">Vendor Invoice No</Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={grnForm.vendor_invoice_no}
                            onChange={(e) =>
                              setGrnForm({ ...grnForm, vendor_invoice_no: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="grnPaymentStatus">
                          <Form.Label className="small fw-semibold">Payment Status</Form.Label>
                          <Form.Select
                            size="sm"
                            value={grnForm.payment_status}
                            onChange={(e) =>
                              setGrnForm({ ...grnForm, payment_status: e.target.value })
                            }
                          >
                            {(dbOptions.paymentStatuses || []).map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </Form.Select>
                        </Form.Group>
                      </Col>
                    </Row>

                    <div className="border-top pt-2 mb-2">
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <span className="small fw-bold">
                          Received Items (Accepted / Rejected / Cost)
                        </span>
                        <Button
                          type="button"
                          variant="outline-primary"
                          size="sm"
                          onClick={() =>
                            setGrnForm({
                              ...grnForm,
                              items: [
                                ...grnForm.items,
                                {
                                  po_item_id: '',
                                  item_id: '',
                                  challan_qty: 1,
                                  accepted_qty: 1,
                                  rejected_qty: 0,
                                  landed_unit_cost: 0,
                                  batch_no: '',
                                  expiry_date: '',
                                },
                              ],
                            })
                          }
                        >
                          + Add Line
                        </Button>
                      </div>
                      {grnForm.items.map((row, idx) => (
                        <div className="border rounded p-2 mb-2 bg-light" key={idx}>
                          <div className="mb-2">
                            <AppSelect
                              size="sm"
                              options={itemOptions}
                              value={findOption(itemOptions, row.item_id)}
                              onChange={(opt) => {
                                const val = opt ? opt.value : '';
                                const sel = items.find((it) => Number(it.id) === Number(val));
                                const next = [...grnForm.items];
                                next[idx] = {
                                  ...next[idx],
                                  item_id: val,
                                  ...(sel
                                    ? { landed_unit_cost: sel.standard_purchase_price || 0 }
                                    : {}),
                                };
                                setGrnForm({ ...grnForm, items: next });
                              }}
                              placeholder="Select Item"
                              required
                            />
                          </div>
                          <Row className="g-1">
                            <Col xs={4}>
                              <Form.Label
                                className="small text-muted mb-1"
                                style={{ fontSize: '0.7rem' }}
                              >
                                Accepted Qty
                              </Form.Label>
                              <Form.Control
                                type="number"
                                size="sm"
                                min="0"
                                step="0.01"
                                value={row.accepted_qty}
                                onChange={(e) => {
                                  const next = [...grnForm.items];
                                  next[idx] = { ...next[idx], accepted_qty: e.target.value };
                                  setGrnForm({ ...grnForm, items: next });
                                }}
                                required
                              />
                            </Col>
                            <Col xs={4}>
                              <Form.Label
                                className="small text-muted mb-1"
                                style={{ fontSize: '0.7rem' }}
                              >
                                Rejected Qty
                              </Form.Label>
                              <Form.Control
                                type="number"
                                size="sm"
                                min="0"
                                step="0.01"
                                value={row.rejected_qty}
                                onChange={(e) => {
                                  const next = [...grnForm.items];
                                  next[idx] = { ...next[idx], rejected_qty: e.target.value };
                                  setGrnForm({ ...grnForm, items: next });
                                }}
                              />
                            </Col>
                            <Col xs={4}>
                              <Form.Label
                                className="small text-muted mb-1"
                                style={{ fontSize: '0.7rem' }}
                              >
                                Unit Cost (₹)
                              </Form.Label>
                              <Form.Control
                                type="number"
                                size="sm"
                                min="0"
                                step="0.01"
                                value={row.landed_unit_cost}
                                onChange={(e) => {
                                  const next = [...grnForm.items];
                                  next[idx] = { ...next[idx], landed_unit_cost: e.target.value };
                                  setGrnForm({ ...grnForm, items: next });
                                }}
                                required
                              />
                            </Col>
                          </Row>
                        </div>
                      ))}
                    </div>

                    <Button type="submit" variant="success" size="sm" className="w-100 mt-2">
                      Post GRN &amp; Update Stock Ledger
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={7}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Posted Goods Receipt Notes (GRN)
                  </Card.Title>
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>GRN No</th>
                        <th>Supplier / Store</th>
                        <th>PO / Invoice</th>
                        <th>Accepted Items</th>
                        <th className="text-end">Accepted Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {grns.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="text-center py-4 text-muted">
                            No GRN receipts posted yet.
                          </td>
                        </tr>
                      ) : (
                        grns.map((g) => (
                          <tr key={g.id}>
                            <td className="fw-bold text-success">{g.grn_number}</td>
                            <td>
                              <span className="fw-bold d-block">{g.supplier_name}</span>
                              <span className="small text-muted">{g.store_name}</span>
                            </td>
                            <td className="small">
                              {g.po_number ? `PO: ${g.po_number}` : 'Direct'}
                              {g.vendor_invoice_no ? ` • Inv: ${g.vendor_invoice_no}` : ''}
                            </td>
                            <td className="small">
                              {(g.items || [])
                                .map((gi) => `${gi.item_name} (+${Number(gi.accepted_qty)})`)
                                .join(', ')}
                            </td>
                            <td className="text-end fw-bold text-dark">
                              ₹{Number(g.total_accepted_value || 0).toLocaleString('en-IN')}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>
      </Tabs>
    </div>
  );
};

export default InventoryProcurement;
