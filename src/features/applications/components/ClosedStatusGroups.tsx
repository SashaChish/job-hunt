import type { ApplicationsEditor } from '@/core/hooks/useApplications';
import { ApplicationGroup } from './ApplicationGroup';
import type { StatusGroup } from '@/features/applications/types';
import { statusGroupId } from '@/features/applications/utils/statusGroups';

interface ClosedStatusGroupsProps {
  groups: readonly StatusGroup[];
  editor: ApplicationsEditor;
}

/** The roles that are done, folded away until one is opened. */
export const ClosedStatusGroups = ({ groups, editor }: ClosedStatusGroupsProps) => (
  <>
    {groups.map((group) => (
      <details
        key={group.status}
        className="card applications-closed-group"
        id={statusGroupId(group.status)}
      >
        <summary>
          {group.label}
          <span className="count">{group.items.length}</span>
        </summary>
        <ApplicationGroup items={group.items} editor={editor} />
      </details>
    ))}
  </>
);
