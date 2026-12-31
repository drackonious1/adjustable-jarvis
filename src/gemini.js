import { GEMINI_API_ROOT } from './config.js';

/**
 * Browser-only Gemini REST client.
 * Endpoint: POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
 * Auth: x-goog-api-key header. No backend and no key in the bundle.
 */

export class GeminiError extends Error {
  constructor(message, code = 'gemini') {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
  }
}

function cleanModel(value) {
  return String(value || '')
    .trim()
    .replace(/^models\//, '');
}

function buildGenerationConfig(model) {
  const config = {
    temperature: 0.85,
    maxOutputTokens: 700,
  };
  // Gemini 3.x models accept a low thinking level. Low keeps spoken replies fast.
  if (/^gemini-3(?:[.-]|$)/i.test(model)) {
    config.thinkingConfig = { thinkingLevel: 'low' };
  }
  return config;
}

async function request({ apiKey, model, body, timeoutMs = 30000 }) {
  const key = String(apiKey || '').trim();
  const modelId = cleanModel(model);

  if (!key) throw new GeminiError('Add a Gemini API key first.', 'no-key');
  if (!modelId) throw new GeminiError('Add a Gemini model ID in Adjust first.', 'no-model');

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  const url = `${GEMINI_API_ROOT}/models/${encodeURIComponent(modelId)}:generateContent`;

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw new GeminiError('Gemini took too long to answer. Try again.', 'timeout');
    }
    throw new GeminiError('Could not reach Gemini. Check your connection.', 'network');
  } finally {
    window.clearTimeout(timeout);
  }

  let data = null;
  const raw = await response.text();
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const detail = String(data?.error?.message || '');
    if (response.status === 400) {
      if (/api key|api_key|invalid key|key not valid/i.test(detail)) {
        throw new GeminiError('Gemini rejected the API key. Check that it is complete and active.', 'key');
      }
      throw new GeminiError('Gemini rejected the request. Check the model ID in Adjust.', 'request');
    }
    if (response.status === 401 || response.status === 403) {
      throw new GeminiError('Gemini rejected the API key. Check that it is complete and active.', 'key');
    }
    if (response.status === 404) {
      throw new GeminiError(`The model "${modelId}" was not found. Check the model ID in Adjust.`, 'model');
    }
    if (response.status === 429) {
      throw new GeminiError('Gemini free-tier limit reached. Try again in a moment.', 'limit');
    }
    if (response.status >= 500) {
      throw new GeminiError('Gemini is busy right now. Try again in a moment.', 'server');
    }
    throw new GeminiError(`Gemini returned an error (${response.status}).`, 'http');
  }

  return data;
}

function extractText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  let text = Array.isArray(parts)
    ? parts
        .filter((part) => part && typeof part.text === 'string' && part.thought !== true)
        .map((part) => part.text)
        .join('')
        .trim()
    : '';

  // Also accept an Interactions-style response if a proxy returns one.
  if (!text && typeof data?.output_text === 'string') text = data.output_text.trim();

  if (!text) {
    const reason = data?.candidates?.[0]?.finishReason;
    if (['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(reason)) {
      throw new GeminiError('Gemini blocked that answer. Try asking in a different way.', 'blocked');
    }
    if (reason === 'MAX_TOKENS') {
      throw new GeminiError('Gemini ran out of room before answering. Try a shorter question.', 'empty');
    }
    if (data?.promptFeedback?.blockReason) {
      throw new GeminiError('Gemini blocked that request. Try rephrasing it.', 'blocked');
    }
    throw new GeminiError('Gemini sent an empty answer. Try again.', 'empty');
  }

  return text;
}

function buildContents(history, message) {
  const recent = Array.isArray(history) ? history.slice(-12) : [];
  return [
    ...recent,
    {
      role: 'user',
      parts: [{ text: String(message) }],
    },
  ];
}

/** Ask Gemini for a short spoken-style reply. Throws GeminiError with a friendly message. */
export async function askGemini({ apiKey, model, name, ownerName, history, message }) {
  const modelId = cleanModel(model);
  const assistantName = String(name || 'JARVIS').trim() || 'JARVIS';
  const owner = String(ownerName || 'Dale').trim() || 'Dale';

  const systemInstruction = [
    `You are ${assistantName}, a sharp, warm, lightly witty holographic AI assistant speaking with ${owner}.`,
    `Keep replies natural for spoken conversation: one to three short sentences, about 60 words, unless ${owner} asks for more detail.`,
    'Use plain text only. Do not use markdown, bullet lists, emojis, or stage directions.',
    `The local date and time where ${owner} is right now: ${new Date().toString()}. Use this when asked about the time or date.`,
    'If you are unsure, say so briefly and offer a useful next step. Never claim to control devices, apps, or smart-home hardware.',
  ].join(' ');

  const body = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: buildContents(history, message),
    generationConfig: buildGenerationConfig(modelId),
  };

  const data = await request({ apiKey, model: modelId, body });
  return extractText(data);
}

/** Send one tiny request to check the key and model. Returns latency and the model used. */
export async function testGemini({ apiKey, model }) {
  const modelId = cleanModel(model);
  const started = performance.now();
  const body = {
    contents: [{ role: 'user', parts: [{ text: 'Reply with exactly: Connection confirmed.' }] }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 300,
      ...( /^gemini-3(?:[.-]|$)/i.test(modelId) ? { thinkingConfig: { thinkingLevel: 'low' } } : {} ),
    },
  };

  const data = await request({ apiKey, model: modelId, body, timeoutMs: 25000 });
  const text = extractText(data);
  return {
    model: modelId,
    text,
    ms: Math.round(performance.now() - started),
  };
}
