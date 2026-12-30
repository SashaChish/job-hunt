import type { APIRoute } from 'astro';
import { MAX_CAREER_COMPANY_REQUEST_LENGTH } from '@/core/constants/limits';
import { careerCompanyStateChangeSchema } from '@/core/schemas/careerCompanies';
import { describeIssue } from '@/core/utils/errors';
import { appDatabase } from '@/server/appDatabase';
import { setCareerCompanyState } from '@/server/db/careerCompanies';
import { currentUserId } from '@/server/db/users';
import { jsonResponse, messageResponse, parseJsonBody, serverErrorResponse } from '@/server/http';

export const POST: APIRoute = async ({ request }) => {
  const parsed = await parseJsonBody(
    request,
    careerCompanyStateChangeSchema,
    MAX_CAREER_COMPANY_REQUEST_LENGTH,
  );
  if (!parsed.success)
    return messageResponse(`The company was not changed: ${describeIssue(parsed.error)}`, 400);

  try {
    const changed = await setCareerCompanyState(appDatabase(), currentUserId(), parsed.data);
    if (changed === 'unknown')
      return messageResponse('This company is not in the list of this board.', 400);
    return jsonResponse(changed);
  } catch {
    return serverErrorResponse();
  }
};
