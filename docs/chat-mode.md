# Chat Completions 搜索协议

`search.js` 支持两种 Grok 搜索协议：

| `searchEndpoint` | HTTP 路径 | 典型场景 |
| --- | --- | --- |
| `responses`（默认） | `{apiUrl}/responses` | CPA / xAI 官方风格 agentic search；常见可用模型如 `grok-4.5` |
| `chat` | `{apiUrl}/chat/completions` | grok2api / NewAPI 等中转；常见可用模型如 `grok-4.3-fast`、`grok-4.20-fast`、`grok-4.20-0309-non-reasoning` |

配置：

```json
{
  "apiUrl": "https://your-endpoint/v1",
  "apiKey": "sk-...",
  "apiProvider": "openai-compatible",
  "searchEndpoint": "chat",
  "model": "grok-4.3-fast"
}
```

或环境变量 / CLI：

```bash
export GROK_SEARCH_ENDPOINT=chat
./scripts/search.js --search-endpoint chat --model grok-4.3-fast "query"
```

## 何时用 chat

- 中转只对 **Chat Completions** 暴露可用的联网搜索。
- 你使用的是 `grok-4.3-fast` / `grok-4.20-*` 等 chat 侧模型，而不是 CPA 的 `grok-4.5` Responses 搜索。
- `/responses` 在该中转上不可用，或 Responses 工具调用不会真正执行搜索。

注意：在许多 grok2api / NewAPI 部署上，**Responses 搜索往往只对 `grok-4.5` 一类 CPA 模型可用**；`grok-4.3-fast` 等请走 `searchEndpoint: "chat"`。

## Chat 请求体

请求发送到：

```text
{GROK_API_URL}/chat/completions
```

核心 body（openai-compatible / xai）：

```json
{
  "model": "grok-4.3-fast",
  "messages": [
    { "role": "system", "content": "..." },
    { "role": "user", "content": "..." }
  ],
  "tools": [{ "type": "web_search" }],
  "web_search": true,
  "stream": false
}
```

OpenRouter chat 路径使用 `openrouter:web_search` tool（与 Responses 路径一致的 engine 参数）。

域名 / X handle 过滤字段与 Responses 相同；CLI 仍使用 `--responses-allowed-domains` 等既有开关，它们对 chat 同样生效。

## Chat sources

解析器收集：

- `choices[0].message.content` 作为 answer；
- message / top-level `annotations` 与 `url_citation`；
- top-level `search_sources` / `sources`；
- `reasoning_content` 里的 `web_search: ...` 调用痕迹（写入 diagnostics）。

结果进入 `sources.grok`：

```json
{
  "provider": "grok-chat",
  "source_type": "citation",
  "tool": "web_search",
  "url": "https://example.com"
}
```

## 与 Responses 的差异

- Chat 不发送 `max_turns` / `reasoning`（这些是 Responses agentic 字段）。
- Diagnostics 使用 `grok_endpoint: "chat"`，以及 `chat_web_search_calls` / `chat_tool_calls`。
- Provider attempt 标签为 `grok-chat:<apiProvider>`。
- 额度降级与 Tavily/Firecrawl extra sources 行为与 Responses 相同。

## 推荐模型（搜索）

| 路径 | 推荐模型 |
| --- | --- |
| chat | `grok-4.3-fast`、`grok-4.20-fast`、`grok-4.20-0309-non-reasoning` |
| responses | CPA / 官方 agentic 可用的 `grok-4.5` 等 |

不要把 CPA 专用的 `grok-4.5` 当成 chat 默认搜索模型；也不要在只支持 chat 联网的中转上硬走 Responses。
