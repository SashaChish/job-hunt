import type { APIRoute } from 'astro';
import { readPdf } from '@/core/store/dayFiles';

export const GET: APIRoute = ({ params }) => {
  const pdf = readPdf(params.date ?? '');
  if (!pdf) return new Response('No PDF for this date.', { status: 404 });
  return new Response(new Uint8Array(pdf), { headers: { 'Content-Type': 'application/pdf' } });
};
