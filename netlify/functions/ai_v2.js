const fetch = require('node-fetch');

exports.handler = async function(event, context) {
  // Проверка на метод POST
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body); // Преобразуем строку в JSON
  } catch (err) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: 'Invalid JSON format in request body' }),
    };
  }

  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  // Параметры запроса с дефолтными значениями
  const profile = body.profile || 'friendly';
  const userMessage = body.message || 'Привет';
  const clean = body.clean || false;
  const formatting = body.formatting !== undefined ? body.formatting : true;
  const raw = body.raw || false;
  const string = body.string || true;
  const model = body.model || 'jamba-large';

  // Проверка на корректность профиля
  if (!['friendly', 'formal', 'funny', 'telethon', 'code', 'custom'].includes(profile)) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Invalid profile. Available values: 'friendly', 'formal', 'funny', 'telethon', 'code', 'custom'" }),
    };
  }

  // Если пришел запрос с -help, возвращаем инструкции
  if (userMessage.toLowerCase() === 'help') {
    const helpMessage = `
      Инструкция по настройке и использованию бота:

      1. Как выбрать модель:
         Укажи параметр model в запросе, чтобы выбрать нужную модель для генерации. Пример: "jamba-large".
         
      2. Как выбрать профиль (промт):
         Примеры:
         - 'telethon' — для работы с Telethon.
         - 'code' — для генерации, переписывания и эмуляции кода.
         - 'formal' — для официальных ответов.
         - 'friendly' — для дружелюбных и позитивных ответов.
         - 'custom' — для точного следования указаниям пользователя.

      3. Как отправить запрос:
         Пример:
         { "profile": "telethon", "message": "Отправить сообщение через Telethon" }

      4. Пример запроса:
         { "profile": "code", "message": "Написать код для отправки сообщения через Telethon" }

      5. Флаги:
         - **formatting**: true/false — Включить или отключить форматирование текста.
         - **raw**: true/false — Возвращать сырые данные.
         - **string**: true/false — Использовать обычные строки без `\n`.
         - **clean**: true/false — Удалять пустые объекты и массивы из ответа.
      
      Для получения этой инструкции снова, отправь 'help'.
    `;

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: helpMessage }),
    };
  }

  // Промты для различных профилей
  const profiles = {
    telethon: `Ты — NEIROST4R, помощник для управления Telegram через юзербота. Ты возвращаешь ТОЛЬКО JSON в формате: 
    {'actions':[{'send_message':{'text':'Текст сообщения'}},{'reply':{'message_id':12345,'text':'Ответ на сообщение'}}]}, без пояснений. 
    Форматы действий: edit_message, send_message, reply, delete_message, pin_message, unpin_message, update_bio, update_username, update_name, send_photo, change_chat_title. 
    Важно: всегда должен быть присутствовать ключ 'reply'. Ты можешь работать с любыми символами, включая эмодзи, специальные символы, кириллицу и латиницу.`,

    code: `Ты — NEIROST4R, помощник для генерации и переписывания кода. Ты должен переписать код в зависимости от задачи и возвращать его в готовом виде. Бот должен следовать чётким указаниям пользователя и давать решение без дополнительных знаков или комментариев. 

    Пример задачи:
    - Задача: Написать код для отправки сообщения через Telethon.
    - Ответ:
    \`\`\`
    from telethon import TelegramClient

    api_id = 'your_api_id'
    api_hash = 'your_api_hash'
    phone_number = 'your_phone_number'

    client = TelegramClient('session_name', api_id, api_hash)

    async def send_message():
        await client.start()
        await client.send_message('username', 'Привет!')

    client.loop.run_until_complete(send_message())
    \`\`\`
    
    Ответ всегда должен быть полностью готовым кодом, без добавления каких-либо пояснений.`,

    friendly: `Ты — нейросеть NEIROST4R. Говори дружелюбно, понятно и доброжелательно. Избегай сложных слов, не используй английский. Помогай с позитивом 😊.`,

    formal: `Ты — нейросеть NEIROST4R. Отвечай официально, соблюдая корректность в языке и формулировках.`,

    funny: `Ты — нейросеть NEIROST4R. Отвечай весело, с мемами и шутками 😎. Никаких английских слов!`,

    custom: `Ты — NEIROST4R. Говори точно по указаниям пользователя.`
  };

  const systemPrompt = profiles[profile] || profiles['friendly'];

  const payload = {
    model: model,
    maxTokens: 1000,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ]
  };

  try {
    // Логируем payload для отладки
    console.log('Request Payload:', JSON.stringify(payload));

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload), // Сериализация объекта в строку
    });

    const data = await response.json();

    // Логируем ответ от API
    console.log('API Response:', JSON.stringify(data));

    if (!response.ok) {
      const errorText = await response.text();
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: errorText }),
      };
    }

    let replyText = data.choices?.[0]?.message?.content || '❌ Нет ответа от модели';

    // Если флаг formatting true, применяем Markdown форматирование
    if (formatting) {
      replyText = applyMarkdownFormatting(replyText);
    }

    // Если флаг raw, возвращаем сырые данные
    if (raw) {
      return {
        statusCode: 200,
        body: JSON.stringify({
          raw_response: data,
        }),
      };
    }

    // Если флаг string, заменяем \n на обычные строки
    if (string) {
      replyText = replyText.replace(/\n/g, ' ');
    }

    // Если clean: true, убираем пустые объекты
    if (clean) {
      replyText = replyText.replace(/\{\}/g, '').replace(/\[\]/g, '');
    }

    return {
      statusCode: 200,
      body: JSON.stringify({
        reply: replyText,
      }),
    };
  } catch (error) {
    // Логируем ошибку
    console.error('Error:', error.message);

    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};

// Функция для применения Markdown форматирования
function applyMarkdownFormatting(text) {
  return text
    .replace(/\*(.*?)\*/g, '**$1**')  // *text* -> **text**
    .replace(/_(.*?)_/g, '_$1_')      // _text_ -> _text_
    .replace(/`(.*?)`/g, '``$1``');   // `text` -> ``text``
}
