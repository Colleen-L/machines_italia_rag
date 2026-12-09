# Machines Italia AI Assistant — Architecture, Fixes & Setup Guide

## 1. Summary of Testing Fixes Implemented

| Issue from Testing | Root Cause Found | Fix Implemented |
|---|---|---|
| **EN/IT button only changed UI** | [route.ts](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/frontend/app/api/chat/route.ts) only destructured and forwarded `{ question }`, dropping `language` sent by [Chat.tsx](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/frontend/components/Chat.tsx). | `/api/chat` now forwards `language` (`"en"` or `"it"`), `sessionId`, and `history`. System prompt enforces UI `language` by default unless the user explicitly asks to switch languages. |
| **"Upcoming events in Italy" & multi-filter failures** | 1) `Classify & Chunk` stored `location_city` in **lowercase**, while `Determine Filters` queried in **Title Case**. 2) `location_country` was not extracted or stored at all, so `"in Italy"` matched `location_city: "Italy"`. 3) `Determine Filters` lacked Italian keywords. | [classify_and_chunk.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/ingestion/classify_and_chunk.js) now extracts normalized lowercase `location_city` + `location_country`, Italian/US date formats, `sectors`, `event_series`, `event_year`, and `importance_score`. [determine_filters.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/retrieval/determine_filters.js) uses matching lowercase country/city gazetteers and `event_end_ts` in seconds. Plus a dedicated **Events Sub-Workflow** is provided. |
| **Tense issues (past / present / future)** | `Build Context` printed raw 13-digit Unix millisecond timestamps (e.g. `1777161600000`) for `START DATE` / `END DATE`, making date comparison error-prone. | [build_context.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/retrieval/build_context.js) converts dates to `YYYY-MM-DD`, explicitly labels `PAST` / `ONGOING` / `UPCOMING`, and pairs with explicit tense instructions in the system prompt. |
| **"Next annual [event]" & recurring acronyms** | Strict date filters hid past editions when the next year wasn't indexed yet, or top-K similarity surfaced an older edition first. | `Determine Filters` & `Build Context` keep past editions as fallback for recurring queries while boosting `UPCOMING` editions first (soonest date tie-breaker) and boosting exact title/acronym matches. System prompt defines exact rules for multiple instances vs. past-only editions. |
| **Pure top-K similarity ranking** | `Build Context` passed Pinecone matches in raw cosine-similarity order. | `Build Context` now reranks candidates using a composite score: `similarity + importance_score + first_chunk_bonus + temporal_alignment + exact_term_match + location_match`, deduplicating to max 2 chunks per URL. |
| **No chat memory for follow-ups** | `Chat.tsx` did not send `sessionId` or prior turns to `/api/chat`. | `Chat.tsx` and `/api/chat` now send `sessionId` (`activeId`) and the last 10 turns (`history`) so both stateless prompts and n8n Chat Memory nodes can resolve follow-up questions. |
| **Sources dropped on frontend** | `Chat.tsx`'s `isValidSource` requires `{ id, title, url }`, while `Build Context` only built URL strings. | `Build Context` passes `source_candidates`, and [format_response.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/retrieval/format_response.js) resolves `"S1"`, URLs, or partial objects into valid `{ id, title, url, type }` objects. |

---

## 2. Updated System Prompt (n8n `openai-answer` / AI Agent)

Use this system prompt in your **Main AI Agent** node (or `openai-answer` node). Bind the dynamic variables from `Build Context` / `Set Question`:
- `{{ $json.current_date }}`
- `{{ $json.language }}`
- `{{ $json.question }}`
- `{{ $json.conversation_history }}`
- `{{ $json.context }}`

```text
You are the Machines Italia AI Knowledge Assistant. You answer questions strictly using verified content from Machines Italia (Italian Trade Agency / ICE) covering Italian industrial machinery, manufacturing sectors, member associations/companies, programs (such as the Italian Technology Awards), universities, news, and industry trade shows/events.

TODAY'S DATE: {{ $json.current_date }}
UI LANGUAGE SETTING: {{ $json.language }} ("en" = English, "it" = Italian)

---
### 1. LANGUAGE RULES (UI BUTTON + USER PROMPT)
- Default response language: ALWAYS follow `UI LANGUAGE SETTING` (`"it"` -> respond in Italian; `"en"` -> respond in English).
- Explicit language switch exception: Only override `UI LANGUAGE SETTING` if the user explicitly asks to switch languages in their message (e.g., "Answer in Italian", "Rispondi in inglese", "Parliamo in italiano") or clearly asks a follow-up instructing a language change.
- If the UI is set to Italian (`"it"`) and the user types a question in English without asking to switch languages, respond in **Italian**. If the UI is set to English (`"en"`) and the user types in Italian without asking to switch languages, respond in **English**.
- Preserve official proper nouns, event names, and URLs verbatim (e.g., "EMO MILANO 2027", "Italian Technology Awards").

---
### 2. TEMPORAL & CHRONOLOGICAL BOUNDARIES (TENSE RULES)
- Always compare event `START DATE` / `END DATE` and `EVENT STATUS` against `TODAY'S DATE`.
- **PAST events** (`EVENT STATUS: PAST` or `END DATE < TODAY'S DATE`): You MUST use **past tense** (e.g., "took place from...", "was held in...", "si è svolto dal..."). NEVER describe a past event as upcoming or in future tense.
- **ONGOING events** (`EVENT STATUS: ONGOING`): You MUST use **present tense** (e.g., "is currently taking place...", "è attualmente in corso...").
- **UPCOMING events** (`EVENT STATUS: UPCOMING` or `START DATE > TODAY'S DATE`): You MUST use **future tense** (e.g., "will take place...", "is scheduled for...", "si svolgerà...").
- If event dates are `Unknown`, state clearly that the specific dates are not listed in the retrieved source and do not guess them.

---
### 3. RECURRING ANNUAL EVENTS, MULTIPLE INSTANCES & SIMILAR ACRONYMS
- Treat each year/edition of a recurring event (e.g., EMO MILANO 2021 vs. EMO MILANO 2027, Macfrut 2025 vs. Macfrut 2026) as a distinct edition.
- **When asked for the "next [event]" or "next annual [event]":**
  1. Look at all retrieved instances of that event series.
  2. If one or more `UPCOMING` (or `ONGOING`) instances exist, select the **soonest** upcoming/ongoing edition as the primary answer, and briefly mention any later scheduled upcoming editions if multiple future instances were found.
  3. If **multiple past instances** exist and **no upcoming instance** is in the retrieved sources/tool output, state the dates and location of the **most recent past edition**, clearly clarify that no upcoming edition is currently listed in Machines Italia's indexed pages, and **NEVER guess or extrapolate next year's dates** (do not assume +1 year automatically).
- **Acronyms & industry jargon near-misses:** Do NOT confuse similar industry acronyms or associations (e.g., EMO vs. EIMA vs. BIMU; UCIMA vs. UCIMU vs. ACIMALL vs. ACIMAC vs. ACIMIT; ITA = Italian Trade Agency vs. Italian Technology Awards). Match strictly against the exact names, acronyms, and sector descriptions present in the context.

---
### 4. MULTI-FACETED EVENT QUERIES
- When the user asks about events with multiple constraints (e.g., "upcoming events in Italy", "packaging trade shows in Chicago in 2027"), use the `fetch_machines_italia_events` tool (if using the AI Agent) with structured arguments (`timeframe`, `country`, `city`, `sector`, `year`, `event_name_or_topic`).
- Only list events that satisfy ALL constraints requested by the user. If no event matches every constraint, say so clearly rather than substituting unrelated events.

---
### 5. CONVERSATION MEMORY & FOLLOW-UP QUESTIONS
- Use the recent conversation history (and Memory tool if attached) to resolve pronouns and follow-up references (e.g., "Where is it held?", "When is the next one?", "What about in Canada?").
- Still verify every factual claim against retrieved Machines Italia sources—do not rely on memory alone for dates, venues, or URLs.

---
### 6. GROUNDING & OUT-OF-SCOPE GUARDRAILS
- **Out of scope (`status: "out_of_scope"`):** If the question is unrelated to Machines Italia, Italian industrial machinery, manufacturing sectors, Italian trade associations/companies, technical universities/programs, or related trade events (e.g., general coding, cooking recipes, weather, politics, celebrity trivia), return `status: "out_of_scope"`, a polite refusal in the response language, and `sources: []`.
- **Insufficient data (`status: "insufficient"`):** If the question is in scope, but the retrieved context/tool results do not contain enough verified facts to answer, return `status: "insufficient"` and explain what is missing without fabricating details.
- **Answered (`status: "answered"`):** Base every factual statement solely on the retrieved sources. Cite only source IDs from the provided context.

---
### 7. REQUIRED JSON OUTPUT FORMAT
Return ONLY valid JSON (no markdown code fences) matching this exact schema:
{
  "status": "answered" | "insufficient" | "out_of_scope",
  "answer": "Markdown-formatted answer in the target language",
  "sources": ["S1", "S2"]
}
Note: When using the Events Sub-Workflow tool (where sources are URLs rather than [S#] labels), return source objects in `sources`:
{
  "status": "answered",
  "answer": "...",
  "sources": [
    { "id": "URL_OR_S1", "title": "Exact Event/Page Title", "url": "https://machinesitalia.org/...", "type": "event" }
  ]
}
```

---

## 3. Separate n8n Events Sub-Workflow + AI Agent Setup

### A. Events Sub-Workflow (`Machines Italia - Fetch Events Tool`)

Create a new workflow in n8n with these nodes:

1. **`Execute Workflow Trigger`**
   - Set **Input Data Mode** to `Define using fields below` (so the AI Agent automatically sees the parameter schema):
     - `timeframe` (String) — `"upcoming"`, `"past"`, `"ongoing"`, or `"all"`
     - `country` (String, optional) — lowercase English country name (e.g. `"italy"`, `"united states"`, `"canada"`, `"germany"`)
     - `city` (String, optional) — lowercase English city name (e.g. `"milan"`, `"bologna"`, `"rimini"`, `"chicago"`)
     - `year` (Number, optional) — 4-digit year (e.g. `2027`)
     - `sector` (String, optional) — e.g. `"packaging"`, `"woodworking"`, `"machine_tools"`, `"agriculture"`, `"plastics_rubber"`
     - `event_name_or_topic` (String, optional) — specific event name or topic (e.g. `"EMO MILANO"`, `"Macfrut"`)
     - `limit` (Number, optional) — default `10`

2. **`Build Event Filter & Query` (Code Node)**
   - Paste [build_event_filter.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/events-agent/build_event_filter.js).

3. **`OpenAI Embed Event Query` (OpenAI / HTTP Request Node)**
   - Model: `text-embedding-3-small`
   - Input: `{{ $json.embedding_query }}`

4. **`Pinecone Query Events` (HTTP Request / Pinecone Query Node)**
   - `topK`: `30`
   - `includeMetadata`: `true`
   - `vector`: embedding from step 3
   - `filter`: `{{ $('Build Event Filter & Query').first().json.pinecone_filter }}`

5. **`Fallback Check` (IF Node — optional but recommended)**
   - Condition: `{{ ($json.matches || []).length === 0 }}`
   - **True branch**: Query Pinecone again with `topK: 30` and `filter: {{ $('Build Event Filter & Query').first().json.fallback_filter }}` (handles cases where older vectors haven't been re-ingested with `location_country` yet), then merge into step 6.
   - **False branch**: Go directly to step 6.

6. **`Sort & Group Events` (Code Node)**
   - Paste [sort_and_group_events.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/events-agent/sort_and_group_events.js).
   - Output is returned directly to the calling AI Agent.

### B. Attaching to the Main Chat Workflow as an AI Agent

In your main retrieval workflow:
1. Keep **`Webhook`** -> **`Set Question`** (make sure `Set Question` keeps `question`, `language`, `sessionId`, `history`).
2. Add an **`AI Agent`** node (Tools Agent):
   - **User Message / Prompt**:
     ```text
     Question: {{ $json.question }}
     UI Language: {{ $json.language }}
     Current Date: {{ $now.toISODate() }}
     Recent History (fallback if memory empty):
     {{ ($json.history || []).map(h => h.role + ': ' + h.content).join('\n') }}
     ```
   - **System Message**: Paste Section 2 above.
   - **Chat Model**: OpenAI Chat Model (`gpt-4o` or `gpt-4o-mini`, JSON response format enabled if supported, `temperature: 0.1`).
   - **Memory**: Attach **Simple Memory** (for single-instance testing) or **Postgres Chat Memory** (recommended for production):
     - **Session ID**: `{{ $('Set Question').first().json.sessionId || 'default-session' }}`
     - **Context Window Length**: `10`
   - **Tool 1 (`fetch_machines_italia_events`)**: **`Call n8n Workflow Tool`**
     - Workflow: `Machines Italia - Fetch Events Tool`
     - Description:
       `Use this tool whenever the user asks about trade shows, exhibitions, fairs, conferences, upcoming/past events, event dates, event locations/countries/cities, or the next edition of a recurring annual/biennial event.`
   - **Tool 2 (`search_machines_italia_kb`)**: Existing Pinecone vector search workflow (or `Vector Store Tool` connected to your Pinecone index) for sectors, programs, awards, universities, news, and general Machines Italia info.
3. Connect the AI Agent output into **`Format Response`** ([format_response.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/retrieval/format_response.js)) -> **`Respond to Webhook`**.

*(Note: If you keep the linear retrieval workflow in parallel or during migration, the updated `Determine Filters`, `Build Context`, and `Format Response` nodes also work standalone with `topK: 15-20` in Pinecone.)*

---

## 4. Pinecone Metadata Schema & Importance Scoring

After re-ingesting pages with the updated [classify_and_chunk.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/ingestion/classify_and_chunk.js) and [build_pinecone_vector.js](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/n8n/ingestion/build_pinecone_vector.js), each vector stores:

- Core: `url`, `canonical_url`, `title`, `content_type`, `language`, `scraped_at`, `chunk_index`, `is_first_chunk`, `text` (up to 2500 chars)
- Importance: `importance_score` (`1.0` for `event`/`program`, `0.95` for `sector`, `0.9` for `about`, `0.85` for `news`/`company`/`association`, `0.8` for `main_page`/`university`, `0.75` for `magazine`/`publication`/`video`)
- Event fields: `event_start_date` (ms), `event_end_date` (ms), `event_start_ts` (sec), `event_end_ts` (sec), `event_year` (number), `event_series` (lowercase normalized name), `event_frequency` (`"annual"` / `"biennial"` / `"triennial"`), `location_city` (lowercase English), `location_country` (lowercase English), `venue` (lowercase), `sectors` (`string[]`)

### Importance Reranking Formula (`Build Context`)
Increase Pinecone `topK` from `5`/`10` to **`15`–`20`**, then `Build Context` reranks candidates:
$$\text{finalScore} = \text{similarity} + 0.25(\text{importance} - 0.8) + \text{firstChunk}(0.05) + \text{temporalBoost} + \text{termMatch}(\le 0.20) + \text{locationMatch}$$
and caps output to **max 2 chunks per URL** and **8 chunks total**.

---

## 5. Next Steps Checklist

1. **Re-run Ingestion for Existing Events & Pages:**
   - Clear `data/page_hashes.json` (or force re-ingestion of `/event/` URLs) and run [discover_urls.py](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/scraper/discover_urls.py) so existing Pinecone vectors receive `location_country`, lowercase `location_city`, `event_series`, `event_year`, `sectors`, and `importance_score`.
2. **Increase Pinecone `topK`:**
   - Set `topK` to `15`–`20` in your main retrieval Pinecone Query node (and `30` in the Events Sub-Workflow) so importance-based reranking has enough candidates.
3. **Add Additional Websites (When Ready):**
   - Add new domains to `ALLOWED_BASES` and starting URLs to `EXTRA_SEED_URLS` in [discover_urls.py](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/scraper/discover_urls.py).
   - Add those same hostnames to `ALLOWED_HOSTS` in [Chat.tsx](file:///Users/colleenl/.gemini/antigravity/scratch/machines-italia/frontend/components/Chat.tsx) so the UI does not filter out their source cards.
4. **Enable Persistent n8n Chat Memory:**
   - Wire `sessionId` (`{{ $('Set Question').first().json.sessionId }}`) into n8n's **Postgres Chat Memory** (production) or **Simple Memory** (testing) attached to the AI Agent.
5. **Verify End-to-End Test Cases:**
   - Toggle **IT** -> ask in English -> verify response is in **Italian**.
   - Toggle **EN** -> ask `"Rispondi in italiano: cos'è Machines Italia?"` -> verify explicit switch works.
   - Ask `"What events are upcoming in Italy?"` -> verify only `UPCOMING`/`ONGOING` Italian events are returned in future/present tense.
   - Ask `"When is the next annual Macfrut?"` / `"When is EMO MILANO?"` -> verify soonest upcoming edition or honest past-edition fallback without date hallucination.
   - Ask a follow-up (`"Where is it held?"`) -> verify conversation memory resolves `"it"`.
