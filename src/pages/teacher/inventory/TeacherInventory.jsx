import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'react-toastify';
import { Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import {
  fetchTeacherInventoryCatalogApi,
  fetchTeacherRequisitionsApi,
  createTeacherRequisitionApi,
  fetchTeacherCustodyApi,
} from '../../../api/teacherInventory.api';
import AppSelect from '../../../components/common/AppSelect';
import TablePaginationFooter from '../../../components/common/TablePaginationFooter';

const TeacherInventory = () => {
  const [stores, setStores] = useState([]);
  const [items, setItems] = useState([]);
  const [priorities, setPriorities] = useState([]);
  const [requisitions, setRequisitions] = useState([]);
  const [custodyData, setCustodyData] = useState({ issues: [], noDues: null });
  const [loading, setLoading] = useState(false);

  const [reqPage, setReqPage] = useState(1);
  const [reqLimit, setReqLimit] = useState(10);
  const [issuePage, setIssuePage] = useState(1);
  const [issueLimit, setIssueLimit] = useState(10);

  const [reqForm, setReqForm] = useState({
    requisition_type: 'STORE_ISSUE',
    target_store_id: '',
    priority: 'NORMAL',
    required_by_date: '',
    remarks: '',
    items: [{ item_id: '', requested_qty: 1 }],
  });

  const storeOptions = useMemo(
    () =>
      stores.map((s) => ({
        value: String(s.id),
        label: s.store_name || `Store ${s.id}`,
      })),
    [stores]
  );

  const itemOptions = useMemo(
    () =>
      items.map((it) => ({
        value: String(it.id),
        label: it.item_name || `Item ${it.id}`,
      })),
    [items]
  );

  const selectedStoreOption = useMemo(
    () =>
      storeOptions.find((opt) => String(opt.value) === String(reqForm.target_store_id)) || null,
    [storeOptions, reqForm.target_store_id]
  );

  const priorityOptions = useMemo(
    () =>
      priorities.map((opt) => ({
        value: opt.code,
        label: opt.label,
      })),
    [priorities]
  );

  const selectedPriorityOption = useMemo(
    () => priorityOptions.find((opt) => String(opt.value) === String(reqForm.priority)) || null,
    [priorityOptions, reqForm.priority]
  );

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [catRes, reqRes, custRes] = await Promise.all([
        fetchTeacherInventoryCatalogApi().catch(() => ({ data: { stores: [], items: [] } })),
        fetchTeacherRequisitionsApi().catch(() => ({ data: [] })),
        fetchTeacherCustodyApi().catch(() => ({ data: { issues: [], noDues: null } })),
      ]);

      setStores(Array.isArray(catRes?.data?.stores) ? catRes.data.stores : []);
      setItems(Array.isArray(catRes?.data?.items) ? catRes.data.items : []);
      setPriorities(Array.isArray(catRes?.data?.options?.priorities) ? catRes.data.options.priorities : []);
      setRequisitions(Array.isArray(reqRes?.data) ? reqRes.data : []);
      setCustodyData({
        issues: Array.isArray(custRes?.data?.issues) ? custRes.data.issues : [],
        noDues: custRes?.data?.noDues || null,
      });
    } catch (err) {
      toast.error('Failed to load teacher inventory portal.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmitRequisition = async (e) => {
    e.preventDefault();
    if (!reqForm.target_store_id) {
      toast.warning('Please select a Target Store.');
      return;
    }
    const cleanItems = reqForm.items.filter((i) => Number(i.item_id) > 0);
    if (cleanItems.length === 0) {
      toast.warning('Please select at least one item.');
      return;
    }
    try {
      await createTeacherRequisitionApi({ ...reqForm, items: cleanItems });
      toast.success('Requisition submitted to storekeeper.');
      setReqForm({
        requisition_type: 'STORE_ISSUE',
        target_store_id: '',
        priority: 'NORMAL',
        required_by_date: '',
        remarks: '',
        items: [{ item_id: '', requested_qty: 1 }],
      });
      loadData();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to submit requisition.');
    }
  };

  const reqTotalPages = Math.max(1, Math.ceil(requisitions.length / reqLimit));
  const paginatedRequisitions = useMemo(() => {
    const start = (reqPage - 1) * reqLimit;
    return requisitions.slice(start, start + reqLimit);
  }, [requisitions, reqPage, reqLimit]);

  const issueTotalPages = Math.max(1, Math.ceil(custodyData.issues.length / issueLimit));
  const paginatedIssues = useMemo(() => {
    const start = (issuePage - 1) * issueLimit;
    return custodyData.issues.slice(start, start + issueLimit);
  }, [custodyData.issues, issuePage, issueLimit]);

  return (
    <div className="content">
      <Row className="align-items-center justify-content-between mb-4 g-2">
        <Col md>
          <h3 className="mb-1 fw-bold">My Requisitions &amp; Asset Custody</h3>
          <p className="text-muted small mb-0">
            Request classroom/lab supplies and view serialized assets currently in your custody
          </p>
        </Col>
        {custodyData.noDues && (
          <Col md="auto">
            <Badge
              bg={custodyData.noDues.isCleared ? 'success' : 'warning'}
              text={custodyData.noDues.isCleared ? undefined : 'dark'}
              className="px-3 py-2"
            >
              {custodyData.noDues.isCleared
                ? 'No Unreturned Asset Dues'
                : `${custodyData.noDues.unreturnedAssetsCount} Active Returnable Asset(s) in Custody`}
            </Badge>
          </Col>
        )}
      </Row>

      <Row className="g-3">
        <Col lg={4}>
          <Card className="border-0 shadow-sm">
            <Card.Header className="bg-white py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Submit Store / Lab Requisition
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <Form onSubmit={handleSubmitRequisition}>
                <Form.Group className="mb-3" controlId="reqTargetStore">
                  <Form.Label className="small fw-semibold">
                    Target Store <span className="text-danger">*</span>
                  </Form.Label>
                  <AppSelect
                    id="reqTargetStore"
                    size="sm"
                    options={storeOptions}
                    value={selectedStoreOption}
                    onChange={(opt) =>
                      setReqForm({
                        ...reqForm,
                        target_store_id: opt ? String(opt.value) : '',
                      })
                    }
                    placeholder="Select Store"
                    isClearable
                  />
                </Form.Group>

                <Row className="g-2 mb-3">
                  <Col xs={6}>
                    <Form.Group controlId="reqPriority">
                      <Form.Label className="small fw-semibold">Priority</Form.Label>
                      <AppSelect
                        id="reqPriority"
                        size="sm"
                        options={priorityOptions}
                        value={selectedPriorityOption}
                        onChange={(opt) =>
                          setReqForm({
                            ...reqForm,
                            priority: opt ? opt.value : '',
                          })
                        }
                        placeholder="Select Priority"
                        isSearchable={false}
                        isClearable={false}
                      />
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

                <div className="border-top pt-3 mb-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className="small fw-bold">Items Needed</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline-primary"
                      onClick={() =>
                        setReqForm({
                          ...reqForm,
                          items: [...reqForm.items, { item_id: '', requested_qty: 1 }],
                        })
                      }
                    >
                      + Add Item
                    </Button>
                  </div>
                  {reqForm.items.map((row, idx) => {
                    const selectedItemOpt =
                      itemOptions.find((opt) => String(opt.value) === String(row.item_id)) || null;
                    return (
                      <Row className="g-2 mb-2 align-items-center" key={idx}>
                        <Col xs={8}>
                          <AppSelect
                            id={`req-item-${idx}`}
                            size="sm"
                            options={itemOptions}
                            value={selectedItemOpt}
                            onChange={(opt) => {
                              const next = [...reqForm.items];
                              next[idx] = {
                                ...next[idx],
                                item_id: opt ? String(opt.value) : '',
                              };
                              setReqForm({ ...reqForm, items: next });
                            }}
                            placeholder="Select Item"
                            isClearable
                          />
                        </Col>
                        <Col xs={4}>
                          <Form.Control
                            type="number"
                            min="1"
                            size="sm"
                            value={row.requested_qty}
                            onChange={(e) => {
                              const next = [...reqForm.items];
                              next[idx] = {
                                ...next[idx],
                                requested_qty: e.target.value,
                              };
                              setReqForm({ ...reqForm, items: next });
                            }}
                            required
                          />
                        </Col>
                      </Row>
                    );
                  })}
                </div>

                <Button type="submit" variant="primary" size="sm" className="w-100 mt-1">
                  Submit Requisition
                </Button>
              </Form>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={8}>
          <Card className="shadow-sm mb-3">
            <Card.Header className="bg-white py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                My Requisition Requests
              </Card.Title>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Voucher No</th>
                    <th>Store</th>
                    <th>Requested Items</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && requisitions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading...
                      </td>
                    </tr>
                  ) : requisitions.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-4 text-muted">
                        No requisitions submitted yet.
                      </td>
                    </tr>
                  ) : (
                    paginatedRequisitions.map((r) => (
                      <tr key={r.id}>
                        <td className="fw-bold text-primary">{r.requisition_no}</td>
                        <td>{r.target_store_name}</td>
                        <td className="small">
                          {(r.items || [])
                            .map((ri) => `${ri.item_name} × ${Number(ri.requested_qty)}`)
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
                              r.req_status === 'APPROVED' ||
                              r.req_status === 'FULFILLED' ||
                              r.req_status === 'REJECTED'
                                ? undefined
                                : 'dark'
                            }
                          >
                            {r.req_status}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
            {requisitions.length > 0 && (
              <TablePaginationFooter
                page={reqPage}
                limit={reqLimit}
                total={requisitions.length}
                totalPages={reqTotalPages}
                onPageChange={setReqPage}
                onLimitChange={(nextLimit) => {
                  setReqLimit(nextLimit);
                  setReqPage(1);
                }}
                itemLabel="requisitions"
                loading={loading}
              />
            )}
          </Card>

          <Card className="shadow-sm">
            <Card.Header className="bg-white py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Items &amp; Assets Issued to Me
              </Card.Title>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Issue No</th>
                    <th>Store</th>
                    <th>Issued Items / Asset Tags</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && custodyData.issues.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-4 text-muted">
                        <Spinner animation="border" size="sm" className="me-2" />
                        Loading...
                      </td>
                    </tr>
                  ) : custodyData.issues.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="text-center py-4 text-muted">
                        No items or fixed assets issued to you yet.
                      </td>
                    </tr>
                  ) : (
                    paginatedIssues.map((iss) => (
                      <tr key={iss.id}>
                        <td className="fw-bold text-primary">{iss.issue_number}</td>
                        <td>{iss.store_name}</td>
                        <td className="small">
                          {(iss.items || [])
                            .map(
                              (ii) =>
                                `${ii.item_name} (${Number(ii.issued_qty)})${
                                  ii.asset_tag_code ? ` [${ii.asset_tag_code}]` : ''
                                }`
                            )
                            .join(', ')}
                        </td>
                        <td>
                          <Badge bg="primary">{iss.issue_status}</Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
            {custodyData.issues.length > 0 && (
              <TablePaginationFooter
                page={issuePage}
                limit={issueLimit}
                total={custodyData.issues.length}
                totalPages={issueTotalPages}
                onPageChange={setIssuePage}
                onLimitChange={(nextLimit) => {
                  setIssueLimit(nextLimit);
                  setIssuePage(1);
                }}
                itemLabel="issues"
                loading={loading}
              />
            )}
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default TeacherInventory;
