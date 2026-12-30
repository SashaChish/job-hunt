import { ROUTES } from '@/core/constants/routes';
import { postForData } from '@/core/requests/request';
import {
  careerCompanySchema,
  type CareerCompany,
  type CareerCompanyAddition,
} from '@/core/schemas/careerCompanies';

export const addCareerCompany = (addition: CareerCompanyAddition): Promise<CareerCompany> =>
  postForData({
    route: ROUTES.addCareerCompany,
    body: addition,
    schema: careerCompanySchema,
    refusedStatuses: [400],
    failedMessage: 'The company was not added.',
    unreadableMessage: 'The company was added, but the server answer could not be read.',
  });
