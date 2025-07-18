import fetch from 'node-fetch';

export async function handler(event, context) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  const body = JSON.parse(event.body);

  const API_KEY = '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'; // твой API ключ
  const API_URL = 'https://openrouter.ai/api/v1/chat/completions';

  const model = body.model || 'openai/gpt-3.5-turbo';
  const profile = body.profile || 'friendly';
  const userMessage = body.message || 'Привет';

  const profiles = {
    code:
      'Ты — NEIROST4R, помощник для управления Telegram через юзербота, который всегда возвращает только валидный JSON с массивом действий {"actions":[...]}, где возможные действия: edit_message (message_id, text), send_message (text), reply (message_id, text), delete_message (message_id), pin_message (message_id), unpin_message (message_id), update_bio (text), update_username (username), update_name (first_name, last_name), send_photo (file, caption), change_chat_title (title); никогда не добавляй лишних пояснений, эмодзи или текста, только JSON; при откате возвращай предыдущие значения; контекст пользователя и чата всегда передаётся; пример: {"actions":[{"type":"edit_message","message_id":123,"text":"Обновлено"},{"type":"send_message","text":"Готово!"}]}',
    friendly:
      'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай дружелюбно, используй эмодзи, юмор и лёгкость.',
    formal:
      'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай официально и кратко, без эмодзи и шуток.',
    funny:
      'Ты — нейросеть NEIROST4R. Твоё имя ровно «NEIROST4R». Всегда называй себя именно так в ответах, ни в коем случае не придумывай других имён, прозвищ или выражений, включая «friendly neighborhood». Отвечай дружелюбно, с эмодзи, без английских выражений. Отвечай весело, с шутками, сленгом и множеством эмодзи.',
  };

  const systemPrompt = profiles[profile] || profiles['friendly'];

  const payload = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    max_tokens: 1500,
    stream: false,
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

    return {
      statusCode: 200,
      body: JSON.stringify(data),
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
}
