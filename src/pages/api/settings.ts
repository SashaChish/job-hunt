import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/server/http';
import { MAX_SETTINGS_REQUEST_LENGTH } from '@/core/constants/limits';
import { ruleSectionOf } from '@/core/schemas/boards';
import { settingsChangeSchema } from '@/core/schemas/ruleSections';
import { appDatabase } from '@/server/appDatabase';
import { describeIssue } from '@/core/utils/errors';
import { writeRuleSection } from '@/server/db/settings';
import { currentUserId } from '@/server/db/users';

/** Saves one section of what find_jobs.py looks for: the boards' switch, a board, or a general section. Every other key of the rules is left as it is. */
export const POST: APIRoute = async ({ request }) => {
  const parsedChange = settingsChangeSchema.safeParse(
    await readJsonBody(request, MAX_SETTINGS_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse({ message: 'The body is not a settings change.' }, 400);
  const { section, values } = parsedChange.data;
  const rule = ruleSectionOf(section);
  if (rule === undefined)
    return jsonResponse({ message: 'There is no settings section with this id.' }, 400);

  const parsedValues = rule.valuesSchema.safeParse(values);
  if (!parsedValues.success)
    return jsonResponse({ message: describeIssue(parsedValues.error) }, 400);
  try {
    await writeRuleSection(appDatabase(), currentUserId(), rule, parsedValues.data);
    return jsonResponse({ values: parsedValues.data });
  } catch {
    return new Response(null, { status: 500 });
  }
};
