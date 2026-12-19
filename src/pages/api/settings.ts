import type { APIRoute } from 'astro';
import { jsonResponse, readJsonBody } from '@/core/api/http';
import { MAX_SETTINGS_REQUEST_LENGTH } from '@/core/constants/limits';
import { RULE_SECTIONS, settingsChangeSchema } from '@/core/schemas/ruleSections';
import { appDatabase } from '@/core/store/appDatabase';
import { describeIssue } from '@/core/utils/errors';
import { writeRuleSection } from '@/core/store/settings';
import { currentUserId } from '@/core/store/users';

/** Saves one section of what find_jobs.py looks for. Every other key of the rules is left as it is. */
export const POST: APIRoute = async ({ request }) => {
  const parsedChange = settingsChangeSchema.safeParse(
    await readJsonBody(request, MAX_SETTINGS_REQUEST_LENGTH),
  );
  if (!parsedChange.success)
    return jsonResponse({ message: 'The body is not a settings change.' }, 400);
  const { section, values } = parsedChange.data;
  const rule = RULE_SECTIONS.find(({ id }) => id === section);
  if (!rule) return jsonResponse({ message: 'There is no settings section with this id.' }, 400);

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
