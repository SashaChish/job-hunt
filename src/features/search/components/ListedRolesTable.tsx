import { JobLinkList } from '@/components/JobLinks/JobLinkList';
import { NoteEditor } from '@/components/NoteEditor/NoteEditor';
import { SortHeader } from '@/components/SortHeader/SortHeader';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';
import type { Status } from '@/core/constants/statuses';
import { ROUTES } from '@/core/constants/routes';
import type { RoleStatuses } from '@/core/schemas/roleStatus';
import { formatDayDate } from '@/core/utils/formatDate';
import { SORTABLE_COLUMNS } from '@/features/search/constants';
import type { ListedRoleRow, Sort } from '@/features/search/types';
import { nextSort } from '@/features/search/utils/roleFilters';
import { StatusSinceCell } from './StatusSinceCell';

interface ListedRolesTableProps {
  rows: readonly ListedRoleRow[];
  sort: Sort;
  roleStatuses: RoleStatuses;
  savingKeys: ReadonlySet<string>;
  errors: Readonly<Record<string, string>>;
  onSort: (sort: Sort) => void;
  onStatusChange: (key: string, status: Status | null) => void;
  onNoteSave: (key: string, note: string) => Promise<boolean>;
}

export const ListedRolesTable = ({
  rows,
  sort,
  roleStatuses,
  savingKeys,
  errors,
  onSort,
  onStatusChange,
  onNoteSave,
}: ListedRolesTableProps) => {
  const sortDirectionOf = (column: Sort['column']) =>
    sort.column === column ? sort.direction : null;

  return (
    <table className="data">
      <thead>
        <tr>
          {SORTABLE_COLUMNS.map(({ column, label }) => (
            <SortHeader
              key={column}
              label={label}
              sortDirection={sortDirectionOf(column)}
              onSort={() => onSort(nextSort(sort, column))}
            />
          ))}
          <th scope="col">Status</th>
          <th scope="col">Note</th>
          <th scope="col">Links</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} data-role-key={row.key}>
            <td className="wrap">
              <span className="cell-title">{row.title}</span>
              <br />
              <span className="cell-secondary">{row.company}</span>
            </td>
            <td>
              <span className="search-board-cut" title={row.salary}>
                {row.salary}
              </span>
            </td>
            <td>{row.modeText}</td>
            <td>
              <span className="search-board-cut" title={row.match}>
                {row.match}
              </span>
            </td>
            <td className="nowrap">
              <a href={ROUTES.day(row.foundOn)}>{formatDayDate(row.foundOn)}</a>
            </td>
            <td className="nowrap">
              <StatusSinceCell roleStatus={roleStatuses[row.key]} />
            </td>
            <td>
              <StatusSelect
                label={`Status of ${row.title}`}
                status={roleStatuses[row.key]?.status ?? null}
                isSaving={savingKeys.has(row.key)}
                onStatusChange={(status) => onStatusChange(row.key, status)}
              />
              <span className="search-board-message" role="status">
                {errors[row.key] ?? ''}
              </span>
            </td>
            <td>
              <div className="search-board-note">
                <NoteEditor
                  label={`Note on ${row.title}`}
                  value={roleStatuses[row.key]?.note ?? ''}
                  isSaving={savingKeys.has(row.key)}
                  errorMessage={errors[row.key] ?? ''}
                  onSave={(note) => onNoteSave(row.key, note)}
                />
              </div>
            </td>
            <td>
              <JobLinkList links={row.links} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};
