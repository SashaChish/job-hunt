import { ChevronIcon, type ChevronDirection } from '@/components/Icons/ChevronIcon';
import { pageItems } from './pageNumbers';
import './pagination.css';

type StepDirection = 'previous' | 'next';

const STEP_CHEVRONS: Record<StepDirection, ChevronDirection> = {
  previous: 'left',
  next: 'right',
};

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
    <ChevronIcon direction={STEP_CHEVRONS[direction]} />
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
