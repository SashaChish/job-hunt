import { ROUTES } from '@/core/constants/routes';
import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import {
  careerCompanySchema,
  type CareerCompany,
  type CareerCompanyStateChange,
} from '@/core/schemas/careerCompanies';

const NOT_CHANGED_MESSAGE = 'The company was not changed.';

export const setCareerCompanyState = async (
  change: CareerCompanyStateChange,
): Promise<CareerCompany> => {
  const response = await postJson(ROUTES.setCareerCompanyState, change);
  if (response.status === 400) throw new Error(readMessage(response) ?? NOT_CHANGED_MESSAGE);
  if (!isSuccessful(response)) throw new Error(NOT_CHANGED_MESSAGE);

  const stored = careerCompanySchema.safeParse(response.data);
  if (!stored.success)
    throw new Error('The company was changed, but the server answer could not be read.');
  return stored.data;
};
