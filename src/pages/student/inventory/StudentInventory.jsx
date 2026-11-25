import React, { useState, useEffect, useCallback } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  fetchStudentInventoryKitsApi,
  fetchParentChildInventoryKitsApi,
} from '../../../api/studentInventory.api';

const StudentInventory = () => {
  const location = useLocation();
  const isParentPortal = location.pathname.startsWith('/parent');
  const { activeChild } = useSelector((state) => state.parentAuth || {});

  const [data, setData] = useState({
    issues: [],
    applicableKits: [],
    noDues: null,
  });
  const [loading, setLoading] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = isParentPortal
        ? await fetchParentChildInventoryKitsApi(activeChild?.id)
        : await fetchStudentInventoryKitsApi();
      if (res?.data) {
        setData({
          issues: Array.isArray(res.data.issues) ? res.data.issues : [],
          applicableKits: Array.isArray(res.data.applicableKits) ? res.data.applicableKits : [],
          noDues: res.data.noDues || null,
        });
      }
    } catch (err) {
      console.error('Failed to load student inventory kits:', err);
    } finally {
      setLoading(false);
    }
  }, [isParentPortal, activeChild?.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="content">
      <div className="d-md-flex d-block align-items-center justify-content-between mb-4">
        <div>
          <h3 className="page-title mb-1 fw-bold">Academic Kits, Issued Items &amp; No-Dues Status</h3>
          <p className="text-muted small mb-0">
            View distributed textbooks, uniform kits, library/lab assets, and linked fee invoices
          </p>
        </div>
        {data.noDues && (
          <span
            className={`badge ${
              data.noDues.isCleared ? 'bg-success' : 'bg-danger'
            } fs-12 px-3 py-2`}
          >
            {data.noDues.isCleared
              ? 'Inventory No-Dues: CLEARED'
              : `Pending Returns: ${data.noDues.unreturnedAssetsCount} • Unpaid Kit Invoices: ${data.noDues.unpaidInventoryInvoicesCount}`}
          </span>
        )}
      </div>

      <div className="row g-3">
        <div className="col-lg-8">
          <div className="card border-0 shadow-sm">
            <div className="card-header bg-white d-flex justify-content-between align-items-center">
              <h5 className="card-title mb-0 fw-bold">Issued Kits &amp; Store Items</h5>
              <Link
                to={isParentPortal ? '/parent/fees' : '/student/fees'}
                className="btn btn-sm btn-outline-primary"
              >
                Go to Fee Invoices &rarr;
              </Link>
            </div>
            <div className="card-body p-0">
              <table className="table table-hover align-middle mb-0">
                <thead className="table-light">
                  <tr className="small text-muted">
                    <th>Issue Voucher</th>
                    <th>Store</th>
                    <th>Items / Academic Kit</th>
                    <th>Fee Invoice</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.issues.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="text-center py-4 text-muted">
                        {loading ? 'Loading issued items...' : 'No kits or store items issued yet.'}
                      </td>
                    </tr>
                  ) : (
                    data.issues.map((iss) => (
                      <tr key={iss.id}>
                        <td className="fw-bold text-primary">{iss.issue_number}</td>
                        <td>{iss.store_name}</td>
                        <td className="small">
                          {iss.bundle_name && (
                            <span className="badge bg-info-transparent text-info d-inline-block mb-1">
                              Kit: {iss.bundle_name}
                            </span>
                          )}
                          <div>
                            {(iss.items || [])
                              .map((ii) => `${ii.item_name} × ${Number(ii.issued_qty)}`)
                              .join(', ')}
                          </div>
                        </td>
                        <td>
                          {iss.fee_invoice_no ? (
                            <div>
                              <span className="fw-bold text-dark d-block small">
                                {iss.fee_invoice_no}
                              </span>
                              <span className="small text-muted">
                                ₹{Number(iss.total_billable_amount || 0).toLocaleString('en-IN')} ({iss.fee_invoice_status})
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted small">No Charge</span>
                          )}
                        </td>
                        <td>
                          <span className="badge bg-primary">{iss.issue_status}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="card border-0 shadow-sm">
            <div className="card-header bg-white">
              <h5 className="card-title mb-0 fw-bold">Applicable Class Kit Bundles</h5>
            </div>
            <div className="card-body">
              {data.applicableKits.length === 0 ? (
                <p className="text-muted small mb-0">
                  No class kit bundles configured for your class yet.
                </p>
              ) : (
                data.applicableKits.map((k) => (
                  <div className="border rounded p-3 mb-2 bg-light" key={k.id}>
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="fw-bold text-dark">{k.bundle_name}</span>
                      <span className="badge bg-primary">
                        ₹{Number(k.bundle_selling_price || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <span className="small text-muted d-block">
                      {(k.items || [])
                        .map((ki) => `${ki.item_name} (${Number(ki.quantity)})`)
                        .join(', ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentInventory;
