import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Badge, Button, Card, Col, Row, Spinner, Table } from 'react-bootstrap';
import { toast } from 'react-toastify';
import { fetchParentChildInventoryKitsApi } from '../../api/parentInventory.api';

const ParentInventory = () => {
  const { activeChild } = useSelector((state) => state.parentAuth || {});
  const activeChildId = activeChild?.id;

  const [data, setData] = useState({
    issues: [],
    applicableKits: [],
    noDues: null,
  });
  const [loading, setLoading] = useState(true);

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

  return (
    <div className="content">
      {/* Page Header */}
      <div className="d-md-flex d-block align-items-center justify-content-between mb-3 gap-2">
        <div>
          <h3 className="page-title mb-1 fw-bold">
            Academic Kits, Issued Items &amp; No-Dues Status
          </h3>
          <p className="text-muted small mb-0">
            View distributed textbooks, uniform kits, library/lab assets, and linked fee invoices for your child.
          </p>
        </div>
        <div className="d-flex align-items-center gap-2 mt-2 mt-md-0 flex-wrap">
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
        </div>
      </div>

      <Row className="g-3">
        <Col lg={8}>
          <Card className="border-0 shadow-sm mb-0 h-100">
            <Card.Header className="bg-white border-bottom py-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
              <h5 className="card-title mb-0 fw-bold">Issued Kits &amp; Store Items</h5>
              <Link to="/parent/fees" className="btn btn-sm btn-outline-primary">
                Go to Fee Invoices <i className="ti ti-arrow-right ms-1"></i>
              </Link>
            </Card.Header>
            <Card.Body className="p-0">
              <div className="table-responsive">
                <Table hover className="align-middle mb-0">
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
                    ) : data.issues.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="text-center py-5 text-muted">
                          No kits or store items issued yet.
                        </td>
                      </tr>
                    ) : (
                      data.issues.map((iss, idx) => {
                        const cellClass = idx === data.issues.length - 1 ? 'border-bottom-0' : '';
                        return (
                          <tr key={iss.id}>
                            <td className={`fw-semibold text-primary ${cellClass}`}>
                              {iss.issue_number || '-'}
                            </td>
                            <td className={`small text-dark ${cellClass}`}>{iss.store_name || '-'}</td>
                            <td className={`small ${cellClass}`}>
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
                            <td className={cellClass}>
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
                            <td className={cellClass}>
                              <Badge
                                bg="primary-subtle"
                                text="primary-emphasis"
                                className="border border-primary-subtle"
                              >
                                {iss.issue_status || 'Issued'}
                              </Badge>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </Table>
              </div>
            </Card.Body>
          </Card>
        </Col>

        <Col lg={4}>
          <Card className="border-0 shadow-sm mb-0 h-100">
            <Card.Header className="bg-white border-bottom py-3">
              <h5 className="card-title mb-0 fw-bold">Applicable Class Kit Bundles</h5>
            </Card.Header>
            <Card.Body>
              {data.applicableKits.length === 0 ? (
                <p className="text-muted small mb-0">
                  No class kit bundles configured for this class yet.
                </p>
              ) : (
                <div className="d-flex flex-column gap-2">
                  {data.applicableKits.map((k) => (
                    <div className="border rounded p-3 bg-white" key={k.id}>
                      <div className="d-flex justify-content-between align-items-center mb-1 gap-2">
                        <span className="fw-semibold text-dark">{k.bundle_name}</span>
                        <Badge
                          bg="primary-subtle"
                          text="primary-emphasis"
                          className="border border-primary-subtle"
                        >
                          ₹{Number(k.bundle_selling_price || 0).toLocaleString('en-IN')}
                        </Badge>
                      </div>
                      <span className="small text-muted d-block">
                        {(k.items || [])
                          .map((ki) => `${ki.item_name} (${Number(ki.quantity)})`)
                          .join(', ') || '-'}
                      </span>
                    </div>
                  ))}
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
