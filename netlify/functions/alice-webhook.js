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

  const userMessage = body.request?.original_utterance || '';

  try {
    const aiResponse = await fetch('https://fenst4r.life/api/ai_v2', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profile: "Alice",
        message: userMessage,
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
