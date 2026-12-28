import { z } from 'zod';
import { MAX_ROLE_NAME_LENGTH } from '@/core/constants/limits';
import { rolePresetOf } from '@/core/constants/rolePresets';
import { ROLE_SECTION, type SectionValues } from '@/core/schemas/ruleSections';

const ownIdSchema = z.uuid();

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Give this role a name.')
  .max(MAX_ROLE_NAME_LENGTH, `A name has at most ${MAX_ROLE_NAME_LENGTH} characters.`);

/**
 * What a save of the Role section names: the role it stores the lists under. A family is known by its id
 * and keeps its name; a role of the owner's own is known by the id made when it was added, and has a name.
 */
export const rolePresetRefSchema = z
  .object({ id: z.string().min(1), label: nameSchema.optional() })
  .check((context) => {
    const { id, label } = context.value;
    if (rolePresetOf(id) !== undefined) {
      if (label !== undefined)
        context.issues.push({
          code: 'custom',
          message: 'A role family keeps its name.',
          input: label,
          path: ['label'],
        });
      return;
    }
    if (!ownIdSchema.safeParse(id).success)
      context.issues.push({
        code: 'custom',
        message: 'There is no role with this id.',
        input: id,
        path: ['id'],
      });
    if (label === undefined)
      context.issues.push({
        code: 'custom',
        message: 'Give this role a name.',
        input: label,
        path: ['label'],
      });
  });
export type RolePresetRef = z.infer<typeof rolePresetRefSchema>;

export const rolePresetRemovalSchema = z.object({ id: z.string().min(1) });

/** The lists of a role are the values of the Role section, so nothing maps between the form and the row. */
const listsSchema: z.ZodType<SectionValues> = ROLE_SECTION.valuesSchema;

const ownRoleSchema = z.object({
  id: z.uuid(),
  label: nameSchema,
  values: listsSchema,
});
export type StoredOwnRole = z.infer<typeof ownRoleSchema>;

/**
 * The row of the role presets: the families the owner changed, by id, and the roles of the owner's own in
 * the order they were added. A family as it came is not stored.
 */
export const storedRolePresetsSchema = z
  .object({ families: z.record(z.string(), listsSchema), own: z.array(ownRoleSchema) })
  .check((context) => {
    const { families, own } = context.value;
    for (const id of Object.keys(families)) {
      if (rolePresetOf(id) === undefined)
        context.issues.push({
          code: 'custom',
          message: 'There is no role family with this id.',
          input: families[id],
          path: ['families', id],
        });
    }
    own.forEach(({ label }, index) => {
      const isFirst = own.findIndex((role) => role.label === label) === index;
      if (!isFirst)
        context.issues.push({
          code: 'custom',
          message: 'Another role of yours has this name.',
          input: label,
          path: ['own', index, 'label'],
        });
    });
  });
export type StoredRolePresets = z.infer<typeof storedRolePresetsSchema>;

/** What no row reads as: nothing changed and nothing added. */
export const NO_ROLE_PRESETS: StoredRolePresets = { families: {}, own: [] };
