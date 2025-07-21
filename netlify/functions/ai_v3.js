const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const PROMPTS_PATH = path.resolve(__dirname, '..', 'prompts.json');

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Only POST requests allowed' };
  }

  const body = JSON.parse(event.body || '{}');
  const {
    message = 'Привет',
    model = 'jamba-large',
    profile = 'default',
    need_search = false,
    customSystem,
    flags = {}
  } = body;

  let prompts = {};
  if (fs.existsSync(PROMPTS_PATH)) {
    prompts = JSON.parse(fs.readFileSync(PROMPTS_PATH, 'utf8'));
  }

  const systemPrompt = customSystem || prompts[profile]?.prompt || prompts['default']?.prompt || 'Ты — помощник. Отвечай ясно и полезно.';

  // Поиск, если требуется
  let webContext = '';
  if (need_search) {
    try {
      const res = await fetch(`https://fenst4r.life/api/search?q=${encodeURIComponent(message)}`);
      const json = await res.json();
      webContext = json.results?.slice(0, 3).map(r => r.snippet).join('\n') || '';
    } catch {}
  }

  const payload = {
    model,
    maxTokens: 1200,
    messages: [
      { role: 'system', content: systemPrompt + (webContext ? `\n\n📡 Из интернета:\n${webContext}` : '') },
      { role: 'user', content: message }
    ]
  };

  try {
    const response = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer 6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    let output = data.choices?.[0]?.message?.content || '❌ Модель не ответила.';

    if (flags.stringify) output = output.replace(/\n/g, ' ');
    if (flags.cleaning) output = output.replace(/[\{\}\[\]]/g, '');
    if (flags.raw) return { statusCode: 200, body: JSON.stringify(data) };

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: output })
    };
  } catch (error) {
    return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
  }
};
