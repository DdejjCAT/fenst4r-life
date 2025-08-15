const RSSParser = require('rss-parser');
const rssParser = new RSSParser();
const fetch = require('node-fetch');

// ====== Флаги ======
const AVAILABLE_FLAGS = {
  profile: { type: 'string', default: 'friendly' },
  provider: { type: 'string', default: 'ai21' },
  model: { type: 'string', default: 'jamba-large' },
  formatting: { type: 'boolean', default: true },
  raw: { type: 'boolean', default: false },
  string: { type: 'boolean', default: true },
  clean: { type: 'boolean', default: false },
  sources: { type: 'boolean', default: false },
  uncensored: { type: 'boolean', default: true },
  no_emotions: { type: 'boolean', default: false },
  need_photo: { type: 'boolean', default: true }
};

function processFlags(inputFlags = {}) {
  return Object.fromEntries(
    Object.entries(AVAILABLE_FLAGS).map(([key, { type, default: def }]) => {
      let value = inputFlags[key];
      if (value == null) return [key, def];
      return [key, type === 'boolean' ? value === true || value === 'true' : String(value)];
    })
  );
}

// ====== Профили NEIROST4R ======
const profiles = {
  friendly: `Ты — нейросеть NEIROST4R. Отвечай дружелюбно, понятно и доброжелательно.`
};

// ====== Универсальный API ======
async function universalChatApi(messages, flags) {
  if (flags.provider === 'ai21') return ai21ChatApi(messages, flags);
  throw new Error(`Поставщик API "${flags.provider}" не поддерживается`);
}

async function ai21ChatApi(messages, flags = { model: 'jamba-large', maxTokens: 1000 }) {
  const API_KEY = process.env.AI21_API_KEY || 'YOUR_AI21_KEY';
  const res = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: flags.model, maxTokens: flags.maxTokens, messages })
  });
  if (!res.ok) throw new Error('AI21 API error: ' + await res.text());
  const data = await res.json();
  return data.choices[0].message.content.trim();
}

// ====== Поиск фото через Pexels ======
async function searchPexels(query) {
  const API_KEY = process.env.PEXELS_API_KEY || 'YOUR_PEXELS_KEY';
  const res = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=1`, {
    headers: { Authorization: API_KEY }
  });
  if (!res.ok) return null;
  const data = await res.json();
  if (data.photos && data.photos.length > 0) {
    return data.photos[0].src.original;
  }
  return null;
}

// ====== Генерация промта для Pexels ======
async function generatePexelsPrompt(userMessage) {
  const prompt = `Создай короткий поисковый запрос для Pexels по следующему описанию: "${userMessage}". Ответь только ключевыми словами, без лишних слов.`;
  return universalChatApi([{ role: 'system', content: prompt }, { role: 'user', content: userMessage }], { provider: 'ai21', model: 'jamba-large' });
}

// ====== Форматирование reply с фото ======
function formatReplyWithPhotos(text, photoUrls = []) {
  const photosMarkdown = photoUrls.map(url => `![photo]{${url}}`).join('\n');
  return photosMarkdown ? `${text}\n\n${photosMarkdown}` : text;
}

// ====== Главный handler ======
exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: JSON.stringify({ error: 'Only POST requests allowed' }) };

  let body;
  try { body = JSON.parse(event.body || '{}'); } catch { return { statusCode: 400, body: 'Invalid JSON' }; }

  const { message = 'Привет', profile = 'friendly', flags: inputFlags } = body;
  const flags = processFlags(inputFlags);

  const date = new Date().toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });

  const basePrompt = profiles[profile] || profiles.friendly;
  const systemPrompt = `Ты нейросеть NEIROST4R. Кроме текстовых возможностей у тебя есть возможность: 
\n- Создавать URL для пиксельных изображений 16x16 и больше: fenst4r.life/api/draw/{imageSize}/{pixelSize}/x,y,color;...
\n- Вставлять ссылки на готовые фотографии, которые можно найти через Pexels API.
\n- Если нужно, можешь самостоятельно создавать текстовый промт для поиска подходящей фотографии и вставлять найденное изображение в ответ.
Сегодняшняя дата: ${date}. Не нужно её писать на постоянке.
\nОтвечай строго по фактам из предоставленной информации.
\nДобавляй список источников в конце ответа.\n${basePrompt}`;

  // 1. Сначала создаём промт для Pexels
  let photoUrl = null;
  if (flags.need_photo) {
    try {
      const pexelsQuery = await generatePexelsPrompt(message);
      photoUrl = await searchPexels(pexelsQuery);
    } catch (e) {
      console.error('Pexels error:', e.message);
    }
  }

  // 2. Создаём сообщения для ИИ
  const messages = [{ role: 'system', content: systemPrompt }, { role: 'user', content: message }];

  try {
    // 3. Получаем текст от ИИ
    let answer = await universalChatApi(messages, flags);

    // 4. Форматируем ответ с фото
    if (photoUrl) {
      answer = formatReplyWithPhotos(answer, [photoUrl]);
    }

    return { statusCode: 200, body: JSON.stringify({ response: answer }) };
  } catch (error) {
    return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
  }
};
