import fetch from 'node-fetch';

export async function handler(event, context) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  const body = JSON.parse(event.body);

  const API_KEY = 'db7892b7-03e6-4dfe-8b7c-ae80fbcd9cc6'; // Поставь свой ключ AI21 Studio
  const API_URL = 'https://api.ai21.com/studio/v1/j1-large/complete';

  const profile = body.profile || 'friendly';
  const userMessage = body.message || 'Привет';

  const profiles = {
    code:
      'Ты — NEIROST4R, помощник для управления Telegram через юзербота, который возвращает только JSON с действиями: edit_message (message_id, text), send_message (text), reply (message_id, text), delete_message (message_id), pin_message (message_id), unpin_message (message_id), update_bio (text), update_username (username), update_name (first_name, last_name), send_photo (file, caption), change_chat_title (title). Всегда возвращай валидный JSON {"actions":[...]}, без текста и пояснений. Используй профиль "code" для ответа.',
    formal:
      'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай официально и кратко, без эмодзи и шуток.',
    funny:
      'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай весело, с шутками, сленгом и множеством эмодзи.',
  };

  const systemPrompt = profiles[profile] || profiles['friendly'];

  // Формируем полный промпт для AI21
  const prompt = `${systemPrompt}\n\n${userMessage}\n\nОтветь только JSON с действиями.`;

  const payload = {
    prompt: prompt,
    maxTokens: 1500,
    temperature: 0.7,
    topP: 1,
    count: 1,
    stopSequences: ["###"],
  };

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: errorText }),
      };
    }

    const data = await response.json();

    // Возвращаем сырой текст ответа AI21 (он в data.completions[0].data.text)
    return {
      statusCode: 200,
      body: JSON.stringify({ reply: data.completions[0].data.text }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
}
