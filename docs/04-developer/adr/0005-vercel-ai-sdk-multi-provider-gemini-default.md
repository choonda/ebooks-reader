# ADR-0005: Vercel AI SDK Multi-Provider Chat Layer with Locked 768-Dim Gemini Embeddings

- **Status:** Accepted
- **Date:** `2026-12-30`

## Context
The user wants to start with Google Gemini (cost-effective, generous free tier for both chat and embeddings) while retaining the freedom to switch chat models in `/settings` (OpenAI, DeepSeek, OpenRouter) without code changes. However, changing embedding models across an existing `pgvector` index breaks cosine similarity because vectors from different models live in incompatible spaces and dimensions (e.g., 768 vs. 1536).

## Decision
1. Use **Vercel AI SDK** (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`) behind a single server-side factory (`src/lib/ai/provider.ts`) for all streaming chat, explanation, chapter summary, and Catch Me Up endpoints.
2. Allow switching **Chat / Summary** providers (`gemini`, `openai`, `deepseek`, `openrouter`) and model names freely at runtime via `user_settings`.
3. Lock **Embeddings** in V1 to **Google Gemini 768-dimensional embeddings** (`vector(768)` in `book_chunks` and `highlights`) so switching chat models never invalidates indexed books.

## Alternatives Considered

| Option | Pros | Cons |
| :--- | :--- | :--- |
| **Hardcode Google GenAI SDK directly** | Slightly fewer packages | Painful refactor if user wants to try DeepSeek or GPT-4o-mini for Chinese prose analysis. |
| **Switch both Chat & Embedding models together** | Full vendor swap | Silently breaks vector dimensions (`768` vs `1536`) or forces wiping and re-indexing the entire library on every switch. |

## Consequences

### Positive
- Seamless hot-swapping of chat LLMs in `/settings` while preserving all existing `pgvector` indexes.
- Unified streaming SSE handling across all four providers with minimal boilerplate.

### Negative & Mitigation
- **Requires `GOOGLE_GENERATIVE_AI_API_KEY` whenever indexing or RAG retrieval is used:** Documented clearly in `.env.example`, `/api/health`, and `SetupBanner`.
