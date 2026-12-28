import { useEffect, useState, type ReactNode, type SubmitEvent } from 'react';
import { Button } from '@/components/Button/Button';
import { ErrorNotice } from '@/components/ErrorNotice/ErrorNotice';
import { SaveMessage } from '@/components/SaveMessage/SaveMessage';
import { saveRuleSection } from '@/core/requests/saveRuleSection';
import { ruleSectionOf } from '@/core/schemas/boards';
import { blankValuesOf, type SectionValues } from '@/core/schemas/ruleSections';
import type { StoredRolePresets } from '@/core/schemas/rolePresets';
import { useAppStore } from '@/core/state';
import { describeError, describeIssue } from '@/core/utils/errors';
import { useRoleDraft } from '@/features/settings/hooks/useRoleDraft';
import { useUnsavedChangesGuard } from '@/features/settings/hooks/useUnsavedChangesGuard';
import { pendingFieldsMessage, withPendingField } from '@/features/settings/utils/pendingFields';
import { RoleDetails } from './RoleDetails';
import { RolePicker } from './RolePicker';
import { RuleFieldInput } from './RuleFieldInput';
import '@/features/settings/styles/settings-board.css';

interface RuleSectionCardProps {
  sectionId: string;
  initialValues: SectionValues;
  problem: string | null;
  startsBlank: boolean;
  /** Only the section that starts from a role has them: the role presets as the page read them. */
  rolePresets?: StoredRolePresets;
  footer?: ReactNode;
  onSaved?: (values: SectionValues) => void;
  onUnsavedChange?: (hasUnsavedChanges: boolean) => void;
}

export const RuleSectionCard = ({
  sectionId,
  initialValues,
  problem,
  startsBlank,
  rolePresets,
  footer,
  onSaved,
  onUnsavedChange,
}: RuleSectionCardProps) => {
  const section = ruleSectionOf(sectionId);
  if (section === undefined) throw new Error(`There is no settings section ${sectionId}.`);
  const { starter } = section;
  const hasPills = section.fields.some(({ kind }) => kind === 'stringList');
  const hasForm = section.fields.length > 0;

  const [saved, setSaved] = useState<SectionValues>(initialValues);
  const [draft, setDraft] = useState<SectionValues>(initialValues);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [formVersion, setFormVersion] = useState(0);
  const [pendingFields, setPendingFields] = useState<ReadonlySet<string>>(new Set());
  const [isStored, setIsStored] = useState(!startsBlank);
  const showNotice = useAppStore((state) => state.showNotice);
  const dismissNotice = useAppStore((state) => state.dismissNotice);

  // The add fields are built empty again with the form, so nothing they held is pending any more.
  const rebuildForm = (): void => {
    setFormVersion((version) => version + 1);
    setPendingFields(new Set());
  };

  const clearMessages = (): void => {
    setErrorMessage('');
    dismissNotice();
  };

  const showLists = (values: SectionValues): void => {
    setDraft(values);
    rebuildForm();
    clearMessages();
  };

  const isListsChanged = JSON.stringify(draft) !== JSON.stringify(saved) || pendingFields.size > 0;
  const roleDraft = useRoleDraft({
    stored: rolePresets,
    savedValues: saved,
    blankValues: blankValuesOf(section),
    isListsChanged,
    isSaving,
    showLists,
    clearMessages,
    showError: setErrorMessage,
  });
  const isChanged = roleDraft.isChanged;
  const isBusy = isSaving || roleDraft.isRemoving;
  const canSave = (isChanged || !isStored) && !isBusy;

  useUnsavedChangesGuard(isChanged);

  useEffect(() => {
    onUnsavedChange?.(isChanged);
    return () => onUnsavedChange?.(false);
  }, [isChanged, onUnsavedChange]);

  const handleFieldChange = (id: string, value: unknown): void => {
    setDraft((current) => ({ ...current, [id]: value }));
    clearMessages();
  };

  const handlePendingChange = (fieldId: string, hasPending: boolean): void => {
    setPendingFields((current) => withPendingField(current, fieldId, hasPending));
    if (hasPending) clearMessages();
  };

  const handleSave = async (values: SectionValues): Promise<void> => {
    setIsSaving(true);
    setErrorMessage('');
    try {
      const { values: stored, presets } = await saveRuleSection({
        section: section.id,
        values,
        expected: saved,
        preset: roleDraft.toSave,
      });
      setSaved(stored);
      setDraft(stored);
      setIsStored(true);
      roleDraft.saved(presets);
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
    const roleProblem = roleDraft.saveProblem();
    if (roleProblem !== null) {
      setErrorMessage(roleProblem);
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
    roleDraft.discard();
    setDraft(saved);
    rebuildForm();
    clearMessages();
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
          // A new key builds the form again from the draft: after a save, a discard or another role, which is
          // how the lists that keep rows of their own (pills, company rows) take the values they are given.
          <form
            className="settings-form"
            key={formVersion}
            onSubmit={handleSubmit}
            onReset={handleReset}
          >
            <div className="settings-fields">
              {starter !== undefined && (
                <>
                  <RolePicker
                    label={starter.label}
                    options={roleDraft.options}
                    onScreen={roleDraft.onScreen}
                    note={starter.note}
                    isChanged={isChanged}
                    isDisabled={roleDraft.isBlocked}
                    onChoose={roleDraft.choose}
                    onAdd={roleDraft.add}
                  />
                  <RoleDetails
                    key={roleDraft.onScreen.kind === 'none' ? 'none' : roleDraft.onScreen.id}
                    onScreen={roleDraft.onScreen}
                    name={roleDraft.name}
                    isBusy={isBusy}
                    isBlocked={roleDraft.isBlocked}
                    onNameChange={roleDraft.changeName}
                    onResetFamily={roleDraft.resetFamily}
                    onRemove={roleDraft.remove}
                  />
                </>
              )}
              {section.fields.map((field) => (
                <RuleFieldInput
                  key={field.id}
                  field={field}
                  value={draft[field.id]}
                  isDisabled={isBusy}
                  onChange={(value) => handleFieldChange(field.id, value)}
                  onPendingChange={(hasPending) => handlePendingChange(field.id, hasPending)}
                />
              ))}
            </div>
            <div className="settings-actions">
              <Button type="submit" isDisabled={!canSave}>
                {isSaving ? 'Saving…' : 'Save'}
              </Button>
              <Button type="reset" variant="quiet" isDisabled={!isChanged || isBusy}>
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
