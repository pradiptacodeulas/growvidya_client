export const EMPTY_PAGINATION = {
  total: 0,
  page: 1,
  limit: 10,
  totalPages: 1,
};

export const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

export const parsePaginatedResponse = (res, fallbackPage = 1, fallbackLimit = 10) => {
  const data = res?.data;
  if (data && Array.isArray(data.items)) {
    const pg = data.pagination || {};
    const total = Number(pg.total ?? data.items.length);
    const limit = Math.max(1, Number(pg.limit ?? fallbackLimit) || 10);
    const page = Math.max(1, Number(pg.page ?? fallbackPage) || 1);
    const totalPages = Math.max(1, Number(pg.totalPages ?? Math.ceil(total / limit)) || 1);
    return {
      items: data.items,
      pagination: { total, page, limit, totalPages },
    };
  }
  const items = Array.isArray(data) ? data : [];
  const safeLimit = Math.max(1, Number(fallbackLimit) || 10);
  return {
    items,
    pagination: {
      total: items.length,
      page: 1,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(items.length / safeLimit)),
    },
  };
};

export const unwrapListResponse = (res) => {
  const data = res?.data;
  if (data && Array.isArray(data.items)) return data.items;
  if (Array.isArray(data)) return data;
  if (Array.isArray(res)) return res;
  return [];
};

export const findSelectOption = (options, value) =>
  value !== '' && value !== null && value !== undefined
    ? (options || []).find((opt) => String(opt.value) === String(value)) || null
    : null;

export const getApiErrorMessage = (err, fallback = 'Operation failed.') =>
  err?.response?.data?.message || err?.message || fallback;
