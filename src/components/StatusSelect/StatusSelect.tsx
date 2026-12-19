import {
  getStatusLabel,
  isStatus,
  STATUSES,
  type Status,
} from '@/core/constants/applicationStatuses';

const NO_STATUS = '';

interface StatusSelectProps {
  /** The accessible name of the select. */
  label: string;
  status: Status | null;
  isDisabled: boolean;
  onStatusChange: (status: Status | null) => void;
}

export const StatusSelect = ({ label, status, isDisabled, onStatusChange }: StatusSelectProps) => {
  const handleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
    const { value } = event.target;
    onStatusChange(isStatus(value) ? value : null);
  };

  return (
    <select
      className="select"
      aria-label={label}
      value={status ?? NO_STATUS}
      disabled={isDisabled}
      onChange={handleChange}
    >
      <option value={NO_STATUS}>Not set</option>
      {STATUSES.map((option) => (
        <option key={option} value={option}>
          {getStatusLabel(option)}
        </option>
      ))}
    </select>
  );
};
