# grok-search

[简体中文](README.md) | **English**

`grok-search` is a general-purpose AI agent skill / script bundle that provides three web access capabilities through small Node.js scripts:

- **Search**: use Responses or Chat Completions with Grok / OpenRouter / compatible endpoints, plus independent Tavily / Firecrawl sources in parallel.
- **Fetch**: fetch readable content from a concrete URL, preferring Tavily / Firecrawl and falling back to keyless Direct Fetch.
- **Map**: discover candidate URLs on a website, preferring Tavily Map and falling back to lightweight Direct Map.

## Requirements

- Node.js `>=18.17`
- Run `npm install` once to install the `undici` transport dependency
- `GROK_API_URL` and `GROK_API_KEY` for `search.js`

## Quick Start

Install dependencies once, then run scripts from the project root:

```bash
npm install
./scripts/search.js "latest Node.js LTS"
./scripts/fetch.js https://example.com
./scripts/map.js https://docs.example.com --limit 20
```

## Agent setup wizard

**Interactive install flow for agents.** When the user asks to install/configure/setup grok-search, follow these steps in order. Do not invent the protocol or model for them, and never echo a full API key in chat.

Call the skill root `SKILL_ROOT` (for example `~/.claude/skills/grok-search` or this repo). Config file:

```text
~/.config/grok-search/config.json
```

### Step 0 — Self-check (before asking)

| Check | How | Pass |
| --- | --- | --- |
| Node.js | `node -v` | `>= 18.17` |
| Skill tree | `ls "$SKILL_ROOT/scripts/search.js"` | file exists |
| Dependencies | `test -d "$SKILL_ROOT/node_modules/undici"` | present; else `npm install` in `SKILL_ROOT` |
| Existing config | read `~/.config/grok-search/config.json` if any | note `apiUrl` / masked `apiKey` / `searchEndpoint` / `model` |
| Proxy (optional) | `HTTP(S)_PROXY` / `ALL_PROXY` / `GROK_PROXY` | only ask later if network fails |

Stop for Node upgrades or `npm install` failures. If config already looks complete, summarize it and ask whether to overwrite or change one field. Then brief the user and go to step 1.

### Step 1 — Ask search protocol

1. **`chat` (grok2api / NewAPI)** → `{apiUrl}/chat/completions`; models like `grok-4.3-fast`, `grok-4.20-fast`, `grok-4.20-0309-non-reasoning`.  
2. **`responses` (CPA / xAI-style)** → `{apiUrl}/responses`; on many relays only CPA models such as `grok-4.5` actually search.

If the user is unsure: grok2api/NewAPI/relay → suggest **`chat`**; CPA/official xAI/`grok-4.5` Responses → suggest **`responses`**.

### Step 2 — Collect apiUrl and apiKey

- `apiUrl`: base only — no `/chat/completions` or `/responses` suffix.  
- `apiKey`: bearer / `sk-...` — store to disk, show only a mask in chat.  
- `apiProvider`: `openrouter` if URL contains `openrouter`, `xai` if `api.x.ai`, else `openai-compatible`.

### Step 3 — Ask model

| Protocol | Suggested models |
| --- | --- |
| `chat` | `grok-4.3-fast` (default suggestion), `grok-4.20-fast`, `grok-4.20-0309-non-reasoning` |
| `responses` | often `grok-4.5` on CPA relays; use the provider’s real model id |

Do not default chat to CPA `grok-4.5`. Do not force `responses` + fast models on chat-only relays.

### Step 4 — Write config

```bash
mkdir -p ~/.config/grok-search
chmod 700 ~/.config/grok-search
```

Write `~/.config/grok-search/config.json` with mode `600`.

**chat / grok2api:**

```json
{
  "apiUrl": "https://user-base/v1",
  "apiKey": "user-key",
  "apiProvider": "openai-compatible",
  "searchEndpoint": "chat",
  "model": "grok-4.3-fast",
  "defaultExtra": 6,
  "sourceChars": 400
}
```

**responses:**

```json
{
  "apiUrl": "https://user-base/v1",
  "apiKey": "user-key",
  "apiProvider": "openai-compatible",
  "searchEndpoint": "responses",
  "model": "grok-4.5",
  "responsesMaxTurns": 3,
  "responsesReasoningEffort": "low",
  "defaultExtra": 6,
  "sourceChars": 400
}
```

Confirm protocol, model, masked key, and path.

### Step 5 — Ask whether to test

- **No** → report path + sample command; **setup complete**.  
- **Yes** → step 6.

### Step 6 — Connectivity test

```bash
node "$SKILL_ROOT/scripts/search.js" --no-extra "latest news"
```

**Success:** exit `0`, no `error`, `diagnostics.grok_endpoint` matches the chosen protocol, non-empty `answer.text`. Prefer `sources.grok.length >= 1` or search-call counters > 0; if the answer is clearly live but citations are missing, pass with a warning.

**Failure:** do not blindly retry; use step 7 and ask the user for the missing fix.

### Step 7 — Failure branches

| Symptom | Likely cause | Ask / do |
| --- | --- | --- |
| URL/key missing codes | wrong config path | re-check `~/.config/grok-search/config.json` |
| `HTTP 401` / `403` | bad key | new key for this `apiUrl` |
| `HTTP 404` on chat/responses path | wrong protocol or `/v1` | confirm protocol + base URL |
| `HTTP 422` / tool unsupported | model/endpoint mismatch | switch protocol or model |
| `model_not_found` | wrong model id | copy exact id from the gateway |
| `402` / quota exhausted | billing | top up; optional Tavily extras |
| `429` | rate limit | wait / proxy / other channel |
| timeout / network | proxy | `GROK_PROXY=...` or `off` |
| success JSON but “cannot browse” | search not enabled | align endpoint + model; confirm gateway web search |
| empty chat/responses body | upstream empty | change model/protocol and retest |

After each fix, ask before retesting. Avoid infinite loops; ask for gateway model + web-search capability (never the key).

### Done checklist

- [ ] Node `>=18.17`, deps installed  
- [ ] config `600` with matching `searchEndpoint` + `model`  
- [ ] optional test passed with correct `grok_endpoint`  
- [ ] full API key never printed in chat  

### Minimal commands after setup

```bash
node "$SKILL_ROOT/scripts/search.js" --no-extra "query"
node "$SKILL_ROOT/scripts/fetch.js" https://example.com
node "$SKILL_ROOT/scripts/map.js" https://example.com --limit 5
```

## Use With pi (Example)

Clone or copy this directory into your pi skills location, then enable the skill through `SKILL.md`.

The commands are still direct script invocations:

```bash
./scripts/search.js "latest Node.js LTS"
./scripts/fetch.js https://example.com
./scripts/map.js https://docs.example.com --limit 20
```

Other agent harnesses can use the same pattern: read `SKILL.md`, then run `scripts/search.js`, `scripts/fetch.js`, or `scripts/map.js` when needed.

## Documentation

- [Architecture](docs/architecture.md)
- [Features](docs/features.md)
- [Responses search protocol](docs/responses-mode.md)
- [Chat Completions search protocol](docs/chat-mode.md)
- [Smoke tests](docs/smoke-tests.md)
- [Public benchmark](docs/benchmark.md)
- [Evaluation methodology research](docs/web-search-evaluation-research.md)

## Configuration

Recommended: keep long-lived keys in:

```text
~/.config/grok-search/config.json
```

Copy the example config first:

```bash
mkdir -p ~/.config/grok-search
cp config.example.json ~/.config/grok-search/config.json
chmod 600 ~/.config/grok-search/config.json
```

Full configuration example:

```json
{
  "apiUrl": "https://api.x.ai/v1",
  "apiKey": "your-grok-api-key",
  "apiProvider": "xai",
  "searchEndpoint": "responses",
  "model": "grok-4.3",
  "responsesMaxTurns": 3,
  "responsesReasoningEffort": "low",
  "responsesAllowedDomains": [],
  "responsesExcludedDomains": [],
  "responsesIncludeXSearch": false,
  "responsesAllowedXHandles": [],
  "responsesExcludedXHandles": [],
  "responsesOpenRouterEngine": "auto",
  "defaultExtra": 6,
  "sourceChars": 400,
  "tavilyApiKey": "",
  "tavilyApiUrl": "https://api.tavily.com",
  "firecrawlApiKey": "",
  "firecrawlApiUrl": "https://api.firecrawl.dev/v2",
  "outputDir": ""
}
```

Common configuration rules:

- `apiUrl` is the API base URL. The script requests `{apiUrl}/responses` or `{apiUrl}/chat/completions`; do not include those path suffixes in `apiUrl`.
- `searchEndpoint` selects the search protocol:
  - `responses` (default): CPA / xAI-style agentic search; commonly used with models such as `grok-4.5`.
  - `chat`: Chat Completions + `web_search`, for grok2api / NewAPI-style relays; recommended models include `grok-4.3-fast`, `grok-4.20-fast`, and `grok-4.20-0309-non-reasoning`.
- `apiProvider` accepts exactly one value:
  - `xai`: the official xAI endpoint, using `web_search` with optional `x_search`.
  - `openrouter`: the OpenRouter endpoint, using `openrouter:web_search`; `responsesOpenRouterEngine` selects its search engine.
  - `openai-compatible`: a relay, proxy, or compatible service that supports xAI-style Responses and/or Chat Completions `web_search`.
- When `apiProvider` is omitted, it is inferred from the URL: URLs containing `openrouter` use `openrouter`, URLs containing `api.x.ai` use `xai`, and all others use `openai-compatible`. Set it explicitly for relay services to avoid selecting the wrong request format.
- `model` must be an ID supported by that endpoint. On many relays, **Responses search only works for CPA `grok-4.5`**; use chat with `grok-4.3-fast` and friends for search, not CPA `grok-4.5` as the chat default. `responsesMaxTurns` is an integer of at least 1 (responses only). Common `responsesReasoningEffort` values are `low`, `medium`, and `high`, but support depends on the selected model and provider.
- `responsesAllowedDomains`, `responsesExcludedDomains`, `responsesAllowedXHandles`, and `responsesExcludedXHandles` are arrays and may contain multiple values, for example `["github.com", "docs.python.org"]`. The allowed and excluded forms of the same filter are mutually exclusive. In environment variables, separate multiple values with commas. These filters also apply on the chat path.
- `responsesOpenRouterEngine` accepts `auto`, `native`, `exa`, `firecrawl`, `parallel`, or `perplexity`, and only applies when `apiProvider` is `openrouter`.
- `tavilyApiKey` is optional. `firecrawlApiKey` may also be empty to use Firecrawl Keyless. An empty `outputDir` uses `~/.cache/grok-search/outputs/`.

For OpenRouter, replace the core fields with:

```json
{
  "apiUrl": "https://openrouter.ai/api/v1",
  "apiKey": "your-openrouter-api-key",
  "apiProvider": "openrouter",
  "searchEndpoint": "responses",
  "model": "your-openrouter-model-id",
  "responsesOpenRouterEngine": "auto"
}
```

For a grok2api / NewAPI chat-side search relay:

```json
{
  "apiUrl": "https://your-endpoint.example/v1",
  "apiKey": "your-api-key",
  "apiProvider": "openai-compatible",
  "searchEndpoint": "chat",
  "model": "grok-4.3-fast"
}
```

For a Responses-compatible relay, replace the core fields with:

```json
{
  "apiUrl": "https://your-endpoint.example/v1",
  "apiKey": "your-api-key",
  "apiProvider": "openai-compatible",
  "searchEndpoint": "responses",
  "model": "the-model-id-supported-by-your-endpoint"
}
```

Then edit the copied file with your real keys. Environment variables still take priority over the config file, which is useful for one-off overrides and CI.

This project does **not** auto-load `.env` files. If you prefer env vars, export them in your shell yourself.

Related docs:

- [Architecture](docs/architecture.md)
- [Features](docs/features.md)
- [Responses search protocol](docs/responses-mode.md)
- [Chat Completions search protocol](docs/chat-mode.md)
- [Smoke tests](docs/smoke-tests.md)

### Proxy

Node's native `fetch` does not reliably honor terminal proxy variables by default. These scripts install an `undici` `EnvHttpProxyAgent` automatically when proxy environment variables are present, so outbound requests use your terminal proxy setup.

Supported variables:

- `HTTP_PROXY` / `http_proxy`
- `HTTPS_PROXY` / `https_proxy`
- `ALL_PROXY` / `all_proxy`
- `NO_PROXY` / `no_proxy`
- `GROK_PROXY` to explicitly set one proxy URL for this tool, or `GROK_PROXY=off` to force direct connections

`NO_PROXY` is honored, and loopback hosts (`localhost`, `127.0.0.1`, `::1`) are always added to the bypass list.

| Environment variable | Config key | Required | Used by | Notes |
| --- | --- | --- | --- | --- |
| `GROK_API_URL` | `apiUrl` | Yes for search | `search.js` | API base URL. |
| `GROK_API_KEY` | `apiKey` | Yes for search | `search.js` | API key for `GROK_API_URL`. |
| `GROK_API_PROVIDER` | `apiProvider` | No | `search.js` | Selects the tool request format, not an additional search source. Accepts `xai`, `openrouter`, or `openai-compatible`; inferred from the URL when omitted. |
| `GROK_SEARCH_ENDPOINT` | `searchEndpoint` | No | `search.js` | `responses` (default) or `chat`. |
| `GROK_MODEL` | `model` | No | `search.js` | Defaults to `grok-4.3`; chat search commonly uses `grok-4.3-fast`. |
| `GROK_RESPONSES_MAX_TURNS` | `responsesMaxTurns` | No | Responses | Responses agentic turn limit. Default: `3`. |
| `GROK_RESPONSES_REASONING_EFFORT` | `responsesReasoningEffort` | No | Responses | Default: `low`. |
| `GROK_RESPONSES_ALLOWED_DOMAINS` | `responsesAllowedDomains` | No | Responses / Chat | Comma-separated domain allow-list, max 5; mutually exclusive with excluded domains. |
| `GROK_RESPONSES_EXCLUDED_DOMAINS` | `responsesExcludedDomains` | No | Responses / Chat | Comma-separated domain deny-list, max 5; mutually exclusive with allowed domains. |
| `GROK_RESPONSES_INCLUDE_X_SEARCH` | `responsesIncludeXSearch` | No | Responses / Chat | Enables direct xAI `x_search`. Default: `false`. |
| `GROK_RESPONSES_ALLOWED_X_HANDLES` | `responsesAllowedXHandles` | No | Responses / Chat | X handle allow-list; mutually exclusive with excluded handles. |
| `GROK_RESPONSES_EXCLUDED_X_HANDLES` | `responsesExcludedXHandles` | No | Responses / Chat | X handle deny-list; mutually exclusive with allowed handles. |
| `GROK_RESPONSES_OPENROUTER_ENGINE` | `responsesOpenRouterEngine` | No | OpenRouter | `auto`, `native`, `exa`, `firecrawl`, `parallel`, or `perplexity`. Default: `auto`. |
| `GROK_DEFAULT_EXTRA` | `defaultExtra` | No | `search.js` | Combined Tavily/Firecrawl source target. Default: `6`. |
| `GROK_SOURCE_CHARS` | `sourceChars` | No | `search.js` | Per-source stdout snippet limit. Default: `400`; `0` omits snippets. |
| `TAVILY_API_KEY` | `tavilyApiKey` | No | `search.js`, `fetch.js`, `map.js` | Enables Tavily Search/Extract/Map. Without it, search/fetch still use Firecrawl Keyless and map uses Direct Map. |
| `TAVILY_API_URL` | `tavilyApiUrl` | No | Tavily paths | Defaults to `https://api.tavily.com`. |
| `FIRECRAWL_API_KEY` | `firecrawlApiKey` | No | `search.js`, `fetch.js` | Optional. Uses Firecrawl Keyless when absent; a key provides account-scoped credits and higher rate limits. |
| `FIRECRAWL_API_URL` | `firecrawlApiUrl` | No | Firecrawl paths | Defaults to `https://api.firecrawl.dev/v2`. |
| `GROK_OUTPUT_DIR` | `outputDir` | No | all scripts | Overrides long-output storage. Default: `~/.cache/grok-search/outputs/`. |
| `GROK_DEBUG` | — | No | all scripts | Env only. `true` prints retry/cleanup/proxy debug logs to stderr. |
| `GROK_PROXY` | — | No | all scripts | Env only. Explicit proxy URL for this tool, or `off`/`direct` to disable proxy use. |

OpenRouter uses the `openrouter:web_search` server tool and does not append `:online` to model names.

## Output Schema

This version uses command-native JSON output. This is a **breaking change** from the older `ok`/`kind` style envelope.

On failure, every script returns:

```json
{
  "error": {
    "message": "...",
    "code": "FETCH_ERROR"
  },
  "diagnostics": {
    "warnings": [],
    "provider_attempts": []
  }
}
```

On success, provider attempts, warnings, timestamps, and command options live under `diagnostics`.

## Search

```bash
./scripts/search.js "What changed in the latest Node.js LTS?"
./scripts/search.js --search-endpoint chat --model grok-4.3-fast "latest news"
./scripts/search.js --platform GitHub "pi coding agent search skill"
./scripts/search.js --extra 10 "latest pi coding agent docs"
./scripts/search.js --no-extra "query"
./scripts/search.js --source-chars 200 "query"
./scripts/search.js --full-sources "debug provider raw"
./scripts/search.js --responses-openrouter-engine exa "strict web-only query"
./scripts/search.js --responses-x-search --responses-allowed-x-handles xai,OpenAI "query"
```

`search.js` selects the Grok protocol with `searchEndpoint` / `--search-endpoint`:

- `responses` (default): `{GROK_API_URL}/responses`, CPA / xAI-style agentic search (commonly `grok-4.5`)
- `chat`: `{GROK_API_URL}/chat/completions`, for grok2api / NewAPI (`grok-4.3-fast`, `grok-4.20-fast`, `grok-4.20-0309-non-reasoning`)

On success it returns:

- `answer.text`, `answer.chars`, `answer.original_chars`, `answer.truncated`, `answer.full_path`
- `sources.grok`, `sources.extra`, and `sources.merged` compact source cards
- `sources.raw_path` when full source/provider raw data is stored on disk
- `sources.raw` only when `--full-sources` is used
- `diagnostics.grok_endpoint` (`responses` or `chat`), `diagnostics.usage` / `diagnostics.cost_usd` when supplied by the provider, `diagnostics.warnings`, `diagnostics.provider_attempts`, `diagnostics.options`, and `diagnostics.searched_at`

By default the command starts Grok (Responses or Chat), Tavily Search when configured, and Firecrawl Search in parallel. Tavily and Firecrawl remain independent evidence channels and are never injected into Grok input.

`--extra N` is the combined Tavily/Firecrawl target, defaulting to `6`. Both providers split the target evenly, with odd counts favoring Tavily. Without a Tavily key, Firecrawl Keyless receives the full target. `--no-extra` strictly disables both external search channels.

When Grok explicitly reports exhausted quota and extra sources are available, the command returns a degraded success with `diagnostics.degraded: true`. The visible answer states that it contains raw Tavily/Firecrawl results, while `diagnostics.grok_error` preserves the redacted upstream quota error. Authentication, protocol, and generic service failures do not trigger this fallback.

Firecrawl Keyless includes 1,000 credits per month and additional undisclosed daily IP limits. A free API key keeps the same monthly credits but provides higher rate limits, account-scoped usage, and access to more endpoints.

Source cards intentionally do not include long `description` or `content` fields. They use short `snippet` fields, with full raw data available through `sources.raw_path`.

## Fetch

```bash
./scripts/fetch.js https://example.com
./scripts/fetch.js --provider direct https://example.com
```

Default fetch output is a 12,000-character preview. Use `--max-chars 50000` only for an explicit deep read after the preview is useful.

```bash
./scripts/fetch.js --max-chars 50000 https://example.com
```

Provider order for `--provider auto`:

```text
Tavily Extract -> Firecrawl Scrape -> Direct Fetch
```

Direct Fetch is a best-effort fallback for normal HTTP(S) text pages. It strips simple HTML, formats JSON when possible, records redirects, and rejects binary/attachment/oversized responses.

Firecrawl Scrape uses Keyless without a key and automatically sends a Bearer token when `FIRECRAWL_API_KEY` is configured. The active mode is exposed as `diagnostics.firecrawl_auth_mode`.

Successful fetch output uses `content.text`, `content.chars`, `content.original_chars`, `content.truncated`, and `content.full_path`, with provider details under `diagnostics`.

## Map

```bash
./scripts/map.js https://docs.example.com --limit 20
./scripts/map.js --provider direct https://docs.example.com
./scripts/map.js https://docs.example.com --instructions "only API reference pages" --max-depth 2
```

Provider order for `--provider auto`:

```text
Tavily Map -> Direct Map
```

Without `TAVILY_API_KEY`, Tavily Map is unavailable and `map.js` falls back to Direct Map. Direct Map only checks same-site `/sitemap.xml`, then same-domain links on the homepage. It ignores `--instructions` and supports only `--max-depth 1`.

Successful map output uses `urls` for discovered URLs. Provider, response time, ignored instructions, warnings, attempts, and options live under `diagnostics`.

## Output Files

All scripts keep stdout as complete JSON. Long text fields are returned as previews, and the full content is written to:

```text
~/.cache/grok-search/outputs/
```

Set `GROK_OUTPUT_DIR` to override this path. Each run performs best-effort cleanup of `grok-search-*` files older than 30 days inside the output directory.

Read these paths only when the preview is not enough:

- `answer.full_path` for full search answers
- `content.full_path` for full fetched page text
- `sources.raw_path` for full source/provider raw data

## Smoke Tests

No key required:

```bash
./scripts/fetch.js --provider direct https://example.com
./scripts/map.js --provider direct https://example.com --limit 5
node tests/sources.test.js
node tests/proxy.test.js
node tests/responses.test.js
node tests/chat.test.js
node tests/argv.test.js
```

Search requires Grok configuration:

```bash
export GROK_API_URL="https://your-openai-compatible-endpoint/v1"
export GROK_API_KEY="your-key"
./scripts/search.js "What changed in the latest Node.js LTS?"
# chat / grok2api example
export GROK_SEARCH_ENDPOINT=chat
export GROK_MODEL=grok-4.3-fast
./scripts/search.js --no-extra "latest news"
```

## Common Errors

- `GROK_API_URL 未配置`: set `GROK_API_URL` before using `search.js`.
- `GROK_API_KEY 未配置`: set `GROK_API_KEY` before using `search.js`.
- `GROK_QUOTA_EXHAUSTED`: Grok quota is exhausted and extras are disabled, or neither Tavily nor Firecrawl produced a usable fallback result.
- `TAVILY_API_KEY 未配置`: explicit `--provider tavily` was requested without a Tavily key.
- Direct Fetch returns binary/attachment errors: the URL is not a text page or is too large for the direct fallback.
- Direct Map returns few or zero URLs: the site may rely on JavaScript, hide links, or have no public sitemap.

## Scope

First-version scope includes:

- `search.js`
- `search.js --extra N`
- `fetch.js` with Direct Fetch fallback
- `map.js` with Direct Map fallback
- long-output previews and full-output files
- `SKILL.md`
- `references/planning.md`
- smoke/fixture tests

Out of scope:

- Browser rendering
- PDF/image/archive parsing
- Cookies, login, or anti-bot bypass
- MCP server state such as `get_sources`
- CLI packaging or build steps

## Acknowledgements And Origin

This repository ([Autsunset/grok-search](https://github.com/Autsunset/grok-search)) continues the JS skill form from [BlueOcean223/grok-search](https://github.com/BlueOcean223/grok-search), and adds Chat Completions search for grok2api / NewAPI.

Upstream JS skill project:

- [BlueOcean223/grok-search](https://github.com/BlueOcean223/grok-search)

Earlier Python / MCP design source:

- [GuDaStudio/GrokSearch](https://github.com/GuDaStudio/GrokSearch/)

Thanks to [BlueOcean223](https://github.com/BlueOcean223/grok-search) and GuDaStudio for the original projects and design. This project keeps the core search/fetch/site-map ideas as **plain JS, directly runnable scripts** for agent skill distribution.

This project is shared with the [Linux.do community](https://linux.do/).

## License

This project is released under the MIT License. See [LICENSE](LICENSE).

The original project is also MIT-licensed. The original copyright notice is preserved in `LICENSE` to comply with the MIT License.
