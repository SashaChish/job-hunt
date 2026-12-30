import { JobLinkList } from '@/components/JobLinks/JobLinkList';
import { NoteEditor } from '@/components/NoteEditor/NoteEditor';
import { SortHeader } from '@/components/SortHeader/SortHeader';
import { StatusSelect } from '@/components/StatusSelect/StatusSelect';
import { noteFieldLabel, statusFieldLabel } from '@/core/constants/statuses';
import { ROUTES } from '@/core/constants/routes';
import { roleEditorView } from '@/core/domain/roleStatusEntry';
import type { RoleStatusesEditor } from '@/core/hooks/useRoleStatuses';
import { formatDayDate } from '@/core/utils/formatDate';
import { SORTABLE_COLUMNS } from '@/features/search/constants';
import type { ListedRoleRow, Sort } from '@/features/search/types';
import { nextSort } from '@/features/search/utils/roleFilters';
import { StatusSinceCell } from './StatusSinceCell';

interface ListedRoleLineProps {
  row: ListedRoleRow;
  editor: RoleStatusesEditor;
}

const ListedRoleLine = ({ row, editor }: ListedRoleLineProps) => {
  const { roleStatus, isSaving, errorMessage } = roleEditorView(editor, row.key);
  return (
    <tr data-role-key={row.key}>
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
        <StatusSinceCell roleStatus={roleStatus} />
      </td>
      <td>
        <StatusSelect
          label={statusFieldLabel(row.title)}
          status={roleStatus?.status ?? null}
          isSaving={isSaving}
          onStatusChange={(status) => void editor.changeStatus(row.key, status)}
        />
        <span className="search-board-message" role="status">
          {errorMessage}
        </span>
      </td>
      <td>
        <div className="search-board-note">
          <NoteEditor
            label={noteFieldLabel(row.title)}
            value={roleStatus?.note ?? ''}
            isSaving={isSaving}
            errorMessage={errorMessage}
            onSave={(note) => editor.changeNote(row.key, note)}
          />
        </div>
      </td>
      <td>
        <JobLinkList links={row.links} />
      </td>
    </tr>
  );
};

interface ListedRolesTableProps {
  rows: readonly ListedRoleRow[];
  sort: Sort;
  editor: RoleStatusesEditor;
  onSort: (sort: Sort) => void;
}

export const ListedRolesTable = ({ rows, sort, editor, onSort }: ListedRolesTableProps) => {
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
          <ListedRoleLine key={row.key} row={row} editor={editor} />
        ))}
      </tbody>
    </table>
  );
};
