import axiosInstance from './axios.config';

// 0. Dynamic Schema Dropdown Options
export const fetchInventoryOptionsApi = async () => {
  const res = await axiosInstance.get('/admin/inventory/options');
  return res.data;
};

// 1. Settings
export const fetchInventorySettingsApi = async () => {
  const res = await axiosInstance.get('/admin/inventory/settings');
  return res.data;
};

export const updateInventorySettingsApi = async (data) => {
  const res = await axiosInstance.put('/admin/inventory/settings', data);
  return res.data;
};

// 2. Categories
export const fetchInventoryCategoriesApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/categories', { params });
  return res.data;
};

export const createInventoryCategoryApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/categories', data);
  return res.data;
};

export const updateInventoryCategoryApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/categories/${id}`, data);
  return res.data;
};

export const deleteInventoryCategoryApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/categories/${id}`);
  return res.data;
};

// 3. Units of Measure (UOM)
export const fetchInventoryUnitsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/units', { params });
  return res.data;
};

export const createInventoryUnitApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/units', data);
  return res.data;
};

export const updateInventoryUnitApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/units/${id}`, data);
  return res.data;
};

export const deleteInventoryUnitApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/units/${id}`);
  return res.data;
};

// 3b. Dynamic Campus Store Types Master
export const fetchInventoryStoreTypesApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/store-types', { params });
  return res.data;
};

export const createInventoryStoreTypeApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/store-types', data);
  return res.data;
};

export const updateInventoryStoreTypeApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/store-types/${id}`, data);
  return res.data;
};

export const deleteInventoryStoreTypeApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/store-types/${id}`);
  return res.data;
};

// 3b-ii. Dynamic Item Types Master
export const fetchInventoryItemTypesApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/item-types', { params });
  return res.data;
};

export const createInventoryItemTypeApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/item-types', data);
  return res.data;
};

export const updateInventoryItemTypeApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/item-types/${id}`, data);
  return res.data;
};

export const deleteInventoryItemTypeApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/item-types/${id}`);
  return res.data;
};

// 3c. Store Keepers Lookup (Active Staff / Admin Users)
export const fetchInventoryStoreKeepersApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/store-keepers', { params });
  return res.data;
};

// 4. Campus Stores
export const fetchInventoryStoresApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/stores', { params });
  return res.data;
};

export const createInventoryStoreApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/stores', data);
  return res.data;
};

export const updateInventoryStoreApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/stores/${id}`, data);
  return res.data;
};

export const deleteInventoryStoreApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/stores/${id}`);
  return res.data;
};

// 5. Catalog Items
export const fetchInventoryItemsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/items', { params });
  return res.data;
};

export const fetchInventoryItemByIdApi = async (id) => {
  const res = await axiosInstance.get(`/admin/inventory/items/${id}`);
  return res.data;
};

export const createInventoryItemApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/items', data);
  return res.data;
};

export const updateInventoryItemApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/items/${id}`, data);
  return res.data;
};

export const deleteInventoryItemApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/items/${id}`);
  return res.data;
};

// 6. Suppliers & Vendor Rate Cards
export const fetchInventorySuppliersApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/suppliers', { params });
  return res.data;
};

export const createInventorySupplierApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/suppliers', data);
  return res.data;
};

export const updateInventorySupplierApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/suppliers/${id}`, data);
  return res.data;
};

export const deleteInventorySupplierApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/suppliers/${id}`);
  return res.data;
};

export const fetchInventoryItemSuppliersApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/item-suppliers', { params });
  return res.data;
};

export const upsertInventoryItemSupplierApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/item-suppliers', data);
  return res.data;
};

export const deleteInventoryItemSupplierApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/item-suppliers/${id}`);
  return res.data;
};

// 7. Academic Kit Bundles
export const fetchInventoryKitsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/kits', { params });
  return res.data;
};

export const fetchInventoryKitByIdApi = async (id) => {
  const res = await axiosInstance.get(`/admin/inventory/kits/${id}`);
  return res.data;
};

export const createInventoryKitApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/kits', data);
  return res.data;
};

export const updateInventoryKitApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/kits/${id}`, data);
  return res.data;
};

export const deleteInventoryKitApi = async (id) => {
  const res = await axiosInstance.delete(`/admin/inventory/kits/${id}`);
  return res.data;
};

// 8. Batches & Serials
export const fetchInventoryBatchesApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/batches', { params });
  return res.data;
};

export const fetchInventorySerialsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/serials', { params });
  return res.data;
};

// 9. Procurement (Requisitions -> PO -> GRN)
export const fetchInventoryRequisitionsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/requisitions', { params });
  return res.data;
};

export const fetchInventoryRequisitionByIdApi = async (id) => {
  const res = await axiosInstance.get(`/admin/inventory/requisitions/${id}`);
  return res.data;
};

export const createInventoryRequisitionApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/requisitions', data);
  return res.data;
};

export const updateInventoryRequisitionApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/requisitions/${id}`, data);
  return res.data;
};

export const reviewInventoryRequisitionApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/requisitions/${id}/review`, data);
  return res.data;
};

export const fetchInventoryPurchaseOrdersApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/purchase-orders', { params });
  return res.data;
};

export const fetchInventoryPurchaseOrderByIdApi = async (id) => {
  const res = await axiosInstance.get(`/admin/inventory/purchase-orders/${id}`);
  return res.data;
};

export const createInventoryPurchaseOrderApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/purchase-orders', data);
  return res.data;
};

export const updateInventoryPurchaseOrderStatusApi = async (id, data) => {
  const res = await axiosInstance.put(`/admin/inventory/purchase-orders/${id}/status`, data);
  return res.data;
};

export const fetchInventoryGrnsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/grn', { params });
  return res.data;
};

export const postInventoryGrnApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/grn', data, {
    headers: {
      'X-Idempotency-Key': data.idempotency_key || `GRN-${Date.now()}`,
    },
  });
  return res.data;
};

// 10. Issuance, Returns & No-Dues Clearance
export const fetchInventoryIssuesApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/issues', { params });
  return res.data;
};

export const createInventoryIssueApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/issues', data, {
    headers: {
      'X-Idempotency-Key': data.idempotency_key || `ISS-${Date.now()}`,
    },
  });
  return res.data;
};

export const fetchInventoryReturnsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/returns', { params });
  return res.data;
};

export const processInventoryReturnApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/returns', data);
  return res.data;
};

export const checkInventoryNoDuesApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/no-dues', { params });
  return res.data;
};

// 11. Two-Phase Stock Transfers
export const fetchInventoryTransfersApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/transfers', { params });
  return res.data;
};

export const createInventoryTransferApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/transfers', data);
  return res.data;
};

export const dispatchInventoryTransferApi = async (id, data = {}) => {
  const res = await axiosInstance.put(`/admin/inventory/transfers/${id}/dispatch`, data);
  return res.data;
};

export const receiveInventoryTransferApi = async (id, data = {}) => {
  const res = await axiosInstance.put(`/admin/inventory/transfers/${id}/receive`, data);
  return res.data;
};

// 12. Physical Audits, Bin Card Ledger & Reports
export const fetchInventoryAuditsApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/audits', { params });
  return res.data;
};

export const createInventoryAuditApi = async (data) => {
  const res = await axiosInstance.post('/admin/inventory/audits', data);
  return res.data;
};

export const approveInventoryAuditApi = async (id) => {
  const res = await axiosInstance.put(`/admin/inventory/audits/${id}/approve`);
  return res.data;
};

export const fetchInventoryLedgerApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/ledger', { params });
  return res.data;
};

export const fetchInventoryOverviewApi = async (params = {}) => {
  const res = await axiosInstance.get('/admin/inventory/overview', { params });
  return res.data;
};
