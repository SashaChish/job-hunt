import { getStatusLabel, type Status } from '@/core/constants/statuses';
import type { SnackbarMessage } from '@/core/schemas/snackbarSchema';

export const statusSavedNotice = (
  title: string,
  status: Status,
  onUndo: () => void,
): SnackbarMessage => ({
  kind: 'success',
  title: 'Status saved',
  text: `${title}: ${getStatusLabel(status)}.`,
  action: { label: 'Undo', onSelect: onUndo },
});
