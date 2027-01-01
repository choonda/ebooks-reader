import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { EmbeddingModel, LanguageModel } from 'ai';
import { AppError } from '@/lib/api/errors';
import { DEFAULT_LOCALE, normalizeLocale } from '@/lib/i18n/config';
import type { AiProvider, Locale } from '@/types/domain';

export const DEFAULT_CHAT_MODELS: Record<AiProvider, string> = {
  gemini: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
  deepseek: 'deepseek-chat',
  openrouter: 'google/gemini-2.5-flash',
};

export const SUGGESTED_MODELS_BY_PROVIDER: Record<AiProvider, string[]> = {
  gemini: ['gemini-3.5-flash-lite', 'gemini-2.5-flash', 'gemini-2.5-pro'],
  openai: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
  deepseek: ['deepseek-chat', 'deepseek-reasoner'],
  openrouter: [
    'google/gemini-2.5-flash',
    'anthropic/claude-3.5-sonnet',
    'deepseek/deepseek-chat',
  ],
};

export const GEMINI_EMBEDDING_MODEL_ID = 'gemini-embedding-001';

const DEEPSEEK_DEFAULT_BASE_URL = 'https://api.deepseek.com/v1';
const OPENROUTER_DEFAULT_BASE_URL = 'https://openrouter.ai/api/v1';

export interface ChatModelOptions {
  provider: AiProvider;
  model?: string | null;
  customBaseUrl?: string | null;
  env?: Record<string, string | undefined>;
}

export interface ChatModelHandle {
  model: LanguageModel;
  provider: AiProvider;
  modelId: string;
}

function getEnvKey(
  name: string,
  env: Record<string, string | undefined> = process.env
): string | undefined {
  const val = env[name]?.trim();
  return val && val.length > 0 ? val : undefined;
}

/**
 * Instantiates a Vercel AI SDK LanguageModel for the selected provider.
 * Throws 503 SERVICE_UNCONFIGURED when the provider's server API key is missing.
 */
export function createChatModel(options: ChatModelOptions): ChatModelHandle {
  const env = options.env ?? process.env;
  const provider = options.provider;
  const modelId = options.model?.trim() || DEFAULT_CHAT_MODELS[provider];

  if (provider === 'gemini') {
    const apiKey = getEnvKey('GOOGLE_GENERATIVE_AI_API_KEY', env);
    if (!apiKey) {
      throw new AppError(
        'SERVICE_UNCONFIGURED',
        'GOOGLE_GENERATIVE_AI_API_KEY is not configured on the server.',
        503
      );
    }
    const google = createGoogleGenerativeAI({ apiKey });
    return {
      model: google.chat(modelId) as unknown as LanguageModel,
      provider,
      modelId,
    };
  }

  if (provider === 'openai') {
    const apiKey = getEnvKey('OPENAI_API_KEY', env);
    if (!apiKey) {
      throw new AppError(
        'SERVICE_UNCONFIGURED',
        'OPENAI_API_KEY is not configured on the server.',
        503
      );
    }
    const openai = createOpenAI({
      apiKey,
      ...(options.customBaseUrl?.trim() ? { baseURL: options.customBaseUrl.trim() } : {}),
    });
    return {
      model: openai.chat(modelId) as unknown as LanguageModel,
      provider,
      modelId,
    };
  }

  if (provider === 'deepseek') {
    const apiKey = getEnvKey('DEEPSEEK_API_KEY', env);
    if (!apiKey) {
      throw new AppError(
        'SERVICE_UNCONFIGURED',
        'DEEPSEEK_API_KEY is not configured on the server.',
        503
      );
    }
    const deepseek = createOpenAI({
      name: 'deepseek',
      apiKey,
      baseURL: options.customBaseUrl?.trim() || DEEPSEEK_DEFAULT_BASE_URL,
    });
    return {
      model: deepseek.chat(modelId) as unknown as LanguageModel,
      provider,
      modelId,
    };
  }

  if (provider === 'openrouter') {
    const apiKey = getEnvKey('OPENROUTER_API_KEY', env);
    if (!apiKey) {
      throw new AppError(
        'SERVICE_UNCONFIGURED',
        'OPENROUTER_API_KEY is not configured on the server.',
        503
      );
    }
    const openrouter = createOpenAI({
      name: 'openrouter',
      apiKey,
      baseURL: options.customBaseUrl?.trim() || OPENROUTER_DEFAULT_BASE_URL,
      headers: {
        'HTTP-Referer': 'https://ebooks-reader.vercel.app',
        'X-Title': 'ebooks-reader',
      },
    });
    return {
      model: openrouter.chat(modelId) as unknown as LanguageModel,
      provider,
      modelId,
    };
  }

  throw new AppError('VALIDATION_ERROR', `Unsupported AI provider "${String(provider)}".`, 400);
}

/**
 * Locked 768-dim Gemini embedding model per ADR-0005.
 */
export function createGeminiEmbeddingModel(
  env: Record<string, string | undefined> = process.env
): EmbeddingModel {
  const apiKey = getEnvKey('GOOGLE_GENERATIVE_AI_API_KEY', env);
  if (!apiKey) {
    throw new AppError(
      'SERVICE_UNCONFIGURED',
      'GOOGLE_GENERATIVE_AI_API_KEY is required for 768-dim vector embeddings.',
      503
    );
  }
  const google = createGoogleGenerativeAI({ apiKey });
  return google.embeddingModel(GEMINI_EMBEDDING_MODEL_ID) as unknown as EmbeddingModel;
}

export async function resolveUserAiConfig(
  supabase: SupabaseClient,
  userId: string
): Promise<{
  provider: AiProvider;
  model: string;
  customBaseUrl: string | null;
  locale: Locale;
}> {
  const { data } = await supabase
    .from('user_settings')
    .select('locale, ai_provider, ai_model, custom_base_url')
    .eq('user_id', userId)
    .maybeSingle<{
      locale: string;
      ai_provider: AiProvider;
      ai_model: string;
      custom_base_url: string | null;
    }>();

  const provider: AiProvider = data?.ai_provider ?? 'gemini';
  const rawModel = data?.ai_model?.trim();
  const normalizedModel =
    provider === 'gemini' &&
    (!rawModel || rawModel === 'gemini-2.5-flash' || rawModel === 'gemini-2.0-flash')
      ? DEFAULT_CHAT_MODELS.gemini
      : rawModel || DEFAULT_CHAT_MODELS[provider];

  return {
    provider,
    model: normalizedModel,
    customBaseUrl: data?.custom_base_url ?? null,
    locale: normalizeLocale(data?.locale ?? DEFAULT_LOCALE),
  };
}
