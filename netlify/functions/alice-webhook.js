const fetch = require('node-fetch');

exports.handler = async function(event, context) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: 'Method Not Allowed',
    };
  }

  let body;

  try {
    body = JSON.parse(event.body);
  } catch {
    return {
      statusCode: 400,
      body: 'Bad Request',
    };
  }

  const userMessageRaw = body.request?.original_utterance || '';
  const userMessage = userMessageRaw.trim().toLowerCase();

  // Обработаем специальные команды "помощь" и "что ты умеешь?"
  if (userMessage === 'помощь' || userMessage === 'что ты умеешь?') {
    const helpText = 
      "Этот навык подключен к нейросети NEIROST4R. " +
      "Вы можете задавать любые вопросы, вести диалог и получать ответы в режиме реального времени. " +
      "Просто говорите или пишите свои запросы, и я постараюсь помочь. " +
      "Для начала скажите, например, 'Привет' или задайте любой вопрос.";

    return {
      statusCode: 200,
      body: JSON.stringify({
        response: {
          text: helpText,
          end_session: false,
        },
        version: body.version,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    };
  }

  // Приветственное сообщение при пустом запросе или "привет"
  if (userMessage === '' || userMessage === 'привет') {
    const welcomeText = 
      "Привет! Это навык с нейросетью NEIROST4R. " +
      "Задавайте любые вопросы или скажите 'Помощь', чтобы узнать, что я умею.";

    return {
      statusCode: 200,
      body: JSON.stringify({
        response: {
          text: welcomeText,
          end_session: false,
        },
        version: body.version,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    };
  }

  // Для всех остальных сообщений отправляем запрос к NEIROST4R
  try {
    const aiResponse = await fetch('https://fenst4r.life/api/ai_v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: "Alice",
        message: userMessageRaw,
        model: "jamba-large"
      }),
    });

    if (!aiResponse.ok) {
      throw new Error(`NEIROST4R API error: ${aiResponse.statusText}`);
    }

    const data = await aiResponse.json();
    const aiAnswer = data.result || 'Извините, я не смогла ответить.';

    return {
      statusCode: 200,
      body: JSON.stringify({
        response: {
          text: aiAnswer,
          end_session: false,
        },
        version: body.version,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    };

  } catch (error) {
    console.error(error);
    return {
      statusCode: 500,
      body: JSON.stringify({
        response: {
          text: 'Произошла ошибка при обработке запроса.',
          end_session: true,
        },
        version: body.version,
      }),
      headers: {
        'Content-Type': 'application/json',
      },
    };
  }
};
