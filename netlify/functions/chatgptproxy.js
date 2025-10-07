const fetch = require('node-fetch');
const { v4: uuidv4 } = require('uuid');

/**
 * Преобразуем OpenAI-style messages -> текст для fenst4r API
 */
function messagesToText(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return 'Привет';
  return messages.map(m => {
    const role = (m.role || 'user').toLowerCase();
    const name = role === 'user' ? 'Пользователь' : role === 'assistant' ? 'ИИ' : 'Система';
    const content = typeof m.content === 'string' ? m.content : '';
    return `${name}: ${content}`;
  }).join('\n') + '\nИИ:';
}

/**
 * Авто-подбор провайдера по модели
 */
function providerByModel(model) {
  if (!model) return 'mistral';
  model = model.toLowerCase();

  // ai21
  if (model.startsWith('jamba') || model.startsWith('ai21')) return 'ai21';

  // mistral
  if (model.includes('mistral')) return 'mistral';

  // chatgpt
  if (model.includes('gpt-4') || model.includes('gpt-5') || model.includes('chatgpt')) return 'chatgpt';

  // cohere
  if (model.includes('command')) return 'cohere';

  // gemini
  if (model.includes('gemini')) return 'gemini';

  // llamatlp
  if (model.includes('llama') || model.includes('gemma') || model.includes('qwen2.5')) return 'llamatlp';

  // cloud
  if (
    model.includes('gigachat') ||
    model.includes('glm') ||
    model.includes('qwen') ||
    model.includes('t-tech') ||
    model.includes('meta-llama') ||
    model.includes('openai/gpt-oss')
  ) return 'cloud';

  // yandex
  if (
    model.includes('yandex') ||
    model.includes('qwen3-235b-a22b-fp8') ||
    model.includes('gpt-oss-120b') ||
    model.includes('gpt-oss-20b') ||
    model.includes('gemma-3-27b-it')
  ) return 'yandex';

  // дефолт
  return 'mistral';
}

function makeOpenAIId() {
  return `chatcmpl-${uuidv4()}`;
}

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Only POST allowed' }) };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: 'Invalid JSON' }) };
  }

  const { model, messages, temperature, max_tokens, top_p, stop } = body;
  const fenstMessage = messagesToText(messages);

  const autoProvider = providerByModel(model);

  const flags = {
    provider: autoProvider,
    model: model || 'mistral-medium',
    formatting: true,
    raw: false,
    string: true,
    clean: false,
    uncensored: false,
    max_tokens: max_tokens || 500,
    temperature: temperature || 0.7,
    top_p: top_p || 0.9,
    stop_sequences: Array.isArray(stop) ? stop.join(',') : (typeof stop === 'string' ? stop : ''),
    code_to_link: false
  };

  const fenstBody = {
    message: fenstMessage,
    profile: 'friendly',
    flags
  };

  try {
    const response = await fetch('http://fenst4r.life/api/ai_v5', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'
      },
      body: JSON.stringify(fenstBody)
    });

    const text = await response.text();
    let parsed;
    try { parsed = JSON.parse(text); } catch { parsed = { response: text }; }

    const assistantText = (parsed && parsed.response) ? String(parsed.response) : '';

    const now = Math.floor(Date.now() / 1000);
    const openaiResp = {
      id: makeOpenAIId(),
      object: 'chat.completion',
      created: now,
      model: model || 'gpt-3.5-fenst4r-emulator',
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      choices: [
        { message: { role: 'assistant', content: assistantText }, finish_reason: 'stop', index: 0 }
      ]
    };

    return { statusCode: 200, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(openaiResp) };

  } catch (err) {
    return { statusCode: 500, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ error: { message: 'Internal proxy error: ' + err.message, type: 'server_error' } }) };
  }
};
