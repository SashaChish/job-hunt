import { pageItems } from './pageNumbers';
import './pagination.css';

type StepDirection = 'previous' | 'next';

const CHEVRON_PATHS: Record<StepDirection, string> = {
  previous: 'M8.5 3.5 5 7l3.5 3.5',
  next: 'M5.5 3.5 9 7l-3.5 3.5',
};

interface ChevronIconProps {
  direction: StepDirection;
}

const ChevronIcon = ({ direction }: ChevronIconProps) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 14 14"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={CHEVRON_PATHS[direction]} />
  </svg>
);

interface PaginationStepProps {
  direction: StepDirection;
  label: string;
  isDisabled: boolean;
  onClick: () => void;
}

const PaginationStep = ({ direction, label, isDisabled, onClick }: PaginationStepProps) => (
  <button
    type="button"
    className="pagination-step"
    disabled={isDisabled}
    aria-label={label}
    onClick={onClick}
  >
    <ChevronIcon direction={direction} />
  </button>
);

interface PaginationProps {
  label: string;
  value: number;
  pageCount: number;
  onChange: (page: number) => void;
}

export const Pagination = ({ label, value, pageCount, onChange }: PaginationProps) => (
  <nav className="pagination" aria-label={label}>
    <PaginationStep
      direction="previous"
      label="Previous page"
      isDisabled={value === 1}
      onClick={() => onChange(value - 1)}
    />
    {pageItems(value, pageCount).map((item) =>
      item.kind === 'gap' ? (
        <span key={`gap-${item.after}`} className="pagination-gap" aria-hidden="true">
          …
        </span>
      ) : (
        <button
          key={item.page}
          type="button"
          className="pagination-page"
          aria-current={item.page === value ? 'page' : undefined}
          onClick={() => onChange(item.page)}
        >
          {item.page}
        </button>
      ),
    )}
    <PaginationStep
      direction="next"
      label="Next page"
      isDisabled={value === pageCount}
      onClick={() => onChange(value + 1)}
    />
  </nav>
);
