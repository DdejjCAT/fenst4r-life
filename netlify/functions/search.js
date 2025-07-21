// netlify/functions/search.js
const https = require('https');
const http = require('http');
const urlModule = require('url');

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
    url: q => `https://nitter.tiekoetter.com/search?f=tweets&q=${encodeURIComponent(q)}`,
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
    name: 'Bing News',
    url: q => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}`,
    parser: html => {
      const matches = [...html.matchAll(/<a href="(https?:\/\/www\.bing\.com\/[^\"]+?)"[^>]*>(.*?)<\/a>/g)];
      return matches.map(m => ({ title: m[2].replace(/<[^>]+>/g, ''), link: m[1] }));
    }
  }
];

function fetch(url, maxRedirects = 5, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https') ? https : http;
    const req = lib.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, timeout }, res => {
      if ([301, 302].includes(res.statusCode) && res.headers.location && maxRedirects > 0) {
        return resolve(fetch(urlModule.resolve(url, res.headers.location), maxRedirects - 1, timeout));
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

exports.handler = async function(event) {
  const q = (event.queryStringParameters?.q || '').trim();
  if (!q) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Missing query' })
    };
  }

  const results = [];

  for (const source of sources) {
    try {
      const html = await fetch(source.url(q));
      const parsed = source.parser(html).slice(0, 3);
      results.push({ source: source.name, results: parsed });
    } catch (err) {
      results.push({ source: source.name, error: err.message });
    }
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: q, results })
  };
};
