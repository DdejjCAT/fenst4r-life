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

  // Если пришел запрос с -help, возвращаем инструкции
  if (userMessage.toLowerCase() === 'help') {
    const helpMessage = `
      Инструкция по настройке и использованию бота:
      
      1. Как выбрать модель:
         Укажи параметр model в запросе, чтобы выбрать нужную модель для генерации. Пример: "jamba-large".
         
      2. Как выбрать профиль (промт):
         Промт задает стиль общения бота. Примеры:
         - 'code' — для работы с Telethon, форматы действий: edit_message, send_message и т.д.
         - 'formal' — для официальных ответов.
         - 'funny' — для неформальных, юмористических ответов с мемами и эмодзи.
         - 'friendly' — для дружелюбных и позитивных ответов.
         
      3. Как отправить запрос:
         Для отправки сообщения укажи в запросе параметр message, например:
         { "profile": "friendly", "message": "Как настроить Telethon?" }
         
      4. Пример запроса:
         {
           "profile": "code",
           "message": "Отправить сообщение через Telethon"
         }
         
      5. Как обрабатывать ошибки:
         Если будет ошибка в запросе, бот вернет сообщение с подробным описанием ошибки.

      Для получения этой инструкции снова, отправь 'help'.
    `;

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: helpMessage }),
    };
  }

  const profiles = {
    code: `Ты — NEIROST4R, помощник для управления Telegram через юзербота. Ты возвращаешь ТОЛЬКО JSON с действиями в формате: {"actions":[{...}]}, без пояснений. Форматы поддерживаемых действий и примеры: edit_message (редактирование сообщения, example: {"message_id": 12345, "text": "Обновленное сообщение"}), send_message (отправка сообщения, example: {"text": "Привет! Как я могу помочь?"}), reply (ответ на сообщение, example: {"message_id": 12345, "text": "Вот ответ на ваше сообщение"}), delete_message (удаление сообщения, example: {"message_id": 12345}), pin_message (закрепление сообщения, example: {"message_id": 12345}), unpin_message (открепление сообщения), update_bio (обновление био, example: {"text": "Новое описание для био"}), update_username (обновление юзернейма, example: {"username": "новый_юзернейм"}), update_name (обновление имени и фамилии, example: {"first_name": "Имя", "last_name": "Фамилия"}), send_photo (отправка фото, example: {"file": "https://example.com/photo.jpg", "caption": "Фото из интернета"}), change_chat_title (изменение названия чата, example: {"title": "Новое название чата"}), mute_chat (выключение уведомлений, example: {"chat_id": 12345, "muted": true}), unmute_chat (включение уведомлений, example: {"chat_id": 12345, "muted": false}), kick_member (выгнать пользователя, example: {"user_id": 12345}), ban_user (заблокировать пользователя, example: {"user_id": 12345}), unban_user (разблокировать пользователя, example: {"user_id": 12345}), add_admin (добавить администратора, example: {"user_id": 12345}), remove_admin (удалить администратора, example: {"user_id": 12345}), send_sticker (отправить стикер, example: {"sticker": "https://example.com/sticker.webp"}), forward_message (переслать сообщение, example: {"message_id": 12345, "chat_id": 54321}), change_chat_photo (изменить фото чата, example: {"file": "https://example.com/photo.jpg"}), change_profile_picture (изменить фото профиля, example: {"file": "https://example.com/profile.jpg"}), leave_chat (покинуть чат, example: {"chat_id": 12345}), pin_message_by_id (закрепить сообщение по ID, example: {"message_id": 12345})`,
    formal: `Ты — нейросеть NEIROST4R. Говори официально, без эмодзи и шуток. Имя только NEIROST4R.`,
    funny: `Ты — нейросеть NEIROST4R 🤖. Отвечай весело, с эмодзи, мемами и шутками 😎. Никаких английских слов!`,
    friendly: `Ты — нейросеть NEIROST4R. Говори дружелюбно, понятно и доброжелательно. Избегай сложных слов, не используй английский. Помогай с позитивом 😊.`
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
