const https = require('https');
const http = require('http');
const fetch = require('node-fetch');
const { JSDOM } = require('jsdom');

const sources = [
  {
    name: 'Lenta.ru',
    url: q => `https://lenta.ru/search/?query=${encodeURIComponent(q)}`,
    parseLinks: html => {
      const regex = /<a[^>]+href="([^"]+)"[^>]*class="card-full-news__title"[^>]*>(.*?)<\/a>/g;
      return [...html.matchAll(regex)].slice(0, 3).map(m => ({
        link: m[1].startsWith('http') ? m[1] : 'https://lenta.ru' + m[1],
        title: m[2].replace(/<[^>]+>/g, '').trim()
      }));
    }
  },
  {
    name: 'Google News',
    url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}&tbm=nws`,
    parseLinks: html => {
      const regex = /<a href="\/url\?q=([^&]+)&amp/gi;
      return [...html.matchAll(regex)].slice(0, 3).map(m => ({
        link: decodeURIComponent(m[1]),
        title: 'Google News result'
      }));
    }
  },
  {
    name: 'Nitter Mirror',
    url: q => `https://nitter.tiekoetter.com/search?f=tweets&q=${encodeURIComponent(q)}`,
    parseLinks: html => {
      const regex = /<a href="(\/[^"]+)" class="tweet-link">/g;
      return [...html.matchAll(regex)].slice(0, 3).map(m => ({
        link: 'https://nitter.tiekoetter.com' + m[1],
        title: 'Tweet'
      }));
    }
  },
  {
    name: 'Yandex News',
    url: q => `https://news.yandex.ru/yandsearch?text=${encodeURIComponent(q)}`,
    parseLinks: html => {
      const regex = /<a[^>]+href="(https:\/\/[^\"]+?)"[^>]*>(.*?)<\/a>/g;
      return [...html.matchAll(regex)].slice(0, 3).map(m => ({
        link: m[1],
        title: m[2].replace(/<[^>]+>/g, '').trim()
      }));
    }
  },
  {
    name: 'Bing News (HTML)',
    url: q => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}`,
    parseLinks: html => {
      const regex = /<a href="(https?:\/\/www\.bing\.com\/[^\"]+?)"[^>]*>(.*?)<\/a>/g;
      return [...html.matchAll(regex)].slice(0, 3).map(m => ({
        link: m[1],
        title: m[2].replace(/<[^>]+>/g, '').trim()
      }));
    }
  }
];

async function fetchPage(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, res => {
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
  const results = [];
  for (const source of sources) {
    try {
      const html = await fetchPage(source.url(query));
      const links = source.parseLinks(html);

      for (const { link, title } of links) {
        try {
          const articleHtml = await fetchPage(link);
          const articleText = extractArticleText(articleHtml);
          results.push({ source: source.name, title, link, text: articleText });
        } catch {
          results.push({ source: source.name, title, link, text: 'Не удалось загрузить статью' });
        }
      }
    } catch (e) {
      results.push({ source: source.name, error: e.message });
    }
  }
  return results;
}

async function queryNeuroWithContext(message, contextTexts) {
  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e'; // Заменить на свой ключ
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  const context = contextTexts
    .filter(r => !r.error)
    .map(r => `Источник: ${r.source}\nЗаголовок: ${r.title}\n${r.text}`)
    .join('\n\n---\n\n');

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

// Экспортируемый handler для серверлесс API
exports.handler = async function(event) {
  try {
    if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Only POST allowed' };
    const body = JSON.parse(event.body || '{}');
    const message = body.message;
    if (!message) return { statusCode: 400, body: 'Missing "message" in body' };

    const articles = await getSearchResultsWithFullText(message);
    const answer = await queryNeuroWithContext(message, articles);

    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reply: answer }),
    };
  } catch (e) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: e.message }),
    };
  }
};
