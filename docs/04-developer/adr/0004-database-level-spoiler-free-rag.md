# ADR-0004: Database-Level Spoiler-Free RAG Enforcement

- **Status:** Accepted
- **Date:** `2026-12-30`

## Context
A defining UX pain point of existing AI book readers is accidental spoilers: when a reader at Chapter 4 asks "Who is this character?" or "Catch me up on what happened so far", standard vector similarity search retrieves passages from Chapter 18 (e.g., plot twists or conclusions) and relies solely on prompt instructions ("please don't spoil")—which LLMs frequently violate.

## Decision
Enforce spoiler prevention deterministically at the **PostgreSQL retrieval layer**:
1. Every row in `book_chunks` stores its normalized sequential position `progress_pct` (`0.0000` to `1.0000`) computed during client-side extraction.
2. The PostgreSQL RPC `match_book_chunks(query_embedding, match_count, p_book_id, p_max_progress)` applies a hard SQL filter `AND (p_max_progress IS NULL OR bc.progress_pct <= p_max_progress)` backed by `idx_book_chunks_spoiler ON book_chunks(book_id, progress_pct)`.
3. `/api/ai/catch-up` and `/api/ai/explain` (context mode) ALWAYS pass `p_max_progress = currentProgressPct`; `/api/ai/chat` supports an explicit `spoilerFree` toggle (default ON when reading a book `< 95%` complete).

## Alternatives Considered

| Option | Pros | Cons |
| :--- | :--- | :--- |
| **Prompt-only spoiler instruction** | Simpler schema | Unreliable; LLMs leak retrieved future chunks in subtle ways. |
| **Application-layer post-filtering after Top-K vector search** | No SQL RPC parameter needed | If all Top-8 vector matches happen to be from later chapters, post-filtering yields 0 results instead of retrieving the best earlier chunks. |

## Consequences

### Positive
- Mathematical guarantee (`0%` leakage): unread passages never enter the LLM prompt or token budget.
- High recall for early-book questions because PostgreSQL searches within the valid prefix `progress_pct <= currentProgressPct`.

### Negative & Mitigation
- **Very early reading progress (`< 2%`) yields very few chunks:** Mitigated by gracefully falling back to the book's metadata/synopsis + currently visible page text when `progress_pct < 0.02`.
