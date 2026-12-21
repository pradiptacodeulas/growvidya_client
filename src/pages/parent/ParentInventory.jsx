import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from '../../utils/toast';
import { fetchParentChildInventoryKitsApi } from '../../api/parentInventory.api';
import TablePaginationFooter from '../../components/common/TablePaginationFooter';

const ParentInventory = () => {
  const { activeChild } = useSelector((state) => state.parentAuth || {});
  const activeChildId = activeChild?.id;

  const [data, setData] = useState({
    issues: [],
    applicableKits: [],
    noDues: null,
  });
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      try {
        setLoading(true);
        const res = await fetchParentChildInventoryKitsApi(activeChildId);
        if (res?.data) {
          setData({
            issues: Array.isArray(res.data.issues) ? res.data.issues : [],
            applicableKits: Array.isArray(res.data.applicableKits) ? res.data.applicableKits : [],
            noDues: res.data.noDues || null,
          });
          setPage(1);
        }
      } catch (err) {
        if (!silent) {
          toast.error(err?.message || 'Failed to load academic kits.');
        }
      } finally {
        setLoading(false);
      }
    },
    [activeChildId]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadData({ silent: true });
    });
    return () => {
      cancelled = true;
    };
  }, [loadData]);

  const unreturnedCount = Number(data.noDues?.unreturnedAssetsCount || 0);
  const unpaidInvoicesCount = Number(data.noDues?.unpaidInventoryInvoicesCount || 0);

  const totalIssues = data.issues.length;
  const totalPages = Math.max(1, Math.ceil(totalIssues / limit));
  const safePage = Math.min(page, totalPages);
  const paginatedIssues = useMemo(
    () => data.issues.slice((safePage - 1) * limit, safePage * limit),
    [data.issues, safePage, limit]
  );

  return (
    <div className="content">
      {/* Page Header */}
      <Row className="align-items-center justify-content-between mb-3 g-2">
        <Col md>
          <h3 className="mb-1 fw-bold">
            Academic Kits, Issued Items &amp; No-Dues Status
          </h3>
          <p className="text-muted small mb-0">
            View distributed textbooks, uniform kits, library/lab assets, and linked fee invoices for your child.
          </p>
        </Col>
        <Col md="auto" className="d-flex align-items-center gap-2 flex-wrap">
          {data.noDues && (
            <Badge
              bg={data.noDues.isCleared ? 'success-subtle' : 'danger-subtle'}
              text={data.noDues.isCleared ? 'success-emphasis' : 'danger-emphasis'}
              className={`border px-3 py-2 ${
                data.noDues.isCleared ? 'border-success-subtle' : 'border-danger-subtle'
              }`}
            >
              {data.noDues.isCleared
                ? 'Inventory No-Dues: Cleared'
                : `Pending Returns: ${unreturnedCount} · Unpaid Kit Invoices: ${unpaidInvoicesCount}`}
            </Badge>
          )}
          <Button
            variant="outline-secondary"
            size="sm"
            onClick={() => loadData()}
            disabled={loading}
          >
            {loading ? (
              <Spinner animation="border" size="sm" className="me-1" />
            ) : (
              <i className="ti ti-refresh me-1"></i>
            )}
            Refresh
          </Button>
        </Col>
      </Row>

      <Row className="g-3">
        <Col lg={8}>
          <Card className="shadow-sm mb-0 h-100">
            <Card.Header className="bg-white py-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Issued Kits &amp; Store Items
              </Card.Title>
              <Link to="/parent/fees" className="btn btn-sm btn-outline-primary">
                Go to Fee Invoices <i className="ti ti-arrow-right ms-1"></i>
              </Link>
            </Card.Header>
            <Card.Body className="p-0">
              <Table striped bordered hover responsive className="align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted text-uppercase">
                    <th>Issue Voucher</th>
                    <th>Store</th>
                    <th>Items / Academic Kit</th>
                    <th>Fee Invoice</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="text-center py-5 text-muted">
                        <Spinner animation="border" size="sm" className="me-2 text-primary" />
                        Loading issued items...
                      </td>
                    </tr>
                  ) : paginatedIssues.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center py-5 text-muted">
                        No kits or store items issued yet.
                      </td>
                    </tr>
                  ) : (
                    paginatedIssues.map((iss) => (
                      <tr key={iss.id}>
                        <td className="fw-semibold text-primary">{iss.issue_number || '-'}</td>
                        <td className="small text-dark">{iss.store_name || '-'}</td>
                        <td className="small">
                          {iss.bundle_name && (
                            <Badge
                              bg="info-subtle"
                              text="info-emphasis"
                              className="border border-info-subtle d-inline-block mb-1"
                            >
                              Kit: {iss.bundle_name}
                            </Badge>
                          )}
                          <div>
                            {(iss.items || [])
                              .map((ii) => `${ii.item_name} × ${Number(ii.issued_qty)}`)
                              .join(', ') || '-'}
                          </div>
                        </td>
                        <td>
                          {iss.fee_invoice_no ? (
                            <div>
                              <span className="fw-semibold text-dark d-block small">
                                {iss.fee_invoice_no}
                              </span>
                              <span className="small text-muted">
                                ₹{Number(iss.total_billable_amount || 0).toLocaleString('en-IN')} (
                                {iss.fee_invoice_status})
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted small">No Charge</span>
                          )}
                        </td>
                        <td>
                          <Badge
                            bg="primary-subtle"
                            text="primary-emphasis"
                            className="border border-primary-subtle"
                          >
                            {iss.issue_status || 'Issued'}
                          </Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </Table>
            </Card.Body>
            <TablePaginationFooter
              page={safePage}
              limit={limit}
              total={totalIssues}
              totalPages={totalPages}
              onPageChange={setPage}
              onLimitChange={(nextLimit) => {
                setLimit(nextLimit);
                setPage(1);
              }}
              itemLabel="issues"
              loading={loading}
            />
          </Card>
        </Col>

        <Col lg={4}>
          <Card className="shadow-sm mb-0 h-100">
            <Card.Header className="bg-white py-3">
              <Card.Title as="h5" className="mb-0 fw-bold">
                Applicable Class Kit Bundles
              </Card.Title>
            </Card.Header>
            <Card.Body>
              {data.applicableKits.length === 0 ? (
                <p className="text-muted small mb-0">
                  No class kit bundles configured for this class yet.
                </p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {data.applicableKits.map((k) => {
                    const kitTotal =
                      k.allocated_total !== undefined && k.allocated_total !== null
                        ? Number(k.allocated_total || 0)
                        : (k.items || []).reduce(
                            (sum, ki) =>
                              sum +
                              Number(ki.quantity || 0) * Number(ki.unit_price_allocated || 0),
                            0
                          );
                    return (
                      <div className="border rounded p-3 bg-white" key={k.id}>
                        <div className="d-flex justify-content-between align-items-center mb-1 gap-2">
                          <span className="fw-semibold text-dark">{k.bundle_name}</span>
                          {kitTotal > 0 && (
                            <Badge
                              bg="primary-subtle"
                              text="primary-emphasis"
                              className="border border-primary-subtle"
                            >
                              ₹{kitTotal.toLocaleString('en-IN')}
                            </Badge>
                          )}
                        </div>
                        <span className="small text-muted d-block">
                          {(k.items || [])
                            .map((ki) => `${ki.item_name} (${Number(ki.quantity)})`)
                            .join(', ') || '-'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card.Body>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default ParentInventory;
