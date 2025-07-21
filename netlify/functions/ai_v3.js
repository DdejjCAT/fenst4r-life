const https = require('https');
const http = require('http');
const fetch = require('node-fetch');
const { JSDOM } = require('jsdom'); // для парсинга HTML, установи через npm i jsdom

// Функция скачивает html страницы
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

// Функция, которая из HTML пытается вычленить основной текст статьи
function extractArticleText(html) {
  const dom = new JSDOM(html);
  const document = dom.window.document;

  // Попытка выбрать контент из тэгов, часто используемых для статей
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
      // Возвращаем текст без скриптов, стилей и HTML тегов
      return el.textContent.trim();
    }
  }

  // Если ничего не найдено — возвращаем весь текст body
  return document.body.textContent.trim();
}

// Здесь твой основной код, который:
// 1. Ищет ссылки и заголовки новостей (как у тебя уже реализовано)
// 2. Для каждой ссылки скачивает страницу и парсит текст
// 3. Собирает все тексты в один большой контекст
// 4. Передаёт этот контекст в нейросеть, чтобы она с ним работала

async function getSearchResultsWithFullText(query) {
  // Здесь вставь твой парсер результатов (например, с Lenta.ru, Google News и т.д.)
  // Ниже пример для одного источника для простоты:
  const lentaUrl = `https://lenta.ru/search/?query=${encodeURIComponent(query)}`;
  const lentaHtml = await fetchPage(lentaUrl);

  // Парсим ссылки и заголовки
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

// Затем этот массив с результатами нужно объединить в один большой текст
// и передать в нейросеть, например:

async function queryNeuroWithContext(message, contextTexts) {
  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  // Склеиваем контекст, можно ограничить длину, чтобы не превысить лимиты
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

// Идея в том, чтобы в твоём API-хендлере:
// 1) При need_search === true — запускать getSearchResultsWithFullText
// 2) Полученный массив передавать в queryNeuroWithContext
// 3) Отдавать пользователю развёрнутый ответ

