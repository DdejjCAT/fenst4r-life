const https = require('https');

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Only POST allowed' };
  }

  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const query = encodeURIComponent(body.query || '');
  if (!query) {
    return { statusCode: 400, body: 'Query is required' };
  }

  const url = `https://www.google.com/search?q=${query}&hl=ru`;

  return new Promise((resolve) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let html = '';
      res.on('data', chunk => html += chunk);
      res.on('end', () => {
        const matches = [...html.matchAll(/<h3.*?>(.*?)<\/h3>.*?<a href="\/url\?q=(.*?)&/gs)];
        const results = matches.slice(0, 5).map(match => ({
          title: match[1].replace(/<[^>]*>/g, ''),
          url: decodeURIComponent(match[2])
        }));

        const quick = results[0] ? results[0].title : "Ничего не найдено";

        resolve({
          statusCode: 200,
          body: JSON.stringify({ quick_answer: quick, results })
        });
      });
    }).on('error', () => {
      resolve({ statusCode: 500, body: 'Ошибка запроса' });
    });
  });
};
