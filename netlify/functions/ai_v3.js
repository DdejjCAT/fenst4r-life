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

async function getSearchResultsWithFullText(query) {
  const lentaUrl = `https://lenta.ru/search/?query=${encodeURIComponent(query)}`;
  const lentaHtml = await fetchPage(lentaUrl);

  const linkRegex = /<a[^>]+href="([^"]+)"[^>]*class="card-full-news__title"[^>]*>(.*?)<\/a>/g;
  const matches = [...lentaHtml.matchAll(linkRegex)].slice(0, 3);

  const results = [];

  for (const match of matches) {
    let link = match[1];
    if (!link.startsWith('http')) link = 'https://lenta.ru' + link;
    const title = match[2].replace(/<[^>]+>/g, '').trim();

    try {
      const articleHtml = await fetchPage(link);
      const articleText = extractArticleText(articleHtml);
      results.push({ title, link, text: articleText });
    } catch (e) {
      results.push({ title, link, text: 'Не удалось загрузить статью' });
    }
  }

  return results;
}

async function queryNeuroWithContext(message, contextTexts) {
  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';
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

// Пример вызова
async function main() {
  const query = 'последние новости о Python';
  const results = await getSearchResultsWithFullText(query);

  console.log('Загружено статей:', results.length);
  for (const r of results) {
    console.log(`- ${r.title} (${r.link})`);
  }

  const answer = await queryNeuroWithContext(query, results);
  console.log('\nОтвет нейросети:\n', answer);
}

main().catch(console.error);
