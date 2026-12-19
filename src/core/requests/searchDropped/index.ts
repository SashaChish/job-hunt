import { getJson, isSuccessful } from '@/core/requests/request';
import { ROUTES } from '@/core/constants/routes';
import { droppedSearchSchema, type DroppedSearch } from '@/core/schemas/droppedSearchSchema';

const SEARCH_FAILED_MESSAGE = 'The filtered-out roles could not be searched.';

/** The filtered-out roles that match the query, as the server finds them. Throws when there is no answer to use. */
export const searchDropped = async (query: string): Promise<DroppedSearch> => {
  const response = await getJson(ROUTES.searchDropped(query));
  if (!isSuccessful(response)) throw new Error(SEARCH_FAILED_MESSAGE);

  const result = droppedSearchSchema.safeParse(response.data);
  if (!result.success) throw new Error('The answer to the search could not be read.');
  return result.data;
};
