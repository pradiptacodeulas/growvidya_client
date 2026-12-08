import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Alert,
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
  createInventoryAuditApi,
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
} from '../../../../api/adminInventory.api';
import {
  findSelectOption,
  getApiErrorMessage,
  unwrapListResponse,
} from '../../../../utils/inventoryHelpers';

const createEmptyLine = () => ({
  item_id: '',
  physical_counted_qty: 0,
  variance_reason: '',
});

const InventoryAuditForm = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [specifyCustomItems, setSpecifyCustomItems] = useState(false);

  const [form, setForm] = useState({
    store_id: '',
    audit_date: new Date().toISOString().slice(0, 10),
    remarks: '',
    items: [createEmptyLine()],
  });

  const loadReferenceData = useCallback(async () => {
    try {
      setLoading(true);
      const [stRes, itRes] = await Promise.all([
        fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
        fetchInventoryItemsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
      ]);

      setStores(unwrapListResponse(stRes));
      setItems(unwrapListResponse(itRes));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to load stores and catalog items.'));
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

    if (!form.store_id) {
      toast.warning('Please select a Store to Audit.');
      return;
    }
    if (!form.audit_date) {
      toast.warning('Please select an Audit Date.');
      return;
    }

    let payloadItems = [];
    if (specifyCustomItems) {
      payloadItems = form.items
        .filter((i) => Number(i.item_id) > 0)
        .map((i) => ({
          item_id: i.item_id,
          physical_counted_qty: Number(i.physical_counted_qty || 0),
          variance_reason: i.variance_reason || '',
        }));

      if (payloadItems.length === 0) {
        toast.warning(
          'Please select at least one catalog item or switch back to full-store snapshot mode.'
        );
        return;
      }
    }

    try {
      setSaving(true);
      await createInventoryAuditApi({
        store_id: form.store_id,
        audit_date: form.audit_date,
        remarks: form.remarks,
        items: payloadItems,
      });
      toast.success(
        specifyCustomItems
          ? 'Physical stock audit recorded.'
          : 'Full-store stock audit snapshot created.'
      );
      navigate('/admin/inventory/audits');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to initiate physical stock audit.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Initiate Physical Stock Audit</h3>
          <p className="text-muted small mb-0">
            Snapshot an entire store&apos;s stock balances automatically or record specific
            physical counts for variance reconciliation.
          </p>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/audits')}
          >
            Back to Audits
          </Button>
        </Col>
      </Row>

      {loading ? (
        <Card className="shadow-sm">
          <Card.Body className="py-5 text-center text-muted">
            <Spinner animation="border" size="sm" className="me-2" />
            Loading stores &amp; catalog items...
          </Card.Body>
        </Card>
      ) : (
        <Form onSubmit={handleSubmit}>
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Audit Scope &amp; Details
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={6}>
                  <Form.Group controlId="auditStore">
                    <Form.Label className="fw-semibold">
                      Store to Audit <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="auditStore"
                      options={storeOptions}
                      value={findSelectOption(storeOptions, form.store_id)}
                      onChange={(opt) =>
                        setForm((prev) => ({ ...prev, store_id: opt ? opt.value : '' }))
                      }
                      placeholder="Select Store to Audit"
                    />
                  </Form.Group>
                </Col>

                <Col md={6}>
                  <Form.Group controlId="auditDate">
                    <Form.Label className="fw-semibold">
                      Audit Date <span className="text-danger">*</span>
                    </Form.Label>
                    <Form.Control
                      type="date"
                      value={form.audit_date}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, audit_date: e.target.value }))
                      }
                      required
                    />
                  </Form.Group>
                </Col>

                <Col xs={12}>
                  <Form.Group controlId="auditRemarks">
                    <Form.Label className="fw-semibold">Remarks</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      placeholder="Audit cycle notes, assigned auditor, or verification instructions..."
                      value={form.remarks}
                      onChange={(e) =>
                        setForm((prev) => ({ ...prev, remarks: e.target.value }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xs={12}>
                  <Form.Check
                    type="checkbox"
                    id="auditCustomMode"
                    checked={specifyCustomItems}
                    onChange={(e) => setSpecifyCustomItems(e.target.checked)}
                    label="Specify custom counted items instead of full-store snapshot"
                  />
                </Col>
              </Row>

              {!specifyCustomItems && (
                <Alert variant="info" className="mt-3 mb-0 small">
                  <strong>Full-Store Snapshot Mode:</strong> Submitting will automatically capture
                  the current system stock snapshot of all items held in the selected store for
                  blind verification and variance reconciliation.
                </Alert>
              )}
            </Card.Body>
          </Card>

          {specifyCustomItems && (
            <Card className="shadow-sm mb-3">
              <Card.Header className="bg-white d-flex justify-content-between align-items-center flex-wrap gap-2">
                <div>
                  <Card.Title as="h5" className="mb-0 fw-bold">
                    Custom Counted Items
                  </Card.Title>
                  <span className="small text-muted">
                    Enter physical quantities verified on shelf and optional variance reasons.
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
                      <th style={{ minWidth: '280px' }}>
                        Catalog Item <span className="text-danger">*</span>
                      </th>
                      <th style={{ width: '190px' }}>
                        Physical Counted Qty <span className="text-danger">*</span>
                      </th>
                      <th style={{ minWidth: '220px' }}>Variance Reason</th>
                      <th className="text-center" style={{ width: '64px' }}>
                        &nbsp;
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.items.map((row, idx) => (
                      <tr key={idx}>
                        <td>
                          <AppSelect
                            options={itemOptions}
                            value={findSelectOption(itemOptions, row.item_id)}
                            onChange={(opt) =>
                              handleUpdateLine(idx, { item_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Catalog Item"
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.physical_counted_qty}
                            onChange={(e) =>
                              handleUpdateLine(idx, {
                                physical_counted_qty: e.target.value,
                              })
                            }
                            required
                          />
                        </td>
                        <td>
                          <Form.Control
                            type="text"
                            placeholder="e.g. Damaged, Pilferage, Excess found"
                            value={row.variance_reason}
                            onChange={(e) =>
                              handleUpdateLine(idx, { variance_reason: e.target.value })
                            }
                          />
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
                    ))}
                  </tbody>
                </Table>
              </Card.Body>
            </Card>
          )}

          <Card className="shadow-sm">
            <Card.Body className="d-flex justify-content-end">
              <Stack direction="horizontal" gap={2}>
                <Button
                  type="button"
                  variant="outline-secondary"
                  disabled={saving}
                  onClick={() => navigate('/admin/inventory/audits')}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Submitting Audit...
                    </>
                  ) : (
                    <>
                      {specifyCustomItems
                        ? 'Submit Physical Audit'
                        : 'Initiate Full-Store Audit Snapshot'}
                    </>
                  )}
                </Button>
              </Stack>
            </Card.Body>
          </Card>
        </Form>
      )}
    </div>
  );
};

export default InventoryAuditForm;
