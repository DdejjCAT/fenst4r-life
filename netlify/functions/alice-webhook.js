const fetch = require('node-fetch');

// Простое хранилище ответов (ключ — session_id, значение — ответ AI)
const aiResponsesCache = {};

// Помощник — сделать запрос к AI21 и сохранить ответ
async function requestAI(sessionId, userMessage) {
  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  const profile = `Ты — дружелюбный помощник NEIROST4R, отвечай коротко и ясно.`;

  const payload = {
    model: 'jamba-large',
    maxTokens: 1000,
    messages: [
      { role: 'system', content: profile },
      { role: 'user', content: userMessage }
    ]
  };

  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      console.error('AI21 error status:', res.status);
      return null;
    }

    const data = await res.json();
    const reply = data.choices?.[0]?.message?.content?.trim() || null;
    if (reply) {
      aiResponsesCache[sessionId] = reply; // сохраняем ответ
      return reply;
    }

    return null;
  } catch (e) {
    console.error('AI21 fetch error:', e);
    return null;
  }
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

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[.,!?—–-]/g, '')
    .trim();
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
  } catch (e) {
    return respond('Неверный JSON', true);
  }

  const sessionId = body.session?.session_id || 'default_session';
  const userMessageRaw = body.request?.original_utterance || '';
  const userMessageNorm = normalize(userMessageRaw);

  // Если пустое сообщение (первый запуск), даём приветствие
  if (!userMessageRaw.trim()) {
    return respond(
      'Привет! Пожалуйста, скажи что-нибудь, чтобы я мог ответить.',
      false,
      body.version
    );
  }

  // Обработка выхода из диалога
  if (['стоп', 'выход', 'пока', 'закрыть', 'закончить', 'до свидания'].includes(userMessageNorm)) {
    // очищаем кэш для сессии
    delete aiResponsesCache[sessionId];
    return respond('До свидания! Если захотите, всегда можете вернуться.', true, body.version);
  }

  // Если пользователь спрашивает "помощь" или "что ты умеешь"
  if (['помощь', 'что ты умеешь'].includes(userMessageNorm)) {
    return respond('Навык использует нейросеть NEIROST4R. Просто задайте вопрос или начните диалог.', false, body.version);
  }

  // Ключевая логика разделения на 2 шага:

  // 1. Если у нас уже есть готовый ответ для этой сессии и пользователь спрашивает "готово" (или похожее)
  if (aiResponsesCache[sessionId] && ['готово', 'готов', 'ответ', 'уже готово', 'ты готов'].includes(userMessageNorm)) {
    const answer = aiResponsesCache[sessionId];
    delete aiResponsesCache[sessionId]; // очистим кэш после выдачи
    return respond(answer, false, body.version);
  }

  // 2. Если ответа нет — говорим "Подождите, я думаю..." и запускаем запрос к AI21 асинхронно,
  //    но ответ сразу не возвращаем, т.к. Яндекс ждёт не больше 3 секунд.

  // Запускаем запрос к AI21, но не ждём ответа — просто сохраняем промис
  requestAI(sessionId, userMessageRaw);

  // Возвращаем пользователю "Подождите, я думаю..."
  return respond('Подождите, я думаю... Спросите меня через пару секунд, когда я буду готов.', false, body.version);
};
