import type { APIRoute } from 'astro';
import { jsonResponse } from '@/core/api/http';
import { toRunStatus } from '@/core/domain/scriptRun';
import { isPidAlive } from '@/core/script/commands';
import { readRunsFile } from '@/core/store/runsFile';

export const GET: APIRoute = () => jsonResponse(toRunStatus(readRunsFile(), { now: new Date(), isAlive: isPidAlive }));
