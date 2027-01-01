import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { searchMetadataCandidates } from '@/lib/book-sources/metadata';
import { requireAuthenticatedContext } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  try {
    await requireAuthenticatedContext();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim() || undefined;
    const isbn = searchParams.get('isbn')?.trim() || undefined;

    if (!q && !isbn) {
      throw new AppError('VALIDATION_ERROR', 'Provide a search query (q) or isbn.', 400);
    }

    const candidates = await searchMetadataCandidates({ query: q, isbn });
    return NextResponse.json({ candidates });
  } catch (err) {
    return handleApiError(err);
  }
}
