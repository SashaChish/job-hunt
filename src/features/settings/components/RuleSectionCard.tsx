import { useCallback, useState, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import { Snackbar, type SnackbarMessage } from '@/components/Snackbar/Snackbar';
import { saveRuleSection } from '@/core/api/saveRuleSection';
import { describeIssue, type SectionId, type SectionValues } from '@/core/schemas/ruleSections';
import { describeError } from '@/core/utils/errors';
import { useUnsavedChangesGuard } from '@/features/settings/hooks/useUnsavedChangesGuard';
import { ruleSectionOf } from '@/features/settings/utils/ruleSections';
import { RuleFieldInput } from './RuleFieldInput';
import '@/features/settings/styles/settings-board.css';

interface RuleSectionCardProps {
  /** The id of the section, not the section itself: an island receives its props as JSON, which does not carry a Zod schema. */
  sectionId: SectionId;
  /** The section's values as settings/config.json holds them. */
  initialValues: SectionValues;
  /** Null unless the values are not in the expected shape; the form is then replaced by the problem. */
  problem: string | null;
}

const SAVED_MESSAGE = 'Saved. The next run uses these values.';

/** Edits one section of the script's settings and saves it as a whole. */
export const RuleSectionCard = ({ sectionId, initialValues, problem }: RuleSectionCardProps) => {
  const section = ruleSectionOf(sectionId);
  const [saved, setSaved] = useState<SectionValues>(initialValues);
  const [draft, setDraft] = useState<SectionValues>(initialValues);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [notice, setNotice] = useState<SnackbarMessage | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const dismissNotice = useCallback((): void => setNotice(null), []);

  const isChanged = JSON.stringify(draft) !== JSON.stringify(saved);
  const canSave = isChanged && !isSaving;
  const hasPills = section.fields.some(({ kind }) => kind === 'stringList');

  useUnsavedChangesGuard(isChanged);

  const handleFieldChange = (id: string, value: unknown): void => {
    setDraft((current) => ({ ...current, [id]: value }));
    setErrorMessage('');
    setNotice(null);
  };

  const handleSave = async (values: SectionValues): Promise<void> => {
    setIsSaving(true);
    setErrorMessage('');
    try {
      const stored = await saveRuleSection({ section: section.id, values });
      setSaved(stored);
      setDraft(stored);
      setFormVersion((version) => version + 1);
      setNotice({ text: SAVED_MESSAGE });
    } catch (error) {
      setErrorMessage(describeError(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!canSave) return;
    const parsed = section.valuesSchema.safeParse(draft);
    if (!parsed.success) {
      setErrorMessage(describeIssue(parsed.error));
      return;
    }
    void handleSave(parsed.data);
  };

  const handleReset = (): void => {
    setDraft(saved);
    setErrorMessage('');
    setNotice(null);
    setFormVersion((version) => version + 1);
  };

  return (
    <section className="card settings-board">
      <h2>{section.title}</h2>
      <p className="section-note">{section.note}</p>
      {hasPills && <p className="section-note settings-hint">Click an entry to edit it; its cross removes it. Enter or comma adds one.</p>}
      {problem !== null ? (
        <ErrorNotice text={`These settings cannot be changed: ${problem} Fix the file, then reload this page.`} />
      ) : (
        // A new key builds the form again from the stored values, which resets the lists that keep rows of their own.
        <form className="settings-form" key={formVersion} onSubmit={handleSubmit} onReset={handleReset}>
          <div className="settings-fields">
            {section.fields.map((field) => (
              <RuleFieldInput
                key={field.id}
                field={field}
                value={draft[field.id]}
                isDisabled={isSaving}
                onChange={(value) => handleFieldChange(field.id, value)}
              />
            ))}
          </div>
          <div className="settings-actions">
            <Button type="submit" isDisabled={!canSave}>
              {isSaving ? 'Saving…' : 'Save'}
            </Button>
            <Button type="reset" variant="quiet" isDisabled={!isChanged || isSaving}>
              Discard changes
            </Button>
            <SaveMessage text={errorMessage} />
          </div>
        </form>
      )}
      <Snackbar message={notice} onDismiss={dismissNotice} />
    </section>
  );
};
