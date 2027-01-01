import type { AiProvider, EnvReadiness } from '@/types/domain';

const PLACEHOLDER_VALUES = new Set([
  'https://your-project-ref.supabase.co',
  'your-supabase-anon-key',
  'you@example.com',
]);

function readEnvValue(key: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const raw = env[key]?.trim();
  if (!raw || PLACEHOLDER_VALUES.has(raw)) {
    return undefined;
  }
  return raw;
}

export function getSupabasePublicConfig(env: NodeJS.ProcessEnv = process.env): {
  url: string;
  anonKey: string;
} | null {
  const url = readEnvValue('NEXT_PUBLIC_SUPABASE_URL', env);
  const anonKey = readEnvValue('NEXT_PUBLIC_SUPABASE_ANON_KEY', env);

  if (!url || !anonKey) {
    return null;
  }

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
  } catch {
    return null;
  }

  return { url, anonKey };
}

export function isSupabaseConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return getSupabasePublicConfig(env) !== null;
}

export function getAvailableAiProviders(env: NodeJS.ProcessEnv = process.env): AiProvider[] {
  const providers: AiProvider[] = [];

  if (readEnvValue('GOOGLE_GENERATIVE_AI_API_KEY', env)) {
    providers.push('gemini');
  }
  if (readEnvValue('OPENAI_API_KEY', env)) {
    providers.push('openai');
  }
  if (readEnvValue('DEEPSEEK_API_KEY', env)) {
    providers.push('deepseek');
  }
  if (readEnvValue('OPENROUTER_API_KEY', env)) {
    providers.push('openrouter');
  }

  return providers;
}

export function isGeminiConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(readEnvValue('GOOGLE_GENERATIVE_AI_API_KEY', env));
}

export function isAllowlistConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(readEnvValue('ALLOWED_EMAILS', env));
}

export function isGoogleDrivePickerConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    readEnvValue('NEXT_PUBLIC_GOOGLE_CLIENT_ID', env) &&
      readEnvValue('NEXT_PUBLIC_GOOGLE_API_KEY', env)
  );
}

export function getEnvReadiness(env: NodeJS.ProcessEnv = process.env): EnvReadiness {
  const supabase = isSupabaseConfigured(env);
  const gemini = isGeminiConfigured(env);
  const allowlist = isAllowlistConfigured(env);
  const providers = getAvailableAiProviders(env);

  const missingKeys: string[] = [];
  if (!readEnvValue('NEXT_PUBLIC_SUPABASE_URL', env)) {
    missingKeys.push('NEXT_PUBLIC_SUPABASE_URL');
  }
  if (!readEnvValue('NEXT_PUBLIC_SUPABASE_ANON_KEY', env)) {
    missingKeys.push('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  }
  if (!gemini) {
    missingKeys.push('GOOGLE_GENERATIVE_AI_API_KEY');
  }
  if (!allowlist) {
    missingKeys.push('ALLOWED_EMAILS');
  }

  return {
    supabase,
    gemini,
    allowlist,
    providers,
    missingKeys,
  };
}
