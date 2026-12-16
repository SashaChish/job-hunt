import { RULE_SECTIONS } from '@/core/schemas/ruleSections';
import type { SectionSnapshot } from '@/core/store/rulesFile';
import { RuleSectionCard } from './RuleSectionCard';
import '@/features/settings/styles/settings-board.css';

interface RulesBoardProps {
  initialSections: readonly SectionSnapshot[];
}

/** One card per section of what find_jobs.py looks for. Each card saves on its own. */
export const RulesBoard = ({ initialSections }: RulesBoardProps) => (
  <div className="settings-board">
    {RULE_SECTIONS.map((section) => {
      const snapshot = initialSections.find(({ id }) => id === section.id);
      return (
        snapshot !== undefined && (
          <RuleSectionCard key={section.id} section={section} initialValues={snapshot.values} problem={snapshot.problem} />
        )
      );
    })}
  </div>
);
