import { NextResponse } from 'next/server';
import { getEnvReadiness } from '@/lib/env';

export async function GET() {
  const readiness = getEnvReadiness();

  return NextResponse.json(
    {
      ok: true,
      configured: {
        supabase: readiness.supabase,
        gemini: readiness.gemini,
        providers: readiness.providers,
      },
    },
    { status: 200 }
  );
}
