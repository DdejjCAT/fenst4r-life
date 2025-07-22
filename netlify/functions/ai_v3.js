const RSSParser = require('rss-parser');
const rssParser = new RSSParser();

const cheerio = require('cheerio');
const fetch = require('node-fetch');

const AVAILABLE_FLAGS = {
  formatting: { type: 'boolean', default: true, description: 'Включить или отключить форматирование текста.' },
  raw: { type: 'boolean', default: false, description: 'Возвращать сырые данные без форматирования.' },
  string: { type: 'boolean', default: true, description: 'Использовать строки без символов новой строки.' },
  clean: { type: 'boolean', default: false, description: 'Удалять пустые объекты и массивы из ответа.' },
  model: { type: 'string', default: 'jamba-large', description: 'Название модели нейросети для использования.' },
  sources: { type: 'boolean', default: false, description: 'Добавлять в ответ ссылки на источники.' }
};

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

async function parseHabr(query) {
  try {
    const feed = await rssParser.parseURL('https://habr.com/ru/rss/all/all/');
    return feed.items
      .filter(item => item.title.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 3)
      .map(i => ({ title: i.title, link: i.link, snippet: i.contentSnippet || '' }));
  } catch {
    return [];
  }
}

async function parseLenta(query) {
  try {
    const feed = await rssParser.parseURL('https://lenta.ru/rss/news');
    return feed.items
      .filter(i => i.title.toLowerCase().includes(query.toLowerCase()) || (i.contentSnippet || '').toLowerCase().includes(query.toLowerCase()))
      .slice(0, 3)
      .map(i => ({ title: i.title, link: i.link, snippet: i.contentSnippet || '' }));
  } catch {
    return [];
  }
}

async function parseRia(query) {
  try {
    const url = `https://ria.ru/search/?query=${encodeURIComponent(query)}&search_type=all`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!res.ok) return [];
    const html = await res.text();
    const $ = cheerio.load(html);
    const results = [];
    $('.list-item').each((_, el) => {
      if (results.length >= 3) return false;
      const title = $(el).find('.list-item__title').text().trim();
      const link = $(el).find('a.list-item__title').attr('href');
      const snippet = $(el).find('.list-item__text').text().trim();
      if (title.toLowerCase().includes(query.toLowerCase())) results.push({ title, link, snippet });
    });
    return results;
  } catch {
    return [];
  }
}

async function InternetSearch(query) {
  const [habr, lenta, ria] = await Promise.all([
    parseHabr(query),
    parseLenta(query),
    parseRia(query),
  ]);

  let allNews = [...habr, ...lenta, ...ria];

  const seen = new Set();
  allNews = allNews.filter(item => {
    if (seen.has(item.link)) return false;
    seen.add(item.link);
    return true;
  });

  const newsText = allNews.slice(0, 5)
    .map(n => `Заголовок: ${n.title}\nОписание: ${n.snippet}\nСсылка: ${n.link}`)
    .join('\n\n');

  return newsText;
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

const API_KEY = process.env.AI21_API_KEY || '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: JSON.stringify({ error: 'Only POST requests allowed' }) };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const {
    message = 'Привет',
    profile = 'friendly',
    need_search = false,
    customSystem,
    flags: inputFlags,
  } = body;

  const flags = processFlags(inputFlags);

  // Профили (можно расширить)
  const profiles = {
    friendly: `Ты — дружелюбный помощник. Отвечай просто и понятно.`,
    // Добавляй другие профили, если нужно
  };

  if (message.toLowerCase() === 'help') {
    return {
      statusCode: 200,
      body: JSON.stringify({
        reply: 'Доступные флаги: ' + Object.entries(AVAILABLE_FLAGS).map(([k,v]) => `${k} — ${v.description}`).join('; '),
      }),
    };
  }

  const systemPrompt = customSystem || profiles[profile] || profiles['friendly'];

  try {
    let searchQuery = message;

    if (need_search) {
      // 1) Генерируем поисковый запрос из сообщения
      const queryRes = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: flags.model,
          maxTokens: 50,
          messages = [
            { role: 'system', content: systemPrompt + '\nОтвечай строго на основе полученных данных от ассистента.' },
            { role: 'assistant', content: `Данные для ответа:\n${searchResults}` },
            { role: 'user', content: message + '\nНачни ответ с фразы "Вот это самая актуальная информация:"' }
            ];
          ],
        }),
      });

      if (!queryRes.ok) {
        const text = await queryRes.text();
        throw new Error('AI query generation error: ' + text);
      }

      const queryData = await queryRes.json();
      searchQuery = queryData.choices?.[0]?.message?.content.trim() || message;

      // 2) Поиск по сгенерированному запросу
      var searchResults = await InternetSearch(searchQuery);
    } else {
      var searchResults = '';
    }

    // 3) Формируем итоговый промт с данными поиска
    let prompt = systemPrompt;
    if (need_search && searchResults) {
      prompt += `\n\nВот это самая актуальная информация:\n${searchResults}`;
    }
    prompt += `\n\nВопрос пользователя:\n${message}`;

    // 4) Запрос на ответ с учетом данных
    const response = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: flags.model,
        maxTokens: 1000,
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: message },
        ],
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error('AI response error: ' + text);
    }

    let data = await response.json();
    let answer = data.choices[0].message.content;

    // Обработка форматирования
    if (!flags.raw) {
      if (!flags.formatting) {
        answer = stripMarkdown(answer);
      }
      if (flags.string) {
        answer = answer.replace(/\n+/g, ' ');
      }
      if (flags.clean) {
        answer = cleanEmptyObjects(answer);
      }
    }

    if (flags.sources && searchResults) {
      answer += '\n\nИсточники:\n' + searchResults.split('\n\n').map(n => n.match(/Ссылка: (.+)/)?.[1]).filter(Boolean).join('\n');
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: answer }),
    };

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
