import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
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
  fetchInventoryStoresApi,
  fetchInventoryItemsApi,
  fetchInventoryOptionsApi,
  createInventoryRequisitionApi,
} from '../../../../api/adminInventory.api';
import {
  unwrapListResponse,
  findSelectOption,
  getApiErrorMessage,
} from '../../../../utils/inventoryHelpers';

const createEmptyLine = () => ({
  item_id: '',
  requested_qty: '1',
  remarks: '',
});

const InventoryRequisitionForm = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [dbOptions, setDbOptions] = useState({
    requisitionTypes: [],
    priorities: [],
  });

  const [form, setForm] = useState({
    requisition_type: 'PURCHASE_PROCUREMENT',
    target_store_id: '',
    priority: 'NORMAL',
    required_by_date: '',
    remarks: '',
    items: [createEmptyLine()],
  });

  useEffect(() => {
    let active = true;

    const loadDropdowns = async () => {
      try {
        setLoading(true);
        const [stRes, itRes, optRes] = await Promise.all([
          fetchInventoryStoresApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryItemsApi({ limit: 500, status: 1 }).catch(() => ({ data: [] })),
          fetchInventoryOptionsApi().catch(() => ({ data: null })),
        ]);
        if (!active) return;

        setStores(unwrapListResponse(stRes));
        setItems(unwrapListResponse(itRes));
        if (optRes?.data) {
          setDbOptions(optRes.data);
        }
      } catch (err) {
        if (active) {
          toast.error(getApiErrorMessage(err, 'Failed to load requisition form options.'));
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

  const storeOptions = useMemo(
    () => stores.map((s) => ({ value: String(s.id), label: s.store_name })),
    [stores]
  );

  const itemOptions = useMemo(
    () => items.map((it) => ({ value: String(it.id), label: `${it.item_name} (${it.sku_code})` })),
    [items]
  );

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
      await createInventoryRequisitionApi(payload);
      toast.success('Requisition submitted successfully.');
      navigate('/admin/inventory/requisitions');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to submit requisition.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-1 fw-bold">Create Requisition</h3>
          <p className="text-muted small mb-0">
            Raise a new purchase or internal stock requisition for approval and procurement
          </p>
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
            <div>Loading requisition form...</div>
          </Card.Body>
        </Card>
      ) : (
        <Card className="shadow-sm">
          <Form onSubmit={handleSubmit}>
            <Card.Body>
              {/* Section 1: Requisition Header */}
              <div className="mb-4">
                <h5 className="fw-bold border-bottom pb-2 mb-3">
                  Requisition Details
                </h5>
                <Row className="g-3">
                  <Col md={3}>
                    <Form.Group controlId="reqType">
                      <Form.Label className="fw-semibold">
                        Requisition Type <span className="text-danger">*</span>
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
                      />
                    </Form.Group>
                  </Col>

                  <Col md={4}>
                    <Form.Group controlId="reqTargetStore">
                      <Form.Label className="fw-semibold">
                        Target Store <span className="text-danger">*</span>
                      </Form.Label>
                      <AppSelect
                        id="reqTargetStore"
                        options={storeOptions}
                        value={findSelectOption(storeOptions, form.target_store_id)}
                        onChange={(opt) =>
                          setForm({ ...form, target_store_id: opt ? opt.value : '' })
                        }
                        placeholder="Select Target Store"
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
                      />
                    </Form.Group>
                  </Col>

                  <Col xs={12}>
                    <Form.Group controlId="reqRemarks">
                      <Form.Label className="fw-semibold">Remarks</Form.Label>
                      <Form.Control
                        as="textarea"
                        rows={2}
                        placeholder="Justification, department context, or delivery instructions"
                        value={form.remarks}
                        onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                      />
                    </Form.Group>
                  </Col>
                </Row>
              </div>

              {/* Section 2: Requested Items Table */}
              <div>
                <div className="d-flex flex-wrap justify-content-between align-items-center border-bottom pb-2 mb-3 gap-2">
                  <h5 className="fw-bold mb-0">
                    Requested Items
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
                      <th style={{ width: '48px' }} className="text-center">
                        #
                      </th>
                      <th style={{ minWidth: '280px' }}>
                        Catalog Item <span className="text-danger">*</span>
                      </th>
                      <th style={{ width: '150px' }}>
                        Requested Qty <span className="text-danger">*</span>
                      </th>
                      <th style={{ minWidth: '220px' }}>Line Remarks</th>
                      <th style={{ width: '70px' }} className="text-center">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {form.items.map((row, idx) => (
                      <tr key={idx}>
                        <td className="text-center text-muted small fw-semibold">{idx + 1}</td>
                        <td>
                          <AppSelect
                            options={itemOptions}
                            value={findSelectOption(itemOptions, row.item_id)}
                            onChange={(opt) =>
                              handleRowChange(idx, { item_id: opt ? opt.value : '' })
                            }
                            placeholder="Select Catalog Item"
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
                    ))}
                  </tbody>
                </Table>
              </div>
            </Card.Body>

            <Card.Footer className="bg-white d-flex justify-content-end gap-2">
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
                Submit Requisition
              </Button>
            </Card.Footer>
          </Form>
        </Card>
      )}
    </div>
  );
};

export default InventoryRequisitionForm;
