const RSSParser = require('rss-parser');
const rssParser = new RSSParser();
const cheerio = require('cheerio');
const fetch = require('node-fetch');

const AVAILABLE_FLAGS = {
  formatting: { type: 'boolean', default: true },
  raw: { type: 'boolean', default: false },
  string: { type: 'boolean', default: true },
  clean: { type: 'boolean', default: false },
  model: { type: 'string', default: 'jamba-large' },
  sources: { type: 'boolean', default: false }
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

const parseRSS = (url, query) =>
  rssParser.parseURL(url)
    .then(feed => feed.items.filter(item => (item.title + (item.contentSnippet || '')).toLowerCase().includes(query.toLowerCase()))
    .slice(0, 3)
    .map(({ title, link, contentSnippet }) => ({ title, link, snippet: contentSnippet || '' })))
    .catch(() => []);

const InternetSearch = async (query) => {
  const sources = [
    parseRSS('https://habr.com/ru/rss/all/all/', query),
    parseRSS('https://lenta.ru/rss/news', query),
    parseRSS('https://ria.ru/export/rss2/archive/index.xml', query)
  ];
  const results = (await Promise.all(sources)).flat();
  const unique = Array.from(new Map(results.map(n => [n.link, n])).values()).slice(0, 5);
  return unique.map(n => `Заголовок: ${n.title}\nОписание: ${n.snippet}\nСсылка: ${n.link}`).join('\n\n');
};

const stripMarkdown = (text = '') => text
  .replace(/\*\*(.*?)\*\*/g, '$1')
  .replace(/__(.*?)__/g, '$1')
  .replace(/~~(.*?)~~/g, '$1')
  .replace(/`([^`]+)`/g, '$1')
  .replace(/```[\s\S]*?```/g, '')
  .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
  .replace(/<[^>]*>/g, '')
  .trim();

const cleanEmptyObjects = (str = '') => str.replace(/\{\s*\}/g, '').replace(/\[\s*\]/g, '');

const profiles = { /* ... Профили как в оригинале, обрезаны ради краткости ... */ };

const API_KEY = process.env.AI21_API_KEY || '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: JSON.stringify({ error: 'Only POST requests allowed' }) };

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const { message = 'Привет', profile = 'friendly', need_search = false, customSystem, flags: inputFlags } = body;
  const flags = processFlags(inputFlags);

  if (message.toLowerCase() === 'ping') return { statusCode: 200, body: JSON.stringify({ response: 'pong' }) };

  const date = new Date().toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric' });
  const basePrompt = customSystem || profiles[profile] || profiles.friendly;
  const systemPrompt = `Сегодняшняя дата: ${date}.\nОтвечай строго по фактам из предоставленной информации.\nДобавляй список источников в конце ответа.\n${basePrompt}`;

  const messages = [{ role: 'system', content: systemPrompt + '\nОтвечай строго на основе данных, которые ты получил от ассистента, игнорируй всё остальное.' }];

  if (need_search) {
    const searchResults = await InternetSearch(message);
    messages.push({ role: 'assistant', content: `Вот актуальная информация, найденная по запросу \"${message}\":\n${searchResults}` });
    messages.push({ role: 'user', content: `${message}\nНачни ответ с фразы \"Вот это самая актуальная информация:\"` });
  } else {
    messages.push({ role: 'user', content: message });
  }

  if (flags.sources) messages.push({ role: 'user', content: message + '\nПожалуйста, обязательно добавь в ответ список источников и ссылок на информацию.' });

  try {
    const res = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: flags.model, maxTokens: 1000, messages })
    });

    if (!res.ok) throw new Error('AI API error: ' + await res.text());

    let answer = (await res.json()).choices[0].message.content;

    if (!flags.raw) {
      if (!flags.formatting) answer = stripMarkdown(answer);
      if (flags.string) answer = answer.replace(/\n+/g, ' ');
      if (flags.clean) answer = cleanEmptyObjects(answer);
    }

    return { statusCode: 200, body: JSON.stringify({ response: answer }) };
  } catch (error) {
    return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
  }
};
