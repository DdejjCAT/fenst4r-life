const https = require('https');

function postToAI(payload) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(payload);

    const req = https.request('https://fenst4r.life/api/ai_v3', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
      }
    }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch {
          resolve({ reply: '[AI] Ошибка парсинга ответа', raw: body });
        }
      });
    });

    req.on('error', err => {
      resolve({ reply: '[AI] Ошибка запроса', error: err.message });
    });

    req.write(data);
    req.end();
  });
}

exports.handler = async function(event) {
  const log = { step: "start" };

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Only POST allowed' };
  }

  let body;
  try {
    body = JSON.parse(event.body);
    log.query = body.query;
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const query = encodeURIComponent(body.query || '');
  if (!query) {
    return { statusCode: 400, body: 'Query is required' };
  }

  const url = `https://www.google.com/search?q=${query}&hl=ru`;

  return new Promise((resolve) => {
    https.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/117.0.0.0 Safari/537.36',
        'Accept-Language': 'ru-RU,ru;q=0.9'
      }
    }, async (res) => {
      let html = '';
      res.on('data', chunk => html += chunk);
      res.on('end', async () => {
        log.step = 'got_html';
        log.html_preview = html.slice(0, 1000); // только начало

        // парсим
        const matches = [...html.matchAll(/<a href="\/url\?q=(.*?)&amp;.*?".*?><h3.*?>(.*?)<\/h3>/gs)];
        const results = matches.slice(0, 5).map(m => ({
          url: decodeURIComponent(m[1]),
          title: m[2].replace(/<[^>]*>/g, '')
        }));

        log.step = 'parsed_results';
        log.results_found = results.length;

        // запрос в AI
        const aiPayload = {
          profile: "Ты отвечаешь коротко, сжато и ясно. Тебе прислали HTML страницы с поиском. Выдели суть, сформулируй быстрый ответ по теме запроса, без лишнего. Игнорируй рекламу и мусор.",
          message: html,
          need_search: true,
          flags: {
            formatting: true,
            string: true,
            clean: true,
            raw: true,
            sources: true,
            model: "jamba-large"
          }
        };

        let aiResponse;
        try {
          aiResponse = await postToAI(aiPayload);
        } catch (e) {
          aiResponse = { reply: '[AI] Ошибка запроса', error: e.message };
        }

        log.step = 'got_ai_reply';
        log.ai_reply = aiResponse.reply;
        log.ai_debug = aiResponse;

        resolve({
          statusCode: 200,
          body: JSON.stringify({
            quick_answer: aiResponse.reply || 'Нет ответа',
            results,
            debug: log
          })
        });
      });
    }).on('error', () => {
      resolve({ statusCode: 500, body: 'Ошибка запроса к Google' });
    });
  });
};
