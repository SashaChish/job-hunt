import { REJECTED_SEARCH_LIMIT } from '@/core/constants/limits';
import { ROUTES } from '@/core/constants/routes';
import { formatDayDate } from '@/core/utils/formatDate';
import type { DroppedRoleRow } from '@/core/schemas/droppedSearchSchema';
import { isHttpUrl } from '@/core/utils/httpUrl';

interface DroppedRolesTableProps {
  rows: readonly DroppedRoleRow[];
  /** How many filtered-out roles match in total; more than shown when the limit was reached. */
  totalCount: number;
}

/** Filtered-out roles that match the search, with the reason each was dropped. */
export const DroppedRolesTable = ({ rows, totalCount }: DroppedRolesTableProps) => {
  const hiddenCount = totalCount - rows.length;

  return (
    <>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col">Company</th>
              <th scope="col">Why not</th>
              <th scope="col">Day</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td className="wrap">
                  {isHttpUrl(row.url) ? (
                    <a href={row.url} target="_blank" rel="noopener noreferrer">
                      {row.title}
                    </a>
                  ) : (
                    row.title
                  )}
                </td>
                <td>{row.company}</td>
                <td>{row.reason}</td>
                <td className="nowrap">
                  <a href={ROUTES.day(row.date)}>{formatDayDate(row.date)}</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hiddenCount > 0 && (
        <p className="section-note">
          {REJECTED_SEARCH_LIMIT} of {totalCount} are shown. Add a word to the search to narrow them
          down.
        </p>
      )}
    </>
  );
};
