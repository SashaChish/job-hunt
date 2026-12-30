import { ROUTES } from '@/core/constants/routes';
import { postForData } from '@/core/requests/request';
import {
  careerCompanySchema,
  type CareerCompany,
  type CareerCompanyStateChange,
} from '@/core/schemas/careerCompanies';

export const setCareerCompanyState = (change: CareerCompanyStateChange): Promise<CareerCompany> =>
  postForData({
    route: ROUTES.setCareerCompanyState,
    body: change,
    schema: careerCompanySchema,
    refusedStatuses: [400],
    failedMessage: 'The company was not changed.',
    unreadableMessage: 'The company was changed, but the server answer could not be read.',
  });
