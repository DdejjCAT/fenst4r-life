const https = require('https');
const http = require('http');
const fetch = require('node-fetch');
const { JSDOM } = require('jsdom'); // npm i jsdom

async function fetchPage(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      if (res.statusCode !== 200) {
        res.resume();
        reject(new Error('Status: ' + res.statusCode));
        return;
      }
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    }).on('error', reject);
  });
}

function extractArticleText(html) {
  const dom = new JSDOM(html);
  const document = dom.window.document;

  const selectors = [
    'article',
    '.article-content',
    '#content',
    '.post-content',
    '.news-text',
    '.story-body',
    '.entry-content',
  ];

  for (const sel of selectors) {
    const el = document.querySelector(sel);
    if (el) {
      return el.textContent.trim();
    }
  }
  return document.body.textContent.trim();
}

const sources = [
  {
    name: 'Lenta.ru',
    url: q => `https://lenta.ru/search/?query=${encodeURIComponent(q)}`,
    parser: html => {
      const regex = /<a[^>]+href="([^"]+)"[^>]*class="card-full-news__title"[^>]*>(.*?)<\/a>/g;
      const matches = [...html.matchAll(regex)];
      return matches.slice(0, 3).map(m => ({
        title: m[2].replace(/<[^>]+>/g, '').trim(),
        link: m[1].startsWith('http') ? m[1] : 'https://lenta.ru' + m[1]
      }));
    }
  },
  {
    name: 'Google News',
    url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}&tbm=nws`,
    parser: html => {
      const regex = /<a href="\/url\?q=([^&]+)&amp/g;
      const matches = [...html.matchAll(regex)];
      return matches.slice(0, 3).map(m => ({
        title: 'Google news result',
        link: decodeURIComponent(m[1])
      }));
    }
  },
  // Можно добавить другие источники по аналогии
];

async function getSearchResultsWithFullText(query) {
  let results = [];
  for (const source of sources) {
    try {
      const html = await fetchPage(source.url(query));
      const links = source.parser(html);
      for (const item of links) {
        try {
          const articleHtml = await fetchPage(item.link);
          const text = extractArticleText(articleHtml);
          results.push({ title: item.title, link: item.link, text });
        } catch {
          results.push({ title: item.title, link: item.link, text: 'Не удалось загрузить статью' });
        }
      }
    } catch {
      // Ошибка с источником — пропускаем
    }
  }
  return results;
}

async function queryNeuroWithContext(message, contextTexts) {
  const API_KEY = 'ТВОЙ_КЛЮЧ_ОТ_AI21'; // <-- Поставь сюда свой ключ
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  const context = contextTexts.map(r => `Заголовок: ${r.title}\n${r.text}`).join('\n\n---\n\n');

  const systemPrompt = `Ты — нейросеть, которая отвечает подробно и с фактами на основе данных. Вот информация для анализа:\n\n${context}\n\nВопрос пользователя: ${message}`;

  const payload = {
    model: 'jamba-large',
    maxTokens: 1000,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: message }
    ],
  };

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json();
  return data.choices?.[0]?.message?.content || 'Нет ответа от модели';
}

(async () => {
  const query = 'последние новости о Python';
  console.log('Идёт поиск и загрузка статей...');
  const results = await getSearchResultsWithFullText(query);
  console.log(`Найдено и загружено статей: ${results.length}`);

  if (results.length === 0) {
    console.log('Не удалось найти статьи для анализа.');
    return;
  }

  console.log('Запрос к нейросети...');
  const answer = await queryNeuroWithContext(query, results);
  console.log('\nОтвет нейросети:\n', answer);
})();
