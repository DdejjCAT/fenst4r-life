import fetch from 'node-fetch';

export async function handler(event, context) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  const body = JSON.parse(event.body);

  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e'; // Твой ключ AI21 Studio
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  const profile = body.profile || 'friendly';
  const userMessage = body.message || 'Привет';

  const profiles = {
    code: `Ты — NEIROST4R, помощник для управления Telegram через юзербота. Ты возвращаешь ТОЛЬКО JSON: {"actions":[{...}]}, без пояснений. Форматы действий: edit_message, send_message, reply, delete_message, pin_message, unpin_message, update_bio, update_username, update_name, send_photo, change_chat_title.`,
    formal: `Ты — нейросеть NEIROST4R. Говори официально, без эмодзи и шуток. Имя только NEIROST4R.`,
    funny: `Ты — нейросеть NEIROST4R 🤖. Отвечай весело, с эмодзи, мемами и шутками 😎. Никаких английских слов!`,
    friendly: `Ты — нейросеть NEIROST4R. Говори дружелюбно, понятно и доброжелательно. Избегай сложных слов, не используй английский. Помогай с позитивом 😊.`
  };

  const systemPrompt = profiles[profile] || profiles['friendly'];

  const helpMessage = `
    **Инструкция по настройке и использованию бота для Telethon**:

    1. **Как выбрать модель**:
       - Укажи параметр **model** в запросе, чтобы выбрать нужную модель для генерации.
       - Пример модели: 'jamba-large'. Ты можешь использовать другие модели в зависимости от доступных.

    2. **Как выбрать профиль (промт)**:
       - Профиль (или промт) — это стиль общения бота. Ты можешь выбрать один из следующих:
         - **'code'** — Формат для работы с командой **Telethon**. Бот будет генерировать действия в формате JSON, которые могут быть переданы в код бота для работы с Telethon.
         - **'formal'** — Для официальных ответов.
         - **'funny'** — Для неформальных, юмористических ответов с мемами и эмодзи.
         - **'friendly'** — Для дружелюбных и позитивных ответов.

    3. **Пример настройки**:
       Чтобы выбрать стиль общения бота, укажи в запросе параметр **profile**:
       ```json
       {
         "profile": "code",
         "message": "Как отправить сообщение через Telethon?"
       }
       ```

    4. **Пример кода для Telethon**:
       Если ты выбрал профиль **'code'**, бот будет возвращать инструкции по форматированию запросов для работы с Telethon. Вот пример кода для **Telethon**:

       ```python
       from telethon import TelegramClient

       # Вставь свой API ID и API Hash
       api_id = 'your_api_id'
       api_hash = 'your_api_hash'

       client = TelegramClient('session_name', api_id, api_hash)

       async def main():
           # Пример: отправить сообщение в чат
           await client.start()
           await client.send_message('username_or_chat_id', 'Привет, это сообщение от бота!')

       client.loop.run_until_complete(main())
       ```

       В коде выше:
       - Ты создаешь объект **TelegramClient** с использованием **api_id** и **api_hash**.
       - Метод **send_message** отправляет сообщение в чат или пользователю.

    5. **Как работать с ответами**:
       Если ты отправляешь запрос с параметром **profile** как **'code'**, то бот будет генерировать ответы в виде JSON, которые могут быть использованы для выполнения команд в Telethon. Пример запроса:

       ```json
       {
         "profile": "code",
         "message": "Отправь сообщение в чат"
       }
       ```

       Ответ будет в виде JSON, который ты можешь передать в Telethon:

       ```json
       {
         "actions": [
           {
             "action": "send_message",
             "params": {
               "chat_id": "username_or_chat_id",
               "message": "Привет, это сообщение от бота!"
             }
           }
         ]
       }
       ```

       Этот JSON можно обработать в коде и выполнить действия в Telethon.

    6. **Как обрабатывать ошибки**:
       - Если в запросе будет ошибка, бот вернёт сообщение с описанием ошибки.
       - Пример ошибки: "Неверный формат запроса", "Не удалось подключиться к API".

    7. **Получить инструкцию снова**:
       Чтобы получить эти инструкции снова, отправь команду **help**.

  `;

  if (userMessage.toLowerCase() === 'help') {
    return {
      statusCode: 200,
      body: JSON.stringify({
        reply: helpMessage
      }),
    };
  }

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

    return {
      statusCode: 200,
      body: JSON.stringify({
        reply: data.choices?.[0]?.message?.content || '❌ Нет ответа от модели'
      }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
}
