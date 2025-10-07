const fetch = require('node-fetch');
const { v4: uuidv4 } = require('uuid');

// Кэш для частых запросов (опционально)
const modelProviderCache = new Map();

/**
 * Улучшенное преобразование сообщений с поддержкой массивов
 */
function messagesToText(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return 'Привет';
  
  return messages.map(m => {
    const role = (m.role || 'user').toLowerCase();
    let name;
    switch(role) {
      case 'user': name = 'Пользователь'; break;
      case 'assistant': name = 'ИИ'; break;
      case 'system': name = 'Система'; break;
      default: name = role;
    }
    
    // Поддержка массивов content (OpenAI format)
    let content = '';
    if (typeof m.content === 'string') {
      content = m.content;
    } else if (Array.isArray(m.content)) {
      content = m.content.map(item => 
        item.type === 'text' ? item.text : ''
      ).join('');
    }
    
    return `${name}: ${content}`;
  }).join('\n') + '\nИИ:';
}

/**
 * Оптимизированный подбор провайдера с кэшированием
 */
function providerByModel(model) {
  if (!model) return 'mistral';
  
  // Проверка кэша
  const cached = modelProviderCache.get(model);
  if (cached) return cached;
  
  const modelLower = model.toLowerCase();
  let provider = 'mistral'; // дефолтный

  // ai21
  if (modelLower.startsWith('jamba') || modelLower.includes('ai21')) provider = 'ai21';
  
  // mistral
  else if (modelLower.includes('mistral')) provider = 'mistral';
  
  // chatgpt
  else if (modelLower.includes('gpt-4') || modelLower.includes('gpt-5') || modelLower.includes('chatgpt')) provider = 'chatgpt';
  
  // cohere
  else if (modelLower.includes('command')) provider = 'cohere';
  
  // gemini
  else if (modelLower.includes('gemini')) provider = 'gemini';
  
  // llamatlp
  else if (modelLower.includes('llama') || modelLower.includes('gemma') || modelLower.includes('qwen2.5')) provider = 'llamatlp';
  
  // cloud
  else if (
    modelLower.includes('gigachat') ||
    modelLower.includes('glm') ||
    modelLower.includes('qwen') ||
    modelLower.includes('t-tech') ||
    modelLower.includes('meta-llama') ||
    modelLower.includes('openai/gpt-oss')
  ) provider = 'cloud';
  
  // yandex
  else if (
    modelLower.includes('yandex') ||
    modelLower.includes('qwen3-235b-a22b-fp8') ||
    modelLower.includes('gpt-oss-120b') ||
    modelLower.includes('gpt-oss-20b') ||
    modelLower.includes('gemma-3-27b-it')
  ) provider = 'yandex';

  // Сохраняем в кэш
  modelProviderCache.set(model, provider);
  return provider;
}

/**
 * Генерация ID в формате OpenAI
 */
function makeOpenAIId() {
  return `chatcmpl-${uuidv4()}`;
}

/**
 * Подсчет токенов (упрощенный)
 */
function estimateTokens(text) {
  return Math.ceil(text.length / 4);
}

exports.handler = async function(event, context) {
  // CORS headers
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  // Handle preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return { 
      statusCode: 405, 
      headers,
      body: JSON.stringify({ error: 'Only POST allowed' }) 
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch (e) {
    return { 
      statusCode: 400, 
      headers,
      body: JSON.stringify({ error: 'Invalid JSON: ' + e.message }) 
    };
  }

  const { model, messages, temperature, max_tokens, top_p, stop, stream } = body;
  
  // Валидация обязательных полей
  if (!messages || !Array.isArray(messages)) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ error: 'Messages array is required' })
    };
  }

  const fenstMessage = messagesToText(messages);
  const autoProvider = providerByModel(model);

  // Подготовка флагов для fenst4r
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
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      body: JSON.stringify(fenstBody)
    });

    if (!response.ok) {
      throw new Error(`Fenst4r API error: ${response.status} ${response.statusText}`);
    }

    const text = await response.text();
    let parsed;
    try { 
      parsed = JSON.parse(text); 
    } catch (e) { 
      parsed = { response: text }; 
    }

    const assistantText = parsed?.response ? String(parsed.response) : '';

    // Подсчет примерного количества токенов
    const promptTokens = estimateTokens(fenstMessage);
    const completionTokens = estimateTokens(assistantText);

    const now = Math.floor(Date.now() / 1000);
    const openaiResp = {
      id: makeOpenAIId(),
      object: 'chat.completion',
      created: now,
      model: model || 'gpt-3.5-fenst4r-emulator',
      usage: {
        prompt_tokens: promptTokens,
        completion_tokens: completionTokens,
        total_tokens: promptTokens + completionTokens
      },
      choices: [
        {
          message: { role: 'assistant', content: assistantText },
          finish_reason: 'stop',
          index: 0
        }
      ]
    };

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(openaiResp)
    };

  } catch (err) {
    console.error('Proxy error:', err);
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        error: {
          message: 'Internal proxy error: ' + err.message,
          type: 'server_error'
        }
      })
    };
  }
};