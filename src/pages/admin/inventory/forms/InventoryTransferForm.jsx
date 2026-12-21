import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from '../../../../utils/toast';
import {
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
  createInventoryTransferApi,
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
  requested_qty: 1,
});

const InventoryTransferForm = () => {
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);

  const [form, setForm] = useState({
    from_store_id: '',
    to_store_id: '',
    transit_vehicle_ref: '',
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

  const selectedFromStore = useMemo(
    () => stores.find((s) => String(s.id) === String(form.from_store_id)) || null,
    [stores, form.from_store_id]
  );

  const sourceStoreOptions = useMemo(
    () =>
      stores.map((s) => ({
        value: String(s.id),
        label: `${s.store_name} (${s.branch_name || 'Main'})`,
      })),
    [stores]
  );

  const destinationStoreOptions = useMemo(
    () =>
      stores
        .filter((s) => {
          if (String(s.id) === String(form.from_store_id)) return false;
          if (selectedFromStore && Number(s.branch_id) !== Number(selectedFromStore.branch_id)) {
            return false;
          }
          return true;
        })
        .map((s) => ({
          value: String(s.id),
          label: `${s.store_name} (${s.branch_name || 'Main'})`,
        })),
    [stores, form.from_store_id, selectedFromStore]
  );

  const itemOptions = useMemo(
    () =>
      items
        .filter((it) => !selectedFromStore || Number(it.branch_id) === Number(selectedFromStore.branch_id))
        .map((it) => ({
          value: String(it.id),
          label: `${it.item_name} (${it.sku_code})`,
        })),
    [items, selectedFromStore]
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

    if (!form.from_store_id) {
      toast.warning('Please select a Source Store.');
      return;
    }
    if (!form.to_store_id) {
      toast.warning('Please select a Destination Store.');
      return;
    }
    if (String(form.from_store_id) === String(form.to_store_id)) {
      toast.warning('Source Store and Destination Store must be different.');
      return;
    }

    const cleanItems = form.items
      .filter((i) => Number(i.item_id) > 0 && Number(i.requested_qty) > 0)
      .map((i) => ({
        item_id: i.item_id,
        requested_qty: Number(i.requested_qty || 0),
      }));

    if (cleanItems.length === 0) {
      toast.warning('Please add at least one transfer item with quantity greater than 0.');
      return;
    }

    try {
      setSaving(true);
      await createInventoryTransferApi({
        ...form,
        items: cleanItems,
      });
      toast.success('Transfer created and stock reserved at source store.');
      navigate('/admin/inventory/transfers');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to create stock transfer.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col>
          <h3 className="mb-0 fw-bold">Create Store-to-Store Stock Transfer</h3>
        </Col>
        <Col xs="auto">
          <Button
            type="button"
            variant="outline-secondary"
            onClick={() => navigate('/admin/inventory/transfers')}
          >
            Back to Transfers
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
                Transfer Route &amp; Dispatch Details
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Row className="g-3">
                <Col md={4}>
                  <Form.Group controlId="transferFromStore">
                    <Form.Label className="fw-semibold">
                      Source Store (From) <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="transferFromStore"
                      options={sourceStoreOptions}
                      value={findSelectOption(sourceStoreOptions, form.from_store_id)}
                      onChange={(opt) => {
                        const nextFrom = opt ? opt.value : '';
                        const nextStoreObj = stores.find((s) => String(s.id) === String(nextFrom));
                        setForm((prev) => {
                          const prevToStoreObj = stores.find((s) => String(s.id) === String(prev.to_store_id));
                          const invalidToStore =
                            String(prev.to_store_id) === String(nextFrom) ||
                            (nextStoreObj &&
                              prevToStoreObj &&
                              Number(prevToStoreObj.branch_id) !== Number(nextStoreObj.branch_id));
                          const nextItems = nextStoreObj
                            ? prev.items.map((line) => {
                                const itObj = items.find((i) => String(i.id) === String(line.item_id));
                                if (itObj && Number(itObj.branch_id) !== Number(nextStoreObj.branch_id)) {
                                  return { ...line, item_id: '' };
                                }
                                return line;
                              })
                            : prev.items;
                          return {
                            ...prev,
                            from_store_id: nextFrom,
                            to_store_id: invalidToStore ? '' : prev.to_store_id,
                            items: nextItems,
                          };
                        });
                      }}
                      placeholder="Select Source Store"
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="transferToStore">
                    <Form.Label className="fw-semibold">
                      Destination Store (To) <span className="text-danger">*</span>
                    </Form.Label>
                    <AppSelect
                      id="transferToStore"
                      options={destinationStoreOptions}
                      value={findSelectOption(destinationStoreOptions, form.to_store_id)}
                      onChange={(opt) =>
                        setForm((prev) => ({
                          ...prev,
                          to_store_id: opt ? opt.value : '',
                        }))
                      }
                      placeholder="Select Destination Store"
                    />
                  </Form.Group>
                </Col>

                <Col md={4}>
                  <Form.Group controlId="transferVehicleRef">
                    <Form.Label className="fw-semibold">
                      Transit Vehicle / Courier Ref
                    </Form.Label>
                    <Form.Control
                      type="text"
                      placeholder="e.g. Van MH-12-AB-1234 / Challan #44"
                      value={form.transit_vehicle_ref}
                      onChange={(e) =>
                        setForm((prev) => ({
                          ...prev,
                          transit_vehicle_ref: e.target.value,
                        }))
                      }
                    />
                  </Form.Group>
                </Col>

                <Col xs={12}>
                  <Form.Group controlId="transferRemarks">
                    <Form.Label className="fw-semibold">Remarks</Form.Label>
                    <Form.Control
                      as="textarea"
                      rows={2}
                      placeholder="Reason for transfer, handling instructions, or priority notes..."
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
              <Card.Title as="h5" className="mb-0 fw-bold">
                Transfer Items
              </Card.Title>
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
                    <th style={{ minWidth: '320px' }}>
                      Catalog Item <span className="text-danger">*</span>
                    </th>
                    <th style={{ width: '180px' }}>
                      Requested Qty <span className="text-danger">*</span>
                    </th>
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
                          min="1"
                          step="0.01"
                          value={row.requested_qty}
                          onChange={(e) =>
                            handleUpdateLine(idx, { requested_qty: e.target.value })
                          }
                          required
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
            <Card.Footer className="bg-white d-flex justify-content-end">
              <Stack direction="horizontal" gap={2}>
                <Button
                  type="button"
                  variant="outline-secondary"
                  disabled={saving}
                  onClick={() => navigate('/admin/inventory/transfers')}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={saving}>
                  {saving ? (
                    <>
                      <Spinner animation="border" size="sm" className="me-2" />
                      Creating Transfer...
                    </>
                  ) : (
                    <>
                      Create &amp; Reserve Transfer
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

export default InventoryTransferForm;
