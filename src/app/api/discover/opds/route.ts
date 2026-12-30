import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { fetchOpdsFeed } from '@/lib/book-sources/opds';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    await requireAuthenticatedContext();

    const feedUrl = request.nextUrl.searchParams.get('url')?.trim();
    if (!feedUrl) {
      throw new AppError('VALIDATION_ERROR', 'Query parameter "url" is required.', 400, {
        field: 'url',
      });
    }

    const result = await fetchOpdsFeed(feedUrl);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
