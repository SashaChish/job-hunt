import { ROUTES } from '@/core/constants/routes';
import { isSuccessful, postJson, readMessage } from '@/core/requests/request';
import {
  careerCompanySchema,
  type CareerCompany,
  type CareerCompanyAddition,
} from '@/core/schemas/careerCompanies';

const NOT_ADDED_MESSAGE = 'The company was not added.';

export const addCareerCompany = async (addition: CareerCompanyAddition): Promise<CareerCompany> => {
  const response = await postJson(ROUTES.addCareerCompany, addition);
  if (response.status === 400) throw new Error(readMessage(response) ?? NOT_ADDED_MESSAGE);
  if (!isSuccessful(response)) throw new Error(NOT_ADDED_MESSAGE);

  const stored = careerCompanySchema.safeParse(response.data);
  if (!stored.success)
    throw new Error('The company was added, but the server answer could not be read.');
  return stored.data;
};
