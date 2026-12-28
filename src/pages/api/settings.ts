import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/server/http';
import { MAX_SETTINGS_REQUEST_LENGTH } from '@/core/constants/limits';
import { ruleSectionOf } from '@/core/schemas/boards';
import { ROLE_SECTION } from '@/core/schemas/ruleSections';
import { settingsChangeSchema } from '@/core/schemas/settingsChange';
import { appDatabase } from '@/server/appDatabase';
import { describeIssue } from '@/core/utils/errors';
import { writeRuleSection } from '@/server/db/settings';
import { currentUserId } from '@/server/db/users';

const CHANGED_ELSEWHERE_MESSAGE =
  'These settings were changed in another tab since this page was loaded. Reload the page to see them.';
const NOT_UNDER_A_ROLE_MESSAGE = 'Only the Role section is saved under a role.';

export const POST: APIRoute = async ({ request }) => {
  const parsedChange = settingsChangeSchema.safeParse(
    await readJsonBody(request, MAX_SETTINGS_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse({ message: 'The body is not a settings change.' }, 400);
  const { section, values, expected, preset } = parsedChange.data;
  const rule = ruleSectionOf(section);
  if (rule === undefined)
    return jsonResponse({ message: 'There is no settings section with this id.' }, 400);
  if (preset !== undefined && rule.id !== ROLE_SECTION.id)
    return jsonResponse({ message: NOT_UNDER_A_ROLE_MESSAGE }, 400);

  const parsedValues = rule.valuesSchema.safeParse(values);
  if (!parsedValues.success)
    return jsonResponse({ message: describeIssue(parsedValues.error) }, 400);
  try {
    const written = await writeRuleSection(
      appDatabase(),
      currentUserId(),
      rule,
      parsedValues.data,
      expected,
      preset,
    );
    if (written === 'changed elsewhere')
      return jsonResponse({ message: CHANGED_ELSEWHERE_MESSAGE }, 409);
    if (written === 'saved') return jsonResponse({ values: parsedValues.data });
    if ('refusal' in written) return jsonResponse({ message: written.refusal }, 400);
    return jsonResponse({ values: parsedValues.data, presets: written.saved });
  } catch {
    return new Response(null, { status: 500 });
  }
};
