#!/usr/bin/env node
import assert from "node:assert/strict";
import { normalizeSearchEndpoint } from "../scripts/lib/config.js";
import { buildChatBody, parseGrokChat } from "../scripts/lib/grok-chat.js";

assert.equal(normalizeSearchEndpoint("chat"), "chat");
assert.equal(normalizeSearchEndpoint("responses"), "responses");
assert.equal(normalizeSearchEndpoint("chat_completions"), "chat");
assert.equal(normalizeSearchEndpoint("completions"), "chat");
assert.throws(() => normalizeSearchEndpoint("rpc"), /searchEndpoint/);

const baseOptions = {
  platform: "",
  model: "grok-4.3-fast",
  maxTurns: 3,
  reasoningEffort: "low",
  allowedDomains: [],
  excludedDomains: [],
  includeXSearch: false,
  allowedXHandles: [],
  excludedXHandles: [],
  openRouterEngine: "auto",
};

const directBody = buildChatBody(
  "latest news",
  {
    ...baseOptions,
    allowedDomains: ["reuters.com"],
    includeXSearch: true,
    allowedXHandles: ["xai"],
  },
  { apiProvider: "openai-compatible" }
);
assert.equal(directBody.model, "grok-4.3-fast");
assert.equal(directBody.stream, false);
assert.equal(directBody.web_search, true);
assert.equal(Array.isArray(directBody.messages), true);
assert.equal(directBody.messages[0].role, "system");
assert.deepEqual(directBody.tools, [
  { type: "web_search", filters: { allowed_domains: ["reuters.com"] } },
  { type: "x_search", allowed_x_handles: ["xai"] },
]);
assert.equal(Object.hasOwn(directBody, "max_turns"), false);
assert.equal(Object.hasOwn(directBody, "reasoning"), false);

const openRouterBody = buildChatBody(
  "latest docs",
  {
    ...baseOptions,
    model: "x-ai/grok-4.1-fast",
    excludedDomains: ["reddit.com"],
    openRouterEngine: "exa",
  },
  { apiProvider: "openrouter" }
);
assert.equal(openRouterBody.model, "x-ai/grok-4.1-fast");
assert.deepEqual(openRouterBody.tools, [
  {
    type: "openrouter:web_search",
    parameters: {
      engine: "exa",
      max_results: 5,
      max_total_results: 10,
      excluded_domains: ["reddit.com"],
    },
  },
]);

const parsed = parseGrokChat({
  choices: [
    {
      message: {
        role: "assistant",
        content: "Answer with citations.",
        reasoning_content: "🔍 web_search: latest tech news\n🔍 web_search: 今日新闻",
        annotations: [
          {
            type: "url_citation",
            url_citation: { url: "https://Example.com/a/#section", title: "Official A" },
          },
        ],
      },
    },
  ],
  search_sources: [{ url: "https://example.com/b", title: "Source B" }],
  usage: { prompt_tokens: 10, completion_tokens: 5 },
});

assert.equal(parsed.text, "Answer with citations.");
assert.equal(parsed.sources.length, 2);
assert.equal(parsed.sources[0].provider, "grok-chat");
assert.equal(parsed.sources[0].source_type, "citation");
assert.equal(parsed.sources[0].url, "https://example.com/a");
assert.equal(parsed.sources[0].title, "Official A");
assert.equal(parsed.sources[1].source_type, "searched");
assert.equal(parsed.diagnostics.chat_web_search_calls, 2);
assert.equal(parsed.diagnostics.chat_tool_calls.length, 2);
assert.equal(parsed.diagnostics.usage.prompt_tokens, 10);

const empty = parseGrokChat({ choices: [{ message: { content: "" } }] });
assert.equal(empty.text, "");
assert.match(empty.diagnostics.warnings[0], /no output text/i);

console.log("chat fixtures ok");
