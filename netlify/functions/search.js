const https = require('https');

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Only POST allowed' };

  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const query = encodeURIComponent(body.query || '');
  if (!query) return { statusCode: 400, body: 'Query required' };

  const url = `https://ru.wikipedia.org/api/rest_v1/page/summary/${query}`;

  return new Promise((resolve) => {
    https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0' } }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          const quick_answer = json.extract || 'Нет данных с Википедии';
          const results = [{
            title: json.title || 'Статья',
            url: json.content_urls?.desktop.page || `https://ru.wikipedia.org/wiki/${query}`
          }];

          resolve({
            statusCode: 200,
            body: JSON.stringify({ quick_answer, results })
          });
        } catch {
          resolve({ statusCode: 500, body: 'Ошибка разбора ответа Википедии' });
        }
      });
    }).on('error', () => {
      resolve({ statusCode: 500, body: 'Ошибка запроса Википедии' });
    });
  });
};
