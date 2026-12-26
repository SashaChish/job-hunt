import { useEffect, useState, type ReactNode, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import type { OfferedEntries } from '@/components/PillInput/PillInput';
import type { RolePreset } from '@/core/constants/rolePresets';
import { saveRuleSection } from '@/core/requests/saveRuleSection';
import { ruleSectionOf } from '@/core/schemas/boards';
import type { SectionValues } from '@/core/schemas/ruleSections';
import { useAppStore } from '@/core/state';
import { describeError, describeIssue } from '@/core/utils/errors';
import { pendingFieldsMessage, withPendingField } from '@/features/settings/utils/pendingFields';
import { useUnsavedChangesGuard } from '@/features/settings/hooks/useUnsavedChangesGuard';
import { RoleStarter } from './RoleStarter';
import { RuleFieldInput } from './RuleFieldInput';
import '@/features/settings/styles/settings-board.css';

interface RuleSectionCardProps {
  /** The id of the section, not the section itself: an island receives its props as JSON, which does not carry a Zod schema. */
  sectionId: string;
  /** The section's values as they are stored. */
  initialValues: SectionValues;
  /** Null unless the values are not in the expected shape; the form is then replaced by the problem. */
  problem: string | null;
  /** True when nothing of the section is stored yet: the form starts blank, and Save is on before anything is changed. */
  startsBlank: boolean;
  /** For a section with words to search a board for: the entries offered to pick. */
  offered?: OfferedEntries;
  /** What stands under the fields of the card and is not saved, as the lines of a board that say what else a run asks it for. */
  footer?: ReactNode;
  /** Called with the values the server stored, for what shows them beside the form. */
  onSaved?: (values: SectionValues) => void;
  /** Called when the form gains or loses changes that are not saved, for what must not drop them, as the switch of the board. */
  onUnsavedChange?: (hasUnsavedChanges: boolean) => void;
}

/** Edits one section of the script's settings and saves it as a whole. A section with no field shows its lines only. */
export const RuleSectionCard = ({
  sectionId,
  initialValues,
  problem,
  startsBlank,
  offered,
  footer,
  onSaved,
  onUnsavedChange,
}: RuleSectionCardProps) => {
  const [saved, setSaved] = useState<SectionValues>(initialValues);
  const [draft, setDraft] = useState<SectionValues>(initialValues);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [formVersion, setFormVersion] = useState(0);
  const [pendingFields, setPendingFields] = useState<ReadonlySet<string>>(new Set());
  const [isStored, setIsStored] = useState(!startsBlank);
  const showNotice = useAppStore((state) => state.showNotice);
  const dismissNotice = useAppStore((state) => state.dismissNotice);

  const isChanged = JSON.stringify(draft) !== JSON.stringify(saved) || pendingFields.size > 0;
  const canSave = (isChanged || !isStored) && !isSaving;

  useUnsavedChangesGuard(isChanged);

  useEffect(() => {
    onUnsavedChange?.(isChanged);
    return () => onUnsavedChange?.(false);
  }, [isChanged, onUnsavedChange]);

  const section = ruleSectionOf(sectionId);
  if (section === undefined) throw new Error(`There is no settings section ${sectionId}.`);
  const starter = section.starter;
  const hasPills = section.fields.some(
    ({ kind }) => kind === 'stringList' || kind === 'searchWords',
  );
  const hasForm = section.fields.length > 0;

  const handleFieldChange = (id: string, value: unknown): void => {
    setDraft((current) => ({ ...current, [id]: value }));
    setErrorMessage('');
    dismissNotice();
  };

  // The add fields are built empty again with the form, so nothing they held is pending any more.
  const rebuildForm = (): void => {
    setFormVersion((version) => version + 1);
    setPendingFields(new Set());
  };

  // A preset fills the lists it names in the draft; the stored values are not touched until Save. The form is built
  // again, because the lists that keep rows of their own (pills) read their values only when they are built.
  const handleStart = (preset: RolePreset): void => {
    if (starter === undefined) return;
    setDraft((current) => ({
      ...current,
      [starter.titlesAny]: [...preset.titlesAny],
      [starter.titlesNone]: [...preset.titlesNone],
      [starter.skillsCore]: [...preset.skillsCore],
      [starter.skillsOther]: [...preset.skillsOther],
    }));
    rebuildForm();
    setErrorMessage('');
    dismissNotice();
  };

  const handlePendingChange = (fieldId: string, hasPending: boolean): void => {
    setPendingFields((current) => withPendingField(current, fieldId, hasPending));
    if (hasPending) {
      setErrorMessage('');
      dismissNotice();
    }
  };

  const handleSave = async (values: SectionValues): Promise<void> => {
    setIsSaving(true);
    setErrorMessage('');
    try {
      const stored = await saveRuleSection({ section: section.id, values, expected: saved });
      setSaved(stored);
      setDraft(stored);
      setIsStored(true);
      rebuildForm();
      onSaved?.(stored);
      showNotice({
        kind: 'success',
        title: 'Saved',
        text: 'The next run uses these values and judges again what was dropped before.',
      });
    } catch (error) {
      setErrorMessage(describeError(error));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!canSave) return;
    if (pendingFields.size > 0) {
      const labels = section.fields
        .filter(({ id }) => pendingFields.has(id))
        .map(({ label }) => label);
      setErrorMessage(pendingFieldsMessage(labels));
      return;
    }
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
    dismissNotice();
    rebuildForm();
  };

  return (
    <section className="card settings-board">
      <h2>{section.title}</h2>
      <p className="section-note">{section.note}</p>
      {hasForm && !isStored && (
        <p className="section-note settings-hint">
          Nothing of this section is stored yet. Fill it in and save it.
        </p>
      )}
      {hasPills && (
        <p className="section-note settings-hint">
          Click an entry to edit it; its cross removes it. Enter or comma adds one. A word is found
          however it is spelled: front-end, front end and FrontEnd are one word.
        </p>
      )}
      {hasForm &&
        (problem !== null ? (
          <ErrorNotice
            text={`These settings cannot be changed: ${problem} Set them by hand in the database, then reload this page.`}
          />
        ) : (
          // A new key builds the form again from the draft: after a save, a discard or a role family, which is how
          // the lists that keep rows of their own (pills, company rows) take the values they are given.
          <form
            className="settings-form"
            key={formVersion}
            onSubmit={handleSubmit}
            onReset={handleReset}
          >
            <div className="settings-fields">
              {starter !== undefined && (
                <RoleStarter starter={starter} isDisabled={isSaving} onStart={handleStart} />
              )}
              {section.fields.map((field) => (
                <RuleFieldInput
                  key={field.id}
                  field={field}
                  value={draft[field.id]}
                  isDisabled={isSaving}
                  offered={offered}
                  onChange={(value) => handleFieldChange(field.id, value)}
                  onPendingChange={(hasPending) => handlePendingChange(field.id, hasPending)}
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
        ))}
      {footer}
    </section>
  );
};
