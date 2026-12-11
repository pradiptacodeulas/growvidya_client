import { useState, useMemo } from 'react';
import { Button, Card, Col, Form, InputGroup, Row, Spinner, Table } from 'react-bootstrap';
import NoData from './NoData';
import TablePaginationFooter from './TablePaginationFooter';

/**
 * Pure React Bootstrap DataTable matching the Library Management table UI.
 * Supports client/server sorting, search filtering, pagination, row selection,
 * and header actions with zero custom override CSS.
 */
const DataTable = ({
  columns = [],
  data = [],
  loading = false,
  // Search
  searchable = true,
  searchPlaceholder = 'Search records...',
  searchValue = null,
  onSearchChange = null,
  // Pagination
  pagination = true,
  pageSizeOptions = [10, 25, 50, 100],
  defaultPageSize = 10,
  // Selection
  selectable = false,
  selectedIds = [],
  onSelectRow = null,
  onSelectAll = null,
  idKey = 'id',
  isRowSelectable = null,
  // Custom headers & actions
  title = null,
  headerActions = null,
  // Empty state
  emptyMessage = 'No records found matching your criteria.',
  // Styling
  className = '',
  tableClassName = '',
  hoverable = true,
  striped = true,
  bordered = false,
}) => {
  const [internalSearch, setInternalSearch] = useState('');
  const activeSearch = searchValue !== null ? searchValue : internalSearch;

  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });

  const [internalPage, setInternalPage] = useState(1);
  const [internalLimit, setInternalLimit] = useState(defaultPageSize);

  const isServerPagination = typeof pagination === 'object' && pagination !== null;

  const handleSearchChange = (e) => {
    const val = e.target.value;
    if (onSearchChange) {
      onSearchChange(val);
    } else {
      setInternalSearch(val);
      setInternalPage(1);
    }
  };

  const handleClearSearch = () => {
    if (onSearchChange) {
      onSearchChange('');
    } else {
      setInternalSearch('');
      setInternalPage(1);
    }
  };

  const handleSort = (column) => {
    const sortKey = column.accessorKey || column.key;
    if (!sortKey || column.sortable === false) return;

    setSortConfig((prev) => {
      if (prev.key === sortKey) {
        if (prev.direction === 'asc') return { key: sortKey, direction: 'desc' };
        return { key: null, direction: 'asc' };
      }
      return { key: sortKey, direction: 'asc' };
    });
  };

  const filteredData = useMemo(() => {
    if (isServerPagination || !activeSearch.trim()) return data;
    const query = activeSearch.toLowerCase().trim();
    return data.filter((row) =>
      columns.some((col) => {
        const val = col.accessorKey
          ? row[col.accessorKey]
          : col.accessorFn
          ? col.accessorFn(row)
          : row[col.key];
        if (val === null || val === undefined) return false;
        return String(val).toLowerCase().includes(query);
      })
    );
  }, [data, activeSearch, columns, isServerPagination]);

  const sortedData = useMemo(() => {
    if (isServerPagination || !sortConfig.key) return filteredData;
    return [...filteredData].sort((a, b) => {
      const col = columns.find((c) => (c.accessorKey || c.key) === sortConfig.key);
      const valA = col?.accessorFn ? col.accessorFn(a) : a[sortConfig.key];
      const valB = col?.accessorFn ? col.accessorFn(b) : b[sortConfig.key];

      if (valA === valB) return 0;
      if (valA === null || valA === undefined) return 1;
      if (valB === null || valB === undefined) return -1;

      const comp =
        typeof valA === 'string'
          ? valA.localeCompare(String(valB), undefined, { numeric: true, sensitivity: 'base' })
          : valA > valB
          ? 1
          : -1;

      return sortConfig.direction === 'asc' ? comp : -comp;
    });
  }, [filteredData, sortConfig, columns, isServerPagination]);

  const currentPage = isServerPagination ? pagination.page || 1 : internalPage;
  const currentLimit = isServerPagination ? pagination.limit || defaultPageSize : internalLimit;
  const totalRecords = isServerPagination ? pagination.total ?? data.length : sortedData.length;
  const totalPages = isServerPagination
    ? pagination.totalPages || Math.max(1, Math.ceil((pagination.total || 0) / currentLimit))
    : Math.max(1, Math.ceil(sortedData.length / currentLimit));

  const displayData = useMemo(() => {
    if (isServerPagination || !pagination) return sortedData;
    const startIdx = (currentPage - 1) * currentLimit;
    return sortedData.slice(startIdx, startIdx + currentLimit);
  }, [sortedData, isServerPagination, pagination, currentPage, currentLimit]);

  const handlePageChange = (newPage) => {
    if (newPage < 1 || newPage > totalPages) return;
    if (isServerPagination && pagination.onPageChange) {
      pagination.onPageChange(newPage);
    } else {
      setInternalPage(newPage);
    }
  };

  const handleLimitChange = (newLimit) => {
    if (isServerPagination && pagination.onLimitChange) {
      pagination.onLimitChange(newLimit);
    } else {
      setInternalLimit(newLimit);
      setInternalPage(1);
    }
  };

  const selectableRows = useMemo(
    () => (isRowSelectable ? displayData.filter((row) => isRowSelectable(row)) : displayData),
    [displayData, isRowSelectable]
  );

  const isAllCurrentSelected =
    selectable &&
    selectableRows.length > 0 &&
    selectableRows.every((row) => selectedIds.includes(row[idKey]));

  const isSomeCurrentSelected =
    selectable &&
    selectableRows.some((row) => selectedIds.includes(row[idKey])) &&
    !isAllCurrentSelected;

  const colSpan = columns.length + (selectable ? 1 : 0);

  return (
    <Card className={`shadow-sm mb-4 ${className}`.trim()}>
      {(title || searchable || headerActions) && (
        <Card.Header className="bg-white py-3 ">
          <Row className="align-items-center justify-content-between g-2">
            {title && (
              <Col xs="auto">
                <Card.Title as="h5" className="mb-0 fw-bold">
                  {title}
                </Card.Title>
              </Col>
            )}

            <Col
              xs={12}
              md="auto"
              className="d-flex align-items-center flex-wrap gap-2 ms-md-auto"
            >
              {searchable && (
                <InputGroup className="datatable-search-input">
                  <InputGroup.Text>
                    <i className="ti ti-search"></i>
                  </InputGroup.Text>
                  <Form.Control
                    type="text"
                    placeholder={searchPlaceholder}
                    value={activeSearch}
                    onChange={handleSearchChange}
                  />
                  {activeSearch && (
                    <Button
                      variant="outline-secondary"
                      onClick={handleClearSearch}
                      title="Clear search"
                    >
                      <i className="ti ti-x"></i>
                    </Button>
                  )}
                </InputGroup>
              )}

              {headerActions}
            </Col>
          </Row>
        </Card.Header>
      )}

      {selectable && selectedIds.length > 0 && (
        <div className="bg-primary-subtle border-bottom px-3 py-2 d-flex align-items-center gap-2 text-primary-emphasis small">
          <i className="ti ti-checkbox"></i>
          <span>
            <strong>{selectedIds.length}</strong> item{selectedIds.length > 1 ? 's' : ''} selected
          </span>
        </div>
      )}

      <Card.Body className="p-0">
        <Table
          striped={striped}
          bordered={bordered}
          hover={hoverable}
          responsive
          className={`align-middle mb-0 ${tableClassName}`.trim()}
        >
          <thead className="table-light">
            <tr>
              {selectable && (
                <th style={{ width: '48px' }} className="text-center">
                  <Form.Check
                    type="checkbox"
                    aria-label="Select All"
                    checked={isAllCurrentSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = isSomeCurrentSelected;
                    }}
                    onChange={() => onSelectAll && onSelectAll()}
                    className="mb-0 d-inline-block"
                  />
                </th>
              )}

              {columns.map((col, index) => {
                const sortKey = col.accessorKey || col.key;
                const isSortable = col.sortable !== false && Boolean(sortKey);
                const isSorted = sortConfig.key === sortKey;
                const isAsc = isSorted && sortConfig.direction === 'asc';

                return (
                  <th
                    key={col.key || col.accessorKey || index}
                    style={{
                      width: col.width || 'auto',
                      minWidth: col.minWidth || 'auto',
                      textAlign: col.align || 'left',
                      cursor: isSortable ? 'pointer' : 'default',
                      userSelect: isSortable ? 'none' : 'auto',
                    }}
                    className={`text-nowrap ${col.className || ''}`.trim()}
                    onClick={() => isSortable && handleSort(col)}
                  >
                    <span
                      className={`d-inline-flex align-items-center gap-1 ${
                        col.align === 'center'
                          ? 'justify-content-center w-100'
                          : col.align === 'right'
                          ? 'justify-content-end w-100'
                          : ''
                      }`}
                    >
                      <span>{col.header}</span>
                      {isSortable && (
                        <span className="text-muted small">
                          {isSorted ? (
                            <i
                              className={`ti ${
                                isAsc ? 'ti-chevron-up' : 'ti-chevron-down'
                              } text-primary`}
                            ></i>
                          ) : (
                            <i className="ti ti-arrows-sort opacity-50"></i>
                          )}
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td colSpan={colSpan} className="text-center py-5 text-muted">
                  <Spinner animation="border" size="sm" variant="primary" className="me-2" />
                  Loading records...
                </td>
              </tr>
            ) : displayData.length === 0 ? (
              <tr>
                <td colSpan={colSpan} className="p-0">
                  <NoData title="No Data Found" message={emptyMessage} imageHeight={110} py={4} />
                </td>
              </tr>
            ) : (
              displayData.map((row, rIdx) => {
                const rowId = row[idKey] !== undefined ? row[idKey] : rIdx;
                const rowCanSelect = !isRowSelectable || Boolean(isRowSelectable(row));
                const isSelected = selectable && rowCanSelect && selectedIds.includes(rowId);

                return (
                  <tr key={rowId} className={isSelected ? 'table-primary' : ''}>
                    {selectable && (
                      <td className="text-center">
                        <Form.Check
                          type="checkbox"
                          aria-label={`Select row ${rIdx + 1}`}
                          checked={isSelected}
                          disabled={!rowCanSelect}
                          onChange={() => rowCanSelect && onSelectRow && onSelectRow(rowId, row)}
                          className="mb-0 d-inline-block"
                        />
                      </td>
                    )}

                    {columns.map((col, cIdx) => {
                      const cellValue = col.accessorKey
                        ? row[col.accessorKey]
                        : col.accessorFn
                        ? col.accessorFn(row)
                        : row[col.key];

                      return (
                        <td
                          key={col.key || col.accessorKey || cIdx}
                          style={{ textAlign: col.align || 'left' }}
                          className={col.cellClassName || ''}
                        >
                          {col.cell
                            ? col.cell({
                                row,
                                value: cellValue,
                                index: (currentPage - 1) * currentLimit + rIdx,
                              })
                            : cellValue !== null && cellValue !== undefined
                            ? String(cellValue)
                            : '-'}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </Table>
      </Card.Body>

      {pagination && !loading && totalRecords > 0 && (
        <TablePaginationFooter
          page={currentPage}
          limit={currentLimit}
          total={totalRecords}
          totalPages={totalPages}
          pageSizeOptions={pageSizeOptions}
          onPageChange={handlePageChange}
          onLimitChange={handleLimitChange}
          itemLabel="entries"
          loading={loading}
        />
      )}
    </Card>
  );
};

export default DataTable;
