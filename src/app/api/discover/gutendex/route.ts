import { NextResponse, type NextRequest } from 'next/server';
import { handleApiError } from '@/lib/api/errors';
import { searchGutendex } from '@/lib/book-sources/gutendex';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    await requireAuthenticatedContext();

    const { searchParams } = request.nextUrl;
    const q = searchParams.get('q') ?? undefined;
    const languages = searchParams.get('languages') ?? undefined;
    const rawPage = searchParams.get('page');
    const parsedPage = rawPage ? Number(rawPage) : 1;
    const page = Number.isInteger(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

    const result = await searchGutendex({ q, languages, page });
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}
