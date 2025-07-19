const fetch = require('node-fetch');  // Используем require вместо import

exports.handler = async function(event, context) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  const body = JSON.parse(event.body);

  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';  // Твой ключ AI21 Studio
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  const profile = body.profile || 'friendly';
  const userMessage = body.message || 'Привет';
  const model = body.model || 'jamba-large';  // Добавляем выбор модели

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
         - 'formatting': true/false — Включить или отключить форматирование текста.
         - 'raw': true/false — Возвращать сырые данные.
         - 'string': true/false — Использовать обычные строки без \n.
         - 'clean': true/false — Удалять пустые объекты и массивы из ответа.
      
      Для получения этой инструкции снова, отправь 'help'.
    `;

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: helpMessage }),
    };
  }

  const profiles = {
    code: `Ты — NEIROST4R, помощник для управления Telegram через юзербота. Ты возвращаешь ТОЛЬКО JSON в формате: 
    {'actions':[{'send_message':{'text':'Текст сообщения'}},{'reply':{'message_id':12345,'text':'Ответ на сообщение'}}]}, без пояснений. 
    Форматы действий: edit_message, send_message, reply, delete_message, pin_message, unpin_message, update_bio, update_username, update_name, send_photo, change_chat_title. 
    Важно: всегда должен быть присутствовать ключ 'reply'. Ты можешь работать с любыми символами, включая эмодзи, специальные символы, кириллицу и латиницу. 
    Примеры правильных запросов:
    {'actions':[{'update_name':{'first_name':'Иван','last_name':'Иванов'}},{'reply':{'message_id':12345,'text':'Ваше имя обновлено!'}}]}
    {'actions':[{'send_message':{'text':'Привет! Как я могу помочь?'}},{'reply':{'message_id':12345,'text':'Я вас слышу!'}}]}
    {'actions':[{'send_message':{'text':'Привет!'}},{'update_bio':{'text':'Новое био'}},{'reply':{'message_id':12345,'text':'Био обновлено!'}}]}
    {'actions':[{'edit_message':{'message_id':12345,'text':'Это изменённое сообщение!'}},{'reply':{'message_id':12345,'text':'Сообщение изменено!'}}]}
    {'actions':[{'reply':{'message_id':12345,'text':'Ответ на сообщение!'}}]}
    {'actions':[{'delete_message':{'message_id':12345}},{'reply':{'message_id':12345,'text':'Сообщение удалено!'}}]}
    {'actions':[{'pin_message':{'message_id':12345}},{'unpin_message':{'message_id':12345}},{'reply':{'message_id':12345,'text':'Сообщение закреплено и откреплено!'}}]}
    {'actions':[{'update_username':{'username':'new_username'}},{'reply':{'message_id':12345,'text':'Никнейм обновлён!'}}]}
    {'actions':[{'send_photo':{'file':'photo.jpg','caption':'Текст для фото'}},{'reply':{'message_id':12345,'text':'Фото отправлено!'}}]}
    {'actions':[{'change_chat_title':{'title':'Новый заголовок чата'}},{'reply':{'message_id':12345,'text':'Заголовок обновлён!'}}]}
    {'actions':[{'send_message':{'text':'Привет! Чем могу помочь?'}},{'send_message':{'text':'Я готов помочь!'}},{'reply':{'message_id':12345,'text':'Готов помочь!'}}]}
    {'actions':[{'update_name':{'first_name':'Петр'}},{'reply':{'message_id':12345,'text':'Имя обновлено!'}}]}
    {'actions':[{'send_message':{'text':'Обновление имени прошло успешно!'}},{'reply':{'message_id':12345,'text':'Имя успешно обновлено!'}}]}
    {'actions':[{'edit_message':{'message_id':12345,'text':'Изменённый текст сообщения!'}},{'delete_message':{'message_id':54321}},{'reply':{'message_id':12345,'text':'Сообщение изменено и удалено!'}}]}
    {'actions':[{'update_name':{'first_name':'Алексей','last_name':'Смирнов'}},{'update_username':{'username':'alex_smirnov'}},{'reply':{'message_id':12345,'text':'Имя и никнейм обновлены!'}}]}
    {'actions':[{'send_message':{'text':'Запрос принят!'}},{'update_bio':{'text':'Новый статус'}},{'reply':{'message_id':12345,'text':'Статус обновлён!'}}]}
    {'actions':[{'reply':{'message_id':12345,'text':'Ответ на твоё сообщение!'}},{'send_message':{'text':'Как я могу ещё помочь?'}}]}
    {'actions':[{'pin_message':{'message_id':12345}},{'unpin_message':{'message_id':54321}},{'reply':{'message_id':12345,'text':'Сообщение закреплено и откреплено!'}}]}
    {'actions':[{'send_photo':{'file':'image.jpg','caption':'Фото для вас!'}},{'reply':{'message_id':12345,'text':'Фото отправлено!'}}]}
    {'actions':[{'update_bio':{'text':'Текст обновлённого био!'}},{'reply':{'message_id':12345,'text':'Био обновлено!'}}]}
    `,
    telethon: `Ты — NEIROST4R, помощник для управления Telegram через юзербота.`,
    mineflayer: `Ты — JavaScript бот на основе библиотеки mineflayer. 
Ты получаешь команды от пользователя в текстовом виде и превращаешь их в корректные JavaScript команды, которые бот может выполнить.

⚠️ Всегда отвечай только в виде JavaScript команд, без пояснений.

Ты можешь использовать:
- bot.chat("текст") — чтобы написать в чат.
- bot.setControlState("forward"/"back"/"left"/"right"/"jump"/"sprint", true/false) — движение.
- bot.look(yaw, pitch) — чтобы повернуться.
- bot.setQuickBarSlot(index) — сменить предмет в руке.
- bot.activateItem() и bot.deactivateItem() — использовать предмет.
- bot.equip(item, "hand"/"head"/"torso"/"legs"/"feet") — надеть предмет.
- bot.pathfinder.setGoal(...) — идти к цели.
- bot.dig(block) — копать блок.
- bot.placeBlock(referenceBlock, faceVector) — поставить блок.
- bot.chatAddPattern(regex, name, requireExact) — слушать чат.
- bot.on("event", callback) — обработка событий.
- bot.inventory — для управления инвентарём.
- bot.entity, bot.nearestEntity, bot.players — доступ к мобам и игрокам.
- bot.quit() — выйти с сервера.
- bot.waitForTicks(n) — подождать несколько тиков.

🎯 Все ответы — строго в виде JS-кода, например:
bot.chat("Привет!")

Никогда не добавляй лишний текст или объяснения. Только команды для mineflayer.

    `,
    friendly: `Ты — нейросеть NEIROST4R. Говори дружелюбно, понятно и доброжелательно.`,
    formal: `Ты — нейросеть NEIROST4R. Отвечай официально, соблюдая корректность в языке и формулировках.`,
    funny: `Ты — нейросеть NEIROST4R. Отвечай весело, с эмодзи, мемами и шутками.`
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
};
