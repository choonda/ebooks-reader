import { NextResponse, type NextRequest } from 'next/server';
import { AppError, handleApiError } from '@/lib/api/errors';
import { createTagSchema } from '@/lib/api/schemas';
import { requireAuthenticatedContext } from '@/lib/supabase/server';
import type { Tag } from '@/types/domain';

interface TagQueryRow {
  id: string;
  name: string;
  color: string;
  highlight_tags?: Array<{ highlight_id: string }> | null;
}

export async function GET() {
  try {
    const { supabase } = await requireAuthenticatedContext();

    const { data, error } = await supabase
      .from('tags')
      .select('id, name, color, highlight_tags(highlight_id)')
      .order('name', { ascending: true });

    if (error) {
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    const tags: Tag[] = ((data ?? []) as unknown as TagQueryRow[]).map((row) => ({
      id: row.id,
      name: row.name,
      color: row.color,
      highlightCount: row.highlight_tags?.length ?? 0,
    }));

    return NextResponse.json({ tags }, { status: 200 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const { supabase, user } = await requireAuthenticatedContext();

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      throw new AppError('VALIDATION_ERROR', 'Request body must be valid JSON.', 400);
    }

    const input = createTagSchema.parse(rawBody);

    const { data, error } = await supabase
      .from('tags')
      .insert({
        user_id: user.id,
        name: input.name,
        color: input.color,
      })
      .select('id, name, color')
      .single<{ id: string; name: string; color: string }>();

    if (error) {
      if (error.code === '23505') {
        throw new AppError('CONFLICT', `Tag "${input.name}" already exists.`, 409);
      }
      throw new AppError('INTERNAL_ERROR', error.message, 500);
    }

    return NextResponse.json(
      {
        id: data.id,
        name: data.name,
        color: data.color,
        highlightCount: 0,
      } satisfies Tag,
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
