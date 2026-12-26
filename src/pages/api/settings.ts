import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/server/http';
import { MAX_SETTINGS_REQUEST_LENGTH } from '@/core/constants/limits';
import { ruleSectionOf } from '@/core/schemas/boards';
import { settingsChangeSchema } from '@/core/schemas/ruleSections';
import { appDatabase } from '@/server/appDatabase';
import { describeIssue } from '@/core/utils/errors';
import { writeRuleSection } from '@/server/db/settings';
import { currentUserId } from '@/server/db/users';

const CHANGED_ELSEWHERE_MESSAGE =
  'These settings were changed in another tab since this page was loaded. Reload the page to see them.';

/** Saves one section of what find_jobs.py looks for: the boards' switch, a board, or a general section. Every other key of the rules is left as it is. */
export const POST: APIRoute = async ({ request }) => {
  const parsedChange = settingsChangeSchema.safeParse(
    await readJsonBody(request, MAX_SETTINGS_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse({ message: 'The body is not a settings change.' }, 400);
  const { section, values, expected } = parsedChange.data;
  const rule = ruleSectionOf(section);
  if (rule === undefined)
    return jsonResponse({ message: 'There is no settings section with this id.' }, 400);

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
    );
    if (written === 'changed elsewhere')
      return jsonResponse({ message: CHANGED_ELSEWHERE_MESSAGE }, 409);
    return jsonResponse({ values: parsedValues.data });
  } catch {
    return new Response(null, { status: 500 });
  }
};
