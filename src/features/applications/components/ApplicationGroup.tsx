import { hasStatus } from '@/core/domain/followUp';
import type { ApplicationsEditor } from '@/core/hooks/useApplications';
import { ApplicationRow } from './ApplicationRow';
import type { ApplicationItem } from '@/features/applications/types';

interface ApplicationGroupProps {
  items: readonly ApplicationItem[];
  editor: ApplicationsEditor;
}

/** The roles in one status, the one that has waited longest first. */
export const ApplicationGroup = ({ items, editor }: ApplicationGroupProps) => (
  <div className="table-wrap">
    <table className="data">
      <thead>
        <tr>
          <th scope="col">Role</th>
          <th scope="col">Found</th>
          <th scope="col">Status since</th>
          <th scope="col">Status</th>
          <th scope="col">Note</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => {
          const application = editor.applications[item.key];
          return (
            hasStatus(application) && (
              <ApplicationRow
                key={item.key}
                item={item}
                application={application}
                editor={editor}
              />
            )
          );
        })}
      </tbody>
    </table>
  </div>
);
