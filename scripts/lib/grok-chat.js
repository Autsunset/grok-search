import { authHeaders, requestJson } from "./providers.js";
import { getLocalTimeContext, platformPrompt } from "./context.js";
import { searchPrompt } from "./prompts.js";
import { normalizeSourceUrl } from "./sources.js";
import { usageDiagnostics } from "./usage.js";

function asArray(value) {
  if (Array.isArray(value)) return value;
  return value == null ? [] : [value];
}

function textField(value) {
  return typeof value === "string" && value.trim() ? value.trim() : "";
}

function isPlainObject(value) {
  return value != null && typeof value === "object" && !Array.isArray(value);
}

function chatEndpoint(config) {
  return `${config.grokApiUrl.replace(/\/+$/, "")}/chat/completions`;
}

function chatMessages(query, platform) {
  return [
    { role: "system", content: searchPrompt },
    { role: "user", content: getLocalTimeContext() + query + platformPrompt(platform) },
  ];
}

function directWebSearchTool(options) {
  const tool = { type: "web_search" };
  const filters = {};
  if (options.allowedDomains.length) filters.allowed_domains = options.allowedDomains;
  if (options.excludedDomains.length) filters.excluded_domains = options.excludedDomains;
  if (Object.keys(filters).length) tool.filters = filters;
  return tool;
}

function directXSearchTool(options) {
  const tool = { type: "x_search" };
  if (options.allowedXHandles.length) tool.allowed_x_handles = options.allowedXHandles;
  if (options.excludedXHandles.length) tool.excluded_x_handles = options.excludedXHandles;
  return tool;
}

function openRouterWebSearchTool(options) {
  const parameters = {
    engine: options.openRouterEngine,
    max_results: 5,
    max_total_results: 10,
  };
  if (options.allowedDomains.length) parameters.allowed_domains = options.allowedDomains;
  if (options.excludedDomains.length) parameters.excluded_domains = options.excludedDomains;
  return { type: "openrouter:web_search", parameters };
}

export function buildChatBody(query, options, config) {
  const body = {
    model: options.model,
    messages: chatMessages(query, options.platform),
    stream: false,
  };

  if (config.apiProvider === "openrouter") {
    body.tools = [openRouterWebSearchTool(options)];
    if (options.includeXSearch) {
      const xSearchFilter = {};
      if (options.allowedXHandles.length) xSearchFilter.allowed_x_handles = options.allowedXHandles;
      if (options.excludedXHandles.length) xSearchFilter.excluded_x_handles = options.excludedXHandles;
      body.x_search_filter = xSearchFilter;
    }
  } else {
    const tools = [directWebSearchTool(options)];
    if (options.includeXSearch) tools.push(directXSearchTool(options));
    body.tools = tools;
  }

  // Some grok2api / NewAPI gateways enable search when tools are present; others
  // also honor an explicit flag. Harmless if ignored by the upstream.
  body.web_search = true;

  return body;
}

function extractChatText(data) {
  const choice = Array.isArray(data?.choices) ? data.choices[0] : undefined;
  const message = choice?.message ?? choice?.delta;
  const content = message?.content;

  if (typeof content === "string" && content.trim()) return content.trim();
  if (Array.isArray(content)) {
    const parts = content
      .map((part) => {
        if (typeof part === "string") return part;
        if (!isPlainObject(part)) return "";
        return textField(part.text) || textField(part.content) || textField(part.output_text);
      })
      .filter(Boolean);
    if (parts.length) return parts.join("\n").trim();
  }

  return textField(data?.output_text) || textField(choice?.text);
}

function urlFromObject(value) {
  if (typeof value === "string" && /^https?:\/\//i.test(value.trim())) return value.trim();
  if (!isPlainObject(value)) return "";
  return (
    textField(value.url) ||
    textField(value.href) ||
    textField(value.link) ||
    textField(value.uri) ||
    textField(value?.source?.url) ||
    textField(value?.citation?.url) ||
    textField(value?.url_citation?.url)
  );
}

function titleFromObject(value) {
  if (!isPlainObject(value)) return "";
  return (
    textField(value.title) ||
    textField(value.name) ||
    textField(value.label) ||
    textField(value?.source?.title) ||
    textField(value?.citation?.title) ||
    textField(value?.url_citation?.title)
  );
}

function snippetFromObject(value) {
  if (!isPlainObject(value)) return "";
  return (
    textField(value.snippet) ||
    textField(value.description) ||
    textField(value.content) ||
    textField(value.text) ||
    textField(value.summary) ||
    textField(value?.source?.snippet) ||
    textField(value?.citation?.snippet) ||
    textField(value?.url_citation?.snippet)
  );
}

function sourceFromValue(value, { sourceType, tool, provider = "grok-chat" }) {
  const url = urlFromObject(value);
  if (!url) return null;
  return {
    provider,
    source_type: sourceType,
    tool,
    url: normalizeSourceUrl(url),
    ...(titleFromObject(value) ? { title: titleFromObject(value) } : {}),
    ...(snippetFromObject(value) ? { snippet: snippetFromObject(value) } : {}),
  };
}

function citationTool(value, defaultTool) {
  const url = urlFromObject(value);
  if (defaultTool === "web_search" && /^https?:\/\/(?:www\.)?(?:x\.com|twitter\.com)\//i.test(url)) {
    return "x_search";
  }
  return defaultTool;
}

function collectAnnotations(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectAnnotations(item, out);
    return out;
  }
  if (!isPlainObject(value)) return out;
  if (Array.isArray(value.annotations)) out.push(...value.annotations);
  for (const [key, nested] of Object.entries(value)) {
    if (key === "annotations") continue;
    if (nested && typeof nested === "object") collectAnnotations(nested, out);
  }
  return out;
}

function extractCitationSources(data, defaultTool) {
  const sources = [];
  for (const annotation of collectAnnotations(data)) {
    // Chat completions often nest as { type, url_citation: { url, title } }
    const payload = isPlainObject(annotation?.url_citation) ? annotation.url_citation : annotation;
    const source = sourceFromValue(payload, {
      sourceType: "citation",
      tool: citationTool(payload, defaultTool),
    });
    if (source) sources.push(source);
  }

  for (const citation of asArray(data?.citations)) {
    const source = sourceFromValue(citation, {
      sourceType: "citation",
      tool: citationTool(citation, defaultTool),
    });
    if (source) sources.push(source);
  }

  return sources;
}

function extractSearchSourceList(data, defaultTool) {
  const sources = [];
  const lists = [
    data?.search_sources,
    data?.sources,
    data?.web_sources,
    data?.choices?.[0]?.message?.search_sources,
    data?.choices?.[0]?.search_sources,
  ].filter(Array.isArray);

  for (const list of lists) {
    for (const value of list) {
      const source = sourceFromValue(value, { sourceType: "searched", tool: defaultTool });
      if (source) sources.push(source);
    }
  }
  return sources;
}

function parseReasoningSearchQueries(data) {
  const choice = Array.isArray(data?.choices) ? data.choices[0] : undefined;
  const reasoning =
    textField(choice?.message?.reasoning_content) ||
    textField(choice?.message?.reasoning) ||
    textField(data?.reasoning_content);
  if (!reasoning) return { queries: [], webSearchCalls: 0, xSearchCalls: 0 };

  const queries = [];
  let webSearchCalls = 0;
  let xSearchCalls = 0;
  for (const match of reasoning.matchAll(/(?:🔍\s*)?(web_search|x_search)\s*:\s*(.+)/gi)) {
    const tool = match[1].toLowerCase();
    const query = match[2].trim();
    if (tool === "x_search") xSearchCalls += 1;
    else webSearchCalls += 1;
    if (query) queries.push({ tool, query });
  }
  return { queries, webSearchCalls, xSearchCalls, reasoning };
}

function dedupeSources(citationSources, searchedSources) {
  const out = [];
  const indexByUrl = new Map();

  for (const source of [...citationSources, ...searchedSources]) {
    const key = normalizeSourceUrl(source.url);
    const existingIndex = indexByUrl.get(key);
    if (existingIndex == null) {
      indexByUrl.set(key, out.length);
      out.push(source);
      continue;
    }

    const existing = out[existingIndex];
    if (existing.source_type !== "citation" && source.source_type === "citation") {
      out[existingIndex] = { ...existing, ...source };
      continue;
    }
    if (!existing.title && source.title) existing.title = source.title;
    if (!existing.snippet && source.snippet) existing.snippet = source.snippet;
  }

  return out;
}

export function parseGrokChat(data, { defaultTool = "web_search" } = {}) {
  const warnings = [];
  const text = extractChatText(data);
  if (!text) warnings.push("Chat Completions returned no output text.");

  const citationSources = extractCitationSources(data, defaultTool);
  const searchedSources = extractSearchSourceList(data, defaultTool);
  const sources = dedupeSources(citationSources, searchedSources);
  const reasoning = parseReasoningSearchQueries(data);

  const toolCalls = reasoning.queries.map((item) => ({
    tool: item.tool,
    query: item.query,
    source_count: 0,
  }));

  return {
    text,
    sources,
    diagnostics: {
      ...usageDiagnostics(data),
      chat_web_search_calls: reasoning.webSearchCalls,
      chat_x_search_calls: reasoning.xSearchCalls,
      chat_tool_calls: toolCalls,
      ...(reasoning.reasoning ? { chat_reasoning_preview: reasoning.reasoning.slice(0, 500) } : {}),
      warnings,
    },
  };
}

export async function searchGrokChat(query, options, config) {
  const endpoint = chatEndpoint(config);
  const body = buildChatBody(query, options, config);
  const data = await requestJson(endpoint, {
    headers: authHeaders(config.grokApiKey),
    body,
    timeoutMs: 180_000,
    config,
    retry: true,
  });

  const defaultTool = config.apiProvider === "openrouter" ? "openrouter:web_search" : "web_search";
  const parsed = parseGrokChat(data, { defaultTool });
  if (!parsed.text.trim()) {
    const error = new Error("Grok Chat Completions 返回空内容");
    error.code = "GROK_CHAT_EMPTY";
    error.diagnostics = parsed.diagnostics;
    throw error;
  }

  return {
    model: options.model,
    content: parsed.text,
    sources: parsed.sources,
    endpoint: "chat",
    diagnostics: parsed.diagnostics,
    raw: data,
  };
}
