import fetch from 'node-fetch';

// В памяти храним "ожидающие" ответы.
// В продакшене — заменить на Redis или базу.
const pendingAnswers = new Map();

const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e'; // твой AI21 ключ
const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

const SYSTEM_PROMPT = `
Ты — дружелюбный помощник NEIROST4R для Пользователя. Отвечай быстро, просто и по-доброму.
`;

function normalize(text) {
  return text.toLowerCase().replace(/[.,!?—–-]/g, '').trim();
}

export async function handler(event) {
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
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Неверный JSON' }),
    };
  }

  const userId = body.session?.user_id || 'default_user';  // уникальный ID пользователя/сессии
  const userMessageRaw = body.request?.original_utterance || '';
  const normalizedMessage = normalize(userMessageRaw);

  // Обработка команд выхода
  if (['стоп', 'пока', 'выход'].includes(normalizedMessage)) {
    pendingAnswers.delete(userId);
    return respond('До свидания! Возвращайтесь, когда захотите.', true, body.version);
  }


  const userMessageRaw = body.request?.original_utterance || '';

  if (!userMessageRaw.trim()) {
    // Пустое сообщение — ответить пользователю дружелюбно
    return respond(
      'Привет! Пожалуйста, скажи что-нибудь, чтобы я мог ответить.',
      false,
      body.version
    );
  }

  // Обработка помощи
  if (['помощь', 'что ты умеешь'].includes(normalizedMessage)) {
    return respond('Я нейросеть NEIROST4R. Задай вопрос или скажи "Помощь".', false, body.version);
  }

  // Проверяем, если пользователь говорит "готово" — вернуть сохранённый ответ
  if (['готово', 'ответ готов', 'уже готово', 'есть ответ'].includes(normalizedMessage)) {
    if (pendingAnswers.has(userId)) {
      const answer = pendingAnswers.get(userId);
      pendingAnswers.delete(userId);
      return respond(answer, false, body.version);
    } else {
      return respond('Ответ пока не готов. Пожалуйста, подождите немного.', false, body.version);
    }
  }

  // Проверяем, есть ли в памяти готовый ответ (если пользователь повторно пишет вопрос)
  if (pendingAnswers.has(userId)) {
    // Возможно, пользователь переспрашивает раньше, чем ответ готов
    return respond('Я всё ещё работаю над ответом. Спросите меня через пару секунд «Готово».', false, body.version);
  }

  // Запускаем Promise.race с таймаутом
  const timeout = new Promise((resolve) => {
    setTimeout(() => {
      resolve(null);  // null — означает, что время вышло
    }, 2500);
  });

  const getAIResponse = (async () => {
    const payload = {
      model: 'jamba-large',
      maxTokens: 1000,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: userMessageRaw },
      ],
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
        console.error('Ошибка от AI21:', await res.text());
        return 'Извините, нейросеть сейчас недоступна.';
      }

      const data = await res.json();
      const answer = data.choices?.[0]?.message?.content || 'Извините, нейросеть не ответила.';
      return answer;
    } catch (e) {
      console.error('Ошибка обращения к AI21:', e);
      return 'Произошла ошибка при обращении к нейросети.';
    }
  })();

  // Ждём первый завершившийся промис
  const firstResult = await Promise.race([timeout, getAIResponse]);

  if (firstResult === null) {
    // Время вышло — сохраняем запрос для последующего ответа и просим пользователя переспрашивать
    // В фоне запускаем асинхронный запрос, чтобы сохранить ответ когда придёт
    getAIResponse.then((answer) => {
      pendingAnswers.set(userId, answer);
    });

    return respond('Подождите, я готовлю ответ. Спросите меня через пару секунд "Готово".', true, body.version);
  } else {
    // Ответ получен быстро — возвращаем сразу
    return respond(firstResult, false, body.version);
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
