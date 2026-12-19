import type { APIRoute } from 'astro';
import { z } from 'zod';
import { refuseCrawl } from '@/core/api/crawlAccess';
import { jsonResponse, readJsonBody } from '@/core/api/http';
import { describeUnavailableDatabase } from '@/core/store/database';
import { appDatabase } from '@/core/store/appDatabase';
import { importOldFiles } from '@/core/store/importOldFiles';
import { holdsOldFiles, readOldFiles } from '@/core/store/oldFiles';
import { currentUserId } from '@/core/store/users';
import { describeProblem } from '@/core/utils/errors';

const MAX_FOLDER_REQUEST_LENGTH = 2000;
const folderRequestSchema = z.object({ folder: z.string().min(1) });

/** Brings the files of the old layout, from the folder the body names, into the database. It is done once: the tables must be empty. */
export const POST: APIRoute = async ({ request }) => {
  const refused = refuseCrawl(request);
  if (refused !== null) return refused;

  const parsed = folderRequestSchema.safeParse(
    await readJsonBody(request, MAX_FOLDER_REQUEST_LENGTH),
  );
  if (!parsed.success) return jsonResponse({ message: 'The body does not name a folder.' }, 400);

  try {
    const files = readOldFiles(parsed.data.folder);
    if (!holdsOldFiles(files))
      return jsonResponse({ message: 'The folder holds none of the old files.' }, 400);
    const result = await importOldFiles(appDatabase(), currentUserId(), files);
    if (result.kind === 'refused')
      return jsonResponse(
        { message: 'The database holds rows already. The import is done once, into empty tables.' },
        409,
      );
    return jsonResponse(result.counted);
  } catch (error) {
    if (describeUnavailableDatabase(error) !== null) throw error;
    return jsonResponse(
      { message: `The old files could not be imported: ${describeProblem(error)}` },
      400,
    );
  }
};
