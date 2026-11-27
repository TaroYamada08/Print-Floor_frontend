import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function TablePagination({
  page,
  pageCount,
  total,
  from,
  to,
  onPageChange,
  showControls = true,
}) {
  if (!showControls || total <= 0) return null;

  return (
    <div className="table-pagination" role="navigation" aria-label="Table pagination">
      <span className="table-pagination-meta">
        Showing {from}–{to} of {total}
      </span>
      <div className="table-pagination-actions">
        <button
          type="button"
          className="btn btn-quiet btn-sm btn-with-icon"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft size={14} strokeWidth={2.4} aria-hidden />
          Previous
        </button>
        <span className="table-pagination-page">
          Page {page} of {pageCount}
        </span>
        <button
          type="button"
          className="btn btn-quiet btn-sm btn-with-icon"
          disabled={page >= pageCount}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight size={14} strokeWidth={2.4} aria-hidden />
        </button>
      </div>
    </div>
  );
}
