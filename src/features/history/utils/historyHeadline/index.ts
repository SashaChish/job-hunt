import { formatDayDate } from '@/core/utils/formatDate';
import { countOf } from '@/core/utils/plural';

interface HistoryCounts {
  dayCount: number;
  roleCount: number;
  firstDate: string | undefined;
}

export const historyHeadline = ({ dayCount, roleCount, firstDate }: HistoryCounts): string => {
  const since = firstDate === undefined ? '' : `, since ${formatDayDate(firstDate)}`;
  return `${countOf(dayCount, 'day', 'days')} tracked, ${countOf(roleCount, 'role', 'roles')} found${since}.`;
};
