import { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'react-toastify';
import {
  Badge,
  Button,
  Card,
  Col,
  Form,
  InputGroup,
  Row,
  Spinner,
  Stack,
  Tab,
  Table,
  Tabs,
} from 'react-bootstrap';
import AppSelect from '../../../components/common/AppSelect';
import {
  fetchInventoryStockApi,
  postInventoryOpeningStockApi,
  fetchInventoryBatchesApi,
  fetchInventorySerialsApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
} from '../../../api/adminInventory.api';

const findOption = (options, value) =>
  value !== '' && value !== null && value !== undefined
    ? options.find((opt) => String(opt.value) === String(value)) || null
    : null;

const InventoryStockAndAssets = () => {
  const [activeTab, setActiveTab] = useState('balances');
  const [loading, setLoading] = useState(false);

  const [balances, setBalances] = useState([]);
  const [batches, setBatches] = useState([]);
  const [serials, setSerials] = useState([]);
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);

  const [storeFilter, setStoreFilter] = useState('');
  const [lowStockFilter, setLowStockFilter] = useState(false);
  const [search, setSearch] = useState('');

  const [openingForm, setOpeningForm] = useState({
    store_id: '',
    item_id: '',
    quantity: '',
    unit_cost: '',
    rack_bin_code: '',
    batch_no: '',
    expiry_date: '',
    warranty_expiry_date: '',
    remarks: '',
  });

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const itemOptions = useMemo(
    () => items.map((it) => ({ value: String(it.id), label: `${it.item_name} (${it.sku_code})` })),
    [items]
  );

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [balRes, batRes, serRes, stRes, itRes] = await Promise.all([
        fetchInventoryStockApi({
          storeId: storeFilter,
          lowStockOnly: lowStockFilter,
          search,
        }).catch(() => ({ data: [] })),
        fetchInventoryBatchesApi({ storeId: storeFilter }).catch(() => ({ data: [] })),
        fetchInventorySerialsApi({ storeId: storeFilter, search }).catch(() => ({ data: [] })),
        fetchInventoryStoresApi().catch(() => ({ data: [] })),
        fetchInventoryItemsApi().catch(() => ({ data: [] })),
      ]);

      setBalances(Array.isArray(balRes?.data) ? balRes.data : []);
      setBatches(Array.isArray(batRes?.data) ? batRes.data : []);
      setSerials(Array.isArray(serRes?.data) ? serRes.data : []);
      setStores(Array.isArray(stRes?.data) ? stRes.data : []);
      setItems(Array.isArray(itRes?.data) ? itRes.data : []);
    } catch (err) {
      toast.error('Failed to load stock & serialized assets.');
    } finally {
      setLoading(false);
    }
  }, [storeFilter, lowStockFilter, search]);

  useEffect(() => {
    loadData();
    const onBranchChange = () => loadData();
    window.addEventListener('branch_changed', onBranchChange);
    return () => window.removeEventListener('branch_changed', onBranchChange);
  }, [loadData]);

  const handlePostOpeningStock = async (e) => {
    e.preventDefault();
    try {
      await postInventoryOpeningStockApi(openingForm);
      toast.success('Opening stock posted to balance & immutable ledger.');
      setOpeningForm({
        store_id: '',
        item_id: '',
        quantity: '',
        unit_cost: '',
        rack_bin_code: '',
        batch_no: '',
        expiry_date: '',
        warranty_expiry_date: '',
        remarks: '',
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to post opening stock.');
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Live Stock, FEFO Batches &amp; Serialized Assets</h3>
          <p className="text-muted small mb-0">
            Real-time store stock snapshots, Weighted Average Cost valuation, expiry lots &amp; QR
            fixed asset tags
          </p>
        </Col>
        <Col xs="auto">
          <Stack direction="horizontal" gap={2} className="flex-wrap">
            <div style={{ minWidth: '210px' }}>
              <AppSelect
                id="stock-store-filter"
                size="sm"
                options={storeOptions}
                value={findOption(storeOptions, storeFilter)}
                onChange={(opt) => setStoreFilter(opt ? opt.value : '')}
                placeholder="All Campus Stores"
                isClearable
              />
            </div>
            <InputGroup size="sm" style={{ width: '230px' }}>
              <InputGroup.Text>
                <i className="ti ti-search"></i>
              </InputGroup.Text>
              <Form.Control
                type="text"
                placeholder="Search SKU / Item / Asset Tag..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </InputGroup>
            <Button variant="outline-primary" size="sm" onClick={loadData} disabled={loading}>
              {loading ? (
                <Spinner animation="border" size="sm" className="me-1" />
              ) : (
                <i className="ti ti-refresh me-1"></i>
              )}
              Refresh
            </Button>
          </Stack>
        </Col>
      </Row>

      <Tabs
        id="inventory-stock-assets-tabs"
        activeKey={activeTab}
        onSelect={(key) => key && setActiveTab(key)}
        className="mb-3"
      >
        {/* TAB 1: LIVE STOCK BALANCES + OPENING STOCK ENTRY */}
        <Tab
          eventKey="balances"
          title={
            <>
              <i className="ti ti-database me-1"></i>
              Live Stock Balances ({balances.length})
            </>
          }
        >
          <Row className="g-3">
            <Col lg={4}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Post Opening Stock
                  </Card.Title>
                </Card.Header>
                <Card.Body>
                  <Form onSubmit={handlePostOpeningStock}>
                    <Form.Group className="mb-2" controlId="openingStore">
                      <Form.Label className="small fw-semibold">
                        Target Store <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="openingStore"
                        size="sm"
                        options={storeOptions}
                        value={findOption(storeOptions, openingForm.store_id)}
                        onChange={(opt) =>
                          setOpeningForm({ ...openingForm, store_id: opt ? opt.value : '' })
                        }
                        placeholder="Select Store"
                        required
                      />
                    </Form.Group>

                    <Form.Group className="mb-2" controlId="openingItem">
                      <Form.Label className="small fw-semibold">
                        Catalog Item <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="openingItem"
                        size="sm"
                        options={itemOptions}
                        value={findOption(itemOptions, openingForm.item_id)}
                        onChange={(opt) => {
                          const val = opt ? opt.value : '';
                          const sel = items.find((i) => Number(i.id) === Number(val));
                          setOpeningForm({
                            ...openingForm,
                            item_id: val,
                            unit_cost: sel ? sel.standard_purchase_price || '' : '',
                          });
                        }}
                        placeholder="Select Item"
                        required
                      />
                    </Form.Group>

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="openingQty">
                          <Form.Label className="small fw-semibold">
                            Quantity <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            min="0.01"
                            step="0.01"
                            value={openingForm.quantity}
                            onChange={(e) =>
                              setOpeningForm({ ...openingForm, quantity: e.target.value })
                            }
                            required
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="openingUnitCost">
                          <Form.Label className="small fw-semibold">
                            Unit Cost (₹) <span className="text-danger">*</span>
                          </Form.Label>
                          <Form.Control
                            type="number"
                            size="sm"
                            min="0"
                            step="0.01"
                            value={openingForm.unit_cost}
                            onChange={(e) =>
                              setOpeningForm({ ...openingForm, unit_cost: e.target.value })
                            }
                            required
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Row className="g-2 mb-2">
                      <Col xs={6}>
                        <Form.Group controlId="openingRackBin">
                          <Form.Label className="small fw-semibold">Rack / Bin Code</Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={openingForm.rack_bin_code}
                            onChange={(e) =>
                              setOpeningForm({ ...openingForm, rack_bin_code: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="openingBatchNo">
                          <Form.Label className="small fw-semibold">Batch No (If Batch)</Form.Label>
                          <Form.Control
                            type="text"
                            size="sm"
                            value={openingForm.batch_no}
                            onChange={(e) =>
                              setOpeningForm({ ...openingForm, batch_no: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Row className="g-2 mb-3">
                      <Col xs={6}>
                        <Form.Group controlId="openingExpiryDate">
                          <Form.Label className="small fw-semibold">Expiry Date</Form.Label>
                          <Form.Control
                            type="date"
                            size="sm"
                            value={openingForm.expiry_date}
                            onChange={(e) =>
                              setOpeningForm({ ...openingForm, expiry_date: e.target.value })
                            }
                          />
                        </Form.Group>
                      </Col>
                      <Col xs={6}>
                        <Form.Group controlId="openingWarrantyExpiry">
                          <Form.Label className="small fw-semibold">Warranty Expiry</Form.Label>
                          <Form.Control
                            type="date"
                            size="sm"
                            value={openingForm.warranty_expiry_date}
                            onChange={(e) =>
                              setOpeningForm({
                                ...openingForm,
                                warranty_expiry_date: e.target.value,
                              })
                            }
                          />
                        </Form.Group>
                      </Col>
                    </Row>

                    <Button type="submit" variant="primary" size="sm" className="w-100">
                      Post Opening Stock
                    </Button>
                  </Form>
                </Card.Body>
              </Card>
            </Col>

            <Col lg={8}>
              <Card className="shadow-sm">
                <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Store-wise Live Stock Snapshot
                  </Card.Title>
                  <Form.Check
                    type="checkbox"
                    id="chkLowOnly"
                    className="mb-0"
                    checked={lowStockFilter}
                    onChange={(e) => setLowStockFilter(e.target.checked)}
                    label={
                      <span className="small fw-semibold text-danger">
                        Low-Stock Reorder Alerts Only
                      </span>
                    }
                  />
                </Card.Header>
                <Card.Body className="p-0">
                  <Table striped bordered hover responsive className="align-middle mb-0">
                    <thead className="table-light">
                      <tr className="small text-muted">
                        <th>Store / Bin</th>
                        <th>Item (SKU)</th>
                        <th className="text-end">On Hand</th>
                        <th className="text-end">Reserved</th>
                        <th className="text-end">Available</th>
                        <th className="text-end">Avg Cost (₹)</th>
                        <th className="text-end">Valuation (₹)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {balances.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="text-center py-4 text-muted">
                            {loading ? (
                              <>
                                <Spinner animation="border" size="sm" className="me-2" />
                                Loading stock...
                              </>
                            ) : (
                              'No stock balances recorded yet.'
                            )}
                          </td>
                        </tr>
                      ) : (
                        balances.map((b) => {
                          const isLow =
                            Number(b.effective_reorder_level) > 0 &&
                            Number(b.available_qty) <= Number(b.effective_reorder_level);
                          return (
                            <tr key={b.id}>
                              <td>
                                <span className="fw-semibold d-block">{b.store_name}</span>
                                {b.rack_bin_code && (
                                  <span className="small text-muted">Bin: {b.rack_bin_code}</span>
                                )}
                              </td>
                              <td>
                                <span className="fw-bold text-dark d-block">{b.item_name}</span>
                                <span className="small text-primary">{b.sku_code}</span>
                              </td>
                              <td className="text-end fw-semibold">
                                {Number(b.on_hand_qty)} {b.unit_symbol}
                              </td>
                              <td className="text-end text-warning">
                                {Number(b.reserved_qty)}
                              </td>
                              <td className="text-end">
                                <Badge bg={isLow ? 'danger' : 'success'}>
                                  {Number(b.available_qty)} {b.unit_symbol}
                                </Badge>
                              </td>
                              <td className="text-end">
                                ₹{Number(b.avg_unit_cost || 0).toLocaleString('en-IN')}
                              </td>
                              <td className="text-end fw-bold text-dark">
                                ₹{Number(b.stock_valuation || 0).toLocaleString('en-IN')}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </Table>
                </Card.Body>
              </Card>
            </Col>
          </Row>
        </Tab>

        {/* TAB 2: SERIALIZED FIXED ASSETS */}
        <Tab
          eventKey="serials"
          title={
            <>
              <i className="ti ti-qrcode me-1"></i>
              Serialized Fixed Assets ({serials.length})
            </>
          }
        >
          <Card className="shadow-sm">
            <Card.Header className="bg-white d-flex flex-wrap justify-content-between align-items-center gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Serialized Fixed Assets &amp; Custody Register
              </Card.Title>
              <Button variant="outline-dark" size="sm" onClick={() => window.print()}>
                <i className="ti ti-printer me-1"></i>Print Asset Tag Register
              </Button>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Asset Tag Code</th>
                    <th>Item Name (SKU)</th>
                    <th>Store / Campus</th>
                    <th>Condition</th>
                    <th>Lifecycle State</th>
                    <th>Active Custodian</th>
                    <th className="text-end">Acquisition Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {serials.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        No serialized fixed assets found.
                      </td>
                    </tr>
                  ) : (
                    serials.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <Badge bg="dark" className="font-monospace">
                            <i className="ti ti-qrcode me-1"></i>
                            {s.asset_tag_code}
                          </Badge>
                        </td>
                        <td>
                          <span className="fw-bold text-dark d-block">{s.item_name}</span>
                          <span className="small text-muted">{s.sku_code}</span>
                        </td>
                        <td>
                          {s.store_name}
                          <span className="d-block small text-muted">{s.branch_name}</span>
                        </td>
                        <td>
                          <Badge bg="light" text="dark" className="border">
                            {s.condition_status}
                          </Badge>
                        </td>
                        <td>
                          <Badge
                            bg={
                              s.lifecycle_state === 'IN_STORE'
                                ? 'success'
                                : s.lifecycle_state === 'ISSUED'
                                ? 'primary'
                                : 'warning'
                            }
                            text={
                              s.lifecycle_state !== 'IN_STORE' && s.lifecycle_state !== 'ISSUED'
                                ? 'dark'
                                : undefined
                            }
                          >
                            {s.lifecycle_state}
                          </Badge>
                        </td>
                        <td>
                          {s.custodian_name ? (
                            <div>
                              <span className="fw-semibold text-dark d-block">
                                {s.custodian_name}
                              </span>
                              <span className="small text-muted">
                                {s.recipient_type} ({s.issue_number})
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted small">In Store</span>
                          )}
                        </td>
                        <td className="text-end fw-bold">
                          ₹{Number(s.acquisition_cost || 0).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Tab>

        {/* TAB 3: FEFO BATCH LOTS */}
        <Tab
          eventKey="batches"
          title={
            <>
              <i className="ti ti-calendar-time me-1"></i>
              FEFO Batch Lots ({batches.length})
            </>
          }
        >
          <Card className="shadow-sm">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Batch &amp; Expiry Layers (FEFO Picking Queue)
              </Card.Title>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Batch No</th>
                    <th>Item</th>
                    <th>Store</th>
                    <th>Expiry Date</th>
                    <th className="text-end">Initial Qty</th>
                    <th className="text-end">Remaining Qty</th>
                    <th className="text-end">Batch Cost (₹)</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-4 text-muted">
                        No batch-tracked lots recorded yet.
                      </td>
                    </tr>
                  ) : (
                    batches.map((b) => (
                      <tr key={b.id}>
                        <td className="fw-bold text-primary">{b.batch_no}</td>
                        <td>
                          {b.item_name} ({b.sku_code})
                        </td>
                        <td>{b.store_name}</td>
                        <td>
                          {b.expiry_date ? (
                            <Badge
                              bg={Number(b.days_to_expiry) <= 30 ? 'danger' : 'light'}
                              text={Number(b.days_to_expiry) <= 30 ? undefined : 'dark'}
                              className={Number(b.days_to_expiry) <= 30 ? '' : 'border'}
                            >
                              {new Date(b.expiry_date).toLocaleDateString('en-GB')} (
                              {b.days_to_expiry}d)
                            </Badge>
                          ) : (
                            'No Expiry'
                          )}
                        </td>
                        <td className="text-end">{Number(b.initial_qty)}</td>
                        <td className="text-end fw-bold">{Number(b.remaining_qty)}</td>
                        <td className="text-end">
                          ₹{Number(b.batch_unit_cost || 0).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
          </Card>
        </Tab>
      </Tabs>
    </div>
  );
};

export default InventoryStockAndAssets;
