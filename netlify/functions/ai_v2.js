const fetch = require('node-fetch');  // Используем require вместо import

exports.handler = async function(event, context) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  const body = JSON.parse(event.body);

  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e'; // Твой ключ AI21 Studio
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  // Задаем значения по умолчанию
  const profile = body.profile || 'friendly';
  const userMessage = body.message || 'Привет';
  const formatting = body.formatting || false;  // Форматирование включено по умолчанию
  const raw = body.raw || false;  // Возвращать только текст (без структуры JSON) по умолчанию
  const string = body.string || true;  // Заменять \n на обычные строки по умолчанию
  const clean = body.clean || false;  // Флаг очистки по умолчанию отключен

  // Если пришел запрос с -help, возвращаем инструкции
  if (userMessage.toLowerCase() === 'help') {
    const helpMessage = `
      Инструкция по настройке и использованию бота:

      1. Как выбрать модель:
         Укажи параметр model в запросе, чтобы выбрать нужную модель для генерации. Пример: "jamba-large".
         
      2. Как выбрать профиль (промт):
         Промт задает стиль общения бота. Примеры:
         - 'telethon' — для работы с Telethon, форматы действий: edit_message, send_message и т.д.
         - 'code' — для генерации, переписывания и эмуляции кода. Бот может переписать код в зависимости от задач.
         - 'formal' — для официальных ответов.
         - 'funny' — для неформальных, юмористических ответов с мемами и эмодзи.
         - 'friendly' — для дружелюбных и позитивных ответов.
         - 'custom' — для точного следования указаниям пользователя.

      3. Как отправить запрос:
         Для отправки сообщения укажи в запросе параметр message, например:
         { "profile": "telethon", "message": "Отправить сообщение через Telethon" }
         
      4. Пример запроса для 'telethon':
         { "profile": "telethon", "message": "Отправить сообщение через Telethon" }
         
      5. Пример запроса для 'code':
         { "profile": "code", "message": "Задача: Написать код для отправки сообщения через Telethon" }

      6. **Флаги**:
         В запросах можно использовать следующие флаги для настройки поведения бота:
         
         - **`formatting`**: `true/false` — Включить или отключить форматирование текста (по умолчанию `true`).
         - **`raw`**: `true/false` — Возвращать сырые данные (по умолчанию `false`).
         - **`string`**: `true/false` — Использовать обычные строки без `\n` (по умолчанию `true`).
         - **`clean`**: `true/false` — Удалять пустые объекты и массивы из ответа (по умолчанию `false`).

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

    funny: `Ты — нейросеть NEIROST4R. Отвечай весело, с эмодзи, мемами и шутками 😎. Никаких английских слов!`,

    custom: `Ты — NEIROST4R. Говори и отвечай точно по тому промту, который указал пользователь. Точно следуй указаниям пользователя без изменений.`
  };

  const systemPrompt = profiles[profile] || profiles['friendly'];

  const payload = {
    model: "jamba-large",
    maxTokens: 1000,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ]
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

    let replyText = data.choices?.[0]?.message?.content || '❌ Нет ответа от модели';

    // Если нужно форматирование, применяем Markdown
    if (formatting) {
      replyText = applyMarkdownFormatting(replyText);
    }

    // Если флаг raw, возвращаем оригинальный JSON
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
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};

// Функция для применения простого Markdown форматирования
function applyMarkdownFormatting(text) {
  // Пример форматирования: добавляем жирный шрифт и ссылки
  return text
    .replace(/\*(.*?)\*/g, '**$1**')  // Преобразуем *text* в **text**
    .replace(/_(.*?)_/g, '_$1_')      // Преобразуем _text_ в _text_
    .replace(/`(.*?)`/g, '``$1``');   // Преобразуем `text` в ``text``
}
