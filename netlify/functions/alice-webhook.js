const fetch = require('node-fetch');

const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';
const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[.,!?—–-]/g, '')
    .trim();
}

function respond(text, endSession, version = '1.0') {
  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      response: { text, end_session: endSession },
      version,
    }),
  };
}

function fetchWithTimeout(url, options, timeout = 2500) {
  return Promise.race([
    fetch(url, options),
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Timeout')), timeout)
    )
  ]);
}

exports.handler = async function(event) {
  if (event.httpMethod === 'GET') {
    return {
      statusCode: 200,
      body: 'NEIROST4R webhook alive',
    };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: 'Method Not Allowed',
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return respond('Неверный JSON', true);
  }

  const userMessageRaw = body.request?.original_utterance || '';
  const userMessageNorm = normalize(userMessageRaw);

  if (!userMessageRaw.trim()) {
    return respond('Привет! Пожалуйста, скажи что-нибудь, чтобы я ответил.', false, body.version);
  }

  if (['стоп', 'выход', 'пока', 'закрыть', 'закончить', 'до свидания'].includes(userMessageNorm)) {
    return respond('До свидания! Если захотите, всегда можете вернуться.', true, body.version);
  }

  if (['помощь', 'что ты умеешь'].includes(userMessageNorm)) {
    return respond('Навык использует нейросеть NEIROST4R. Просто задайте вопрос или начните диалог.', false, body.version);
  }

  const systemPrompt = `Ты — дружелюбный, быстрый и очень лаконичный помощник NEIROST4R. Отвечай коротко, по сути, без воды.`;

  const payload = {
    model: 'jamba-medium', // более лёгкая модель для скорости
    maxTokens: 300,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessageRaw }
    ]
  };

  try {
    const res = await fetchWithTimeout(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    }, 2500);

    if (!res.ok) {
      console.error('AI21 error status:', res.status);
      return respond('Извините, нейросеть сейчас недоступна.', true, body.version);
    }

    const data = await res.json();
    const aiReply = data.choices?.[0]?.message?.content?.trim();

    if (!aiReply) {
      return respond('Извините, нейросеть не ответила.', true, body.version);
    }

    return respond(aiReply, false, body.version);

  } catch (e) {
    console.error('AI21 fetch error:', e);
    return respond('Извините, произошла ошибка при обращении к нейросети.', true, body.version);
  }
};
