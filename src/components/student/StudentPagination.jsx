import TablePaginationFooter from '../common/TablePaginationFooter';

const StudentPagination = ({
  pagination,
  onPageChange,
  onLimitChange,
  limitOptions = [10, 25, 50],
  disabled = false,
}) => {
  const total = Number(pagination?.total ?? 0);
  if (total === 0) return null;

  return (
    <TablePaginationFooter
      page={Number(pagination?.page ?? 1)}
      limit={Number(pagination?.limit ?? 10)}
      total={total}
      totalPages={Number(pagination?.totalPages ?? Math.ceil(total / Number(pagination?.limit ?? 10)))}
      pageSizeOptions={limitOptions}
      onPageChange={onPageChange}
      onLimitChange={onLimitChange}
      loading={disabled}
      itemLabel="entries"
      asCardFooter={false}
    />
  );
};

export default StudentPagination;
