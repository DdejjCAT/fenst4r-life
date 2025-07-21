const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const PROMPTS_PATH = path.resolve(__dirname, '..', 'prompts.json');

const AVAILABLE_PROFILES = {
  formal: 'Для официальных и корректных ответов.',
  funny: 'Для неформальных, шутливых ответов с эмодзи и мемами. (+V1)',
  friendly: 'Для дружелюбных и позитивных ответов. (+V1)',
  custom: 'Для точного следования указаниям пользователя.',
  telethon: 'Для работы с Telethon (форматы: edit_message, send_message и другие).',
  code: 'Для генерации и переписывания кода.'
};

const AVAILABLE_FLAGS = {
  formatting: { type: 'boolean', default: true, description: 'Включить или отключить форматирование текста.' },
  raw: { type: 'boolean', default: false, description: 'Возвращать сырые данные без форматирования.' },
  string: { type: 'boolean', default: true, description: 'Использовать строки без символов новой строки.' },
  clean: { type: 'boolean', default: false, description: 'Удалять пустые объекты и массивы из ответа.' },
  model: { type: 'string', default: 'jamba-large', description: 'Название модели нейросети для использования.' },
  sources: { type: 'boolean', default: false, description: 'Добавлять в ответ ссылки на источники.' }
};

// Поиск DuckDuckGo с возвратом текстов и ссылок
async function duckDuckGoSearch(query) {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_redirect=1&no_html=1`;

  const res = await fetch(url);
  if (!res.ok) throw new Error(`DuckDuckGo search failed: ${res.status}`);

  const json = await res.json();

  let results = [];
  let urls = [];

  function addResult(text, url) {
    if (text && results.length < 3) {
      results.push(text.trim());
      if (url) urls.push(url);
    }
  }

  if (json.AbstractText) {
    addResult(json.AbstractText, json.AbstractURL);
  }

  if (json.RelatedTopics && json.RelatedTopics.length) {
    for (const topic of json.RelatedTopics) {
      if (topic.Text) {
        addResult(topic.Text, topic.FirstURL);
      } else if (topic.Topics) {
        for (const sub of topic.Topics) {
          addResult(sub.Text, sub.FirstURL);
        }
      }
      if (results.length >= 3) break;
    }
  }

  return { text: results.join('\n'), urls };
}

function stripMarkdown(text) {
  if (!text) return text;
  return text
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .trim();
}

function cleanEmptyObjects(str) {
  if (!str) return str;
  str = str.replace(/\{\s*\}/g, '');
  str = str.replace(/\[\s*\]/g, '');
  return str;
}

function processFlags(inputFlags) {
  const flags = {};
  for (const key in AVAILABLE_FLAGS) {
    const def = AVAILABLE_FLAGS[key].default;
    if (inputFlags && key in inputFlags) {
      if (AVAILABLE_FLAGS[key].type === 'boolean') {
        flags[key] = inputFlags[key] === true || inputFlags[key] === 'true';
      } else if (AVAILABLE_FLAGS[key].type === 'string') {
        flags[key] = String(inputFlags[key]);
      } else {
        flags[key] = inputFlags[key];
      }
    } else {
      flags[key] = def;
    }
  }
  return flags;
}

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Only POST requests allowed' };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const {
    message = 'Привет',
    profile = 'default',
    need_search = false,
    customSystem,
  } = body;

  const flags = processFlags(body.flags);
  const model = flags.model;

  if (profile !== 'default' && !(profile in AVAILABLE_PROFILES) && !customSystem) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: `Неизвестный профиль: ${profile}` }),
    };
  }

  let prompts = {};
  if (fs.existsSync(PROMPTS_PATH)) {
    try {
      prompts = JSON.parse(fs.readFileSync(PROMPTS_PATH, 'utf8'));
    } catch {
      // игнорируем ошибку
    }
  }

  let systemPrompt = customSystem || prompts[profile]?.prompt || prompts['default']?.prompt || 'Ты — помощник. Отвечай ясно и полезно.';

  if (profile in AVAILABLE_PROFILES && !customSystem) {
    systemPrompt = `Профиль: ${profile}. ${AVAILABLE_PROFILES[profile]}\n\n${systemPrompt}`;
  }

  let webContext = '';
  let sourcesText = '';

  if (need_search) {
    try {
      const { text, urls } = await duckDuckGoSearch(message);
      webContext = text;

      if (flags.sources && urls.length > 0) {
        // Добавим список источников в отдельной строке
        const uniqueUrls = [...new Set(urls)];
        sourcesText = `\n\nИсточники: ${uniqueUrls.join(', ')}`;
      }

    } catch (e) {
      console.error('Ошибка поиска DuckDuckGo:', e);
    }
  }

  const payload = {
    model,
    maxTokens: 1200,
    messages: [
      { role: 'system', content: systemPrompt + (webContext ? `\n\n📡 Из интернета:\n${webContext}${sourcesText}` : '') },
      { role: 'user', content: message }
    ]
  };

  try {
    const response = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer 6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    let output = data.choices?.[0]?.message?.content || '❌ Модель не ответила.';

    if (!flags.formatting) {
      output = stripMarkdown(output);
    }

    if (flags.string) {
      output = output.replace(/\n/g, ' ');
    }

    if (flags.clean) {
      output = cleanEmptyObjects(output);
    }

    if (flags.raw) {
      return { statusCode: 200, body: JSON.stringify(data) };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: output })
    };

  } catch (error) {
    return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
  }
};
