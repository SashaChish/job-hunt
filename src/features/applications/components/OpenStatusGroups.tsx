import type { ApplicationsEditor } from '@/core/hooks/useApplications';
import { ApplicationGroup } from './ApplicationGroup';
import type { StatusGroup } from '@/features/applications/types';
import { statusGroupId } from '@/features/applications/utils/statusGroups';

interface OpenStatusGroupsProps {
  groups: readonly StatusGroup[];
  editor: ApplicationsEditor;
}

/** The roles that are still in play, one card per status. */
export const OpenStatusGroups = ({ groups, editor }: OpenStatusGroupsProps) => (
  <>
    {groups.map((group) => (
      <section key={group.status} className="card" id={statusGroupId(group.status)}>
        <h2>
          {group.label}
          <span className="count">{group.items.length}</span>
        </h2>
        <ApplicationGroup items={group.items} editor={editor} />
      </section>
    ))}
  </>
);
