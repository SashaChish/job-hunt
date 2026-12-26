import { JobLinkList } from '@/components/JobLinks/JobLinkList';
import { SortHeader } from '@/components/SortHeader/SortHeader';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';
import type { Status } from '@/core/constants/applicationStatuses';
import { ROUTES } from '@/core/constants/routes';
import type { Applications } from '@/core/schemas/applicationSchema';
import { formatDayDate } from '@/core/utils/formatDate';
import { SORTABLE_COLUMNS } from '@/features/search/constants';
import type { ListedRoleRow, Sort } from '@/features/search/types';
import { nextSort } from '@/features/search/utils/roleFilters';

interface ListedRolesTableProps {
  rows: readonly ListedRoleRow[];
  sort: Sort;
  applications: Applications;
  savingKeys: ReadonlySet<string>;
  /** Why the last status change of a role was not saved, by role key. */
  errors: Readonly<Record<string, string>>;
  onSort: (sort: Sort) => void;
  onStatusChange: (key: string, status: Status | null) => void;
}

export const ListedRolesTable = ({
  rows,
  sort,
  applications,
  savingKeys,
  errors,
  onSort,
  onStatusChange,
}: ListedRolesTableProps) => {
  const sortDirectionOf = (column: Sort['column']) =>
    sort.column === column ? sort.direction : null;

  return (
    <div className="table-wrap">
      <table className="data">
        <thead>
          <tr>
            {SORTABLE_COLUMNS.map(({ column, label }) => (
              <SortHeader
                key={column}
                label={label}
                sortDirection={sortDirectionOf(column)}
                isNumeric={false}
                onSort={() => onSort(nextSort(sort, column))}
              />
            ))}
            <th scope="col">Status</th>
            <th scope="col">Links</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="wrap">
                <span className="cell-title">{row.title}</span>
                <br />
                <span className="cell-secondary">{row.company}</span>
              </td>
              <td>{row.salary}</td>
              <td>{row.modeText}</td>
              <td>{row.match}</td>
              <td className="nowrap">
                <a href={ROUTES.day(row.foundOn)}>{formatDayDate(row.foundOn)}</a>
              </td>
              <td>
                <StatusSelect
                  label={`Status of ${row.title}`}
                  status={applications[row.key]?.status ?? null}
                  isSaving={savingKeys.has(row.key)}
                  onStatusChange={(status) => onStatusChange(row.key, status)}
                />
                <span className="search-board-message" role="status">
                  {errors[row.key] ?? ''}
                </span>
              </td>
              <td>
                <JobLinkList links={row.links} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
