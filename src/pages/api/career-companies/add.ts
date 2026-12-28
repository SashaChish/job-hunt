import type { APIRoute } from 'astro';
import { MAX_CAREER_COMPANY_REQUEST_LENGTH } from '@/core/constants/limits';
import { careerCompanyAdditionSchema } from '@/core/schemas/careerCompanies';
import { describeIssue } from '@/core/utils/errors';
import { appDatabase } from '@/server/appDatabase';
import { addCareerCompany } from '@/server/db/careerCompanies';
import { currentUserId } from '@/server/db/users';
import { jsonResponse, readJsonBody } from '@/server/http';

export const POST: APIRoute = async ({ request }) => {
  const parsed = careerCompanyAdditionSchema.safeParse(
    await readJsonBody(request, MAX_CAREER_COMPANY_REQUEST_LENGTH),
  );
  if (!parsed.success)
    return jsonResponse(
      { message: `The company was not added: ${describeIssue(parsed.error)}` },
      400,
    );

  try {
    return jsonResponse(
      await addCareerCompany(appDatabase(), currentUserId(), parsed.data, new Date()),
    );
  } catch {
    return new Response(null, { status: 500 });
  }
};
