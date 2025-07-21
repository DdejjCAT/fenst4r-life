const https = require('https');
const http = require('http');
const urlModule = require('url');
const fetch = require('node-fetch'); // npm i node-fetch@2 для CommonJS

const AVAILABLE_FLAGS = {
  formatting: { type: 'boolean', default: true },
  raw: { type: 'boolean', default: false },
  string: { type: 'boolean', default: true },
  clean: { type: 'boolean', default: false },
  model: { type: 'string', default: 'jamba-large' },
  sources: { type: 'boolean', default: true },
};

const sources = [
  {
    name: 'Lenta.ru',
    url: q => `https://lenta.ru/search/?query=${encodeURIComponent(q)}`,
    parser: html => {
      const matches = [...html.matchAll(/<a[^>]+href="([^"]+)"[^>]*class="card-full-news__title"[^>]*>(.*?)<\/a>/g)];
      return matches.map(m => ({ title: m[2].replace(/<[^>]+>/g, ''), link: 'https://lenta.ru' + m[1] }));
    }
  },
  {
    name: 'Google News',
    url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}&tbm=nws`,
    parser: html => {
      const matches = [...html.matchAll(/<a href="\/url\?q=([^&]+)&amp/gi)];
      return matches.map(m => ({ title: 'Google result', link: decodeURIComponent(m[1]) }));
    }
  },
  {
    name: 'Nitter Mirror',
    url: q => `https://nitter.tiekoetter.com/search?f=tweets&q=${encodeURIComponent(q)}&since=&until=&near=`,
    parser: html => {
      const matches = [...html.matchAll(/<a href="(\/[^"]+)" class="tweet-link">/g)];
      return matches.map(m => ({ title: 'Tweet', link: 'https://nitter.tiekoetter.com' + m[1] }));
    }
  },
  {
    name: 'Yandex News',
    url: q => `https://news.yandex.ru/yandsearch?text=${encodeURIComponent(q)}`,
    parser: html => {
      const matches = [...html.matchAll(/<a[^>]+href="(https:\/\/[^\"]+?)"[^>]*>(.*?)<\/a>/g)];
      return matches.map(m => ({ title: m[2].replace(/<[^>]+>/g, ''), link: m[1] }));
    }
  },
  {
    name: 'Bing News (HTML)',
    url: q => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}`,
    parser: html => {
      const matches = [...html.matchAll(/<a href="(https?:\/\/www\.bing\.com\/[^\"]+?)"[^>]*>(.*?)<\/a>/g)];
      return matches.map(m => ({ title: m[2].replace(/<[^>]+>/g, ''), link: m[1] }));
    }
  }
];

function fetchUrl(url, maxRedirects = 5, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout }, res => {
      if ([301, 302].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
        return resolve(fetchUrl(urlModule.resolve(url, res.headers.location), maxRedirects - 1, timeout));
      } else if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error('Status: ' + res.statusCode));
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Timeout'));
    });
    req.on('error', reject);
  });
}

function stripTags(text) {
  if (!text) return text;
  return text.replace(/<\/?[^>]+(>|$)/g, '');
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

// Функция для вытаскивания текста из ссылки
async function enrichResultsWithText(results) {
  for (const res of results) {
    if (res.link) {
      try {
        const html = await fetchUrl(res.link, 5, 8000);
        // Пробуем достать meta description
        let metaDesc = html.match(/<meta\s+name=["']description["']\s+content=["']([^"']+)["']/i);
        if (!metaDesc) metaDesc = html.match(/<meta\s+property=["']og:description["']\s+content=["']([^"']+)["']/i);

        // Если не нашли, пытаемся взять первый абзац
        let pTag = html.match(/<p[^>]*>(.*?)<\/p>/i);

        res.snippet = metaDesc ? metaDesc[1] :
                      pTag ? stripTags(pTag[1]) : '';

        // Ограничим длину
        if (res.snippet.length > 300) {
          res.snippet = res.snippet.slice(0, 300) + '...';
        }
      } catch (e) {
        res.snippet = '';
      }
    }
  }
  return results;
}

// Профили с промтами — для примера только friendly
const profiles = {
  friendly: `Ты — дружелюбный помощник, отвечающий просто и понятно. Используй информацию, которую тебе дают. Не упоминай ссылки.`
};

const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e'; // Замени на свой ключ
const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: 'Invalid JSON' }) };
  }

  const {
    message = '',
    profile = 'friendly',
    need_search = false,
    flags: inputFlags,
  } = body;

  const flags = processFlags(inputFlags);

  if (!message.trim()) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Missing message' }),
    };
  }

  if (need_search) {
    const query = message.trim();
    const allResults = [];

    // Ищем по источникам и парсим ссылки
    for (const source of sources) {
      try {
        const html = await fetchUrl(source.url(query));
        let parsed = source.parser(html).slice(0, 3);
        // Достаем тексты по ссылкам
        parsed = await enrichResultsWithText(parsed);
        allResults.push({ source: source.name, results: parsed });
      } catch (e) {
        allResults.push({ source: source.name, error: e.message });
      }
    }

    // Собираем общий текст для нейросети
    let combinedInfo = `Информация по запросу "${query}":\n\n`;

    for (const res of allResults) {
      combinedInfo += `Источник: ${res.source}\n`;
      if (res.error) {
        combinedInfo += `Ошибка: ${res.error}\n\n`;
        continue;
      }
      if (!res.results || res.results.length === 0) {
        combinedInfo += `Ничего не найдено.\n\n`;
        continue;
      }
      for (const item of res.results) {
        combinedInfo += `- Заголовок: ${item.title}\n`;
        if (item.snippet) {
          combinedInfo += `  Кратко: ${item.snippet}\n`;
        }
      }
      combinedInfo += '\n';
    }

    // Формируем запрос нейросети
    const systemPrompt = (profiles[profile] || profiles['friendly']) + `\n\nИспользуй эту информацию и ответь по существу, не упоминая ссылки.`;

    const payload = {
      model: flags.model,
      maxTokens: 1000,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: combinedInfo },
      ],
    };

    try {
      const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        return {
          statusCode: response.status,
          body: JSON.stringify({ error: errorText }),
        };
      }

      const data = await response.json();

      let replyText = data.choices?.[0]?.message?.content || '❌ Нет ответа от модели';

      if (!flags.formatting) {
        replyText = stripTags(replyText);
      }
      if (flags.string) {
        replyText = replyText.replace(/\n+/g, ' ');
      }
      if (flags.clean) {
        replyText = cleanEmptyObjects(replyText);
      }

      return {
        statusCode: 200,
        body: JSON.stringify({ reply: replyText }),
      };

    } catch (error) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: error.message }),
      };
    }
  }

  // Если need_search == false — просто отправляем в нейросеть напрямую

  const systemPrompt = (profiles[profile] || profiles['friendly']);

  const payload = {
    model: flags.model,
    maxTokens: 1000,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: message },
    ],
  };

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: errorText }),
      };
    }

    const data = await response.json();

    let replyText = data.choices?.[0]?.message?.content || '❌ Нет ответа от модели';

    if (!flags.formatting) {
      replyText = stripTags(replyText);
    }
    if (flags.string) {
      replyText = replyText.replace(/\n+/g, ' ');
    }
    if (flags.clean) {
      replyText = cleanEmptyObjects(replyText);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: replyText }),
    };

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
