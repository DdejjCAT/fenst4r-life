import fetch from 'node-fetch';

// Пароль для входа
const PASSWORD = 'asdik10a022';

// Telegram token (заполнить в переменных окружения Netlify)
const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;

const API_TELEGRAM = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;

// Пример статичных чатов с тегами
const CHATS = [
  { id: 5199545588, name: 'swlgteam', title: 'SWLG' },
  { id: 7404596587, name: 'error_kill', title: 'EK' },
  { id: 7809269779, name: 'ZeroPoint', title: 'ZPV' },
];

// Хранение сообщений в памяти (в формате { chatName: [{from,text,date}] })
// **Ограничение: при перезапуске функции память сбрасывается**
const messagesStorage = {
  swlgteam: [],
  error_kill: [],
  ZeroPoint: [],
};

// Для getUpdates — последний update_id
let lastUpdateId = 0;

// Вспомогательная функция для отправки сообщения через Telegram API
async function sendTelegramMessage(chatId, text) {
  const url = `${API_TELEGRAM}/sendMessage`;
  const body = { chat_id: chatId, text };
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.description || 'Telegram send error');
  return data.result;
}

// Получить чат по имени
function getChatByName(name) {
  return CHATS.find(c => c.name === name);
}

// Добавить сообщение в память, ограничивая до 100 штук
function addMessageToStorage(chatName, msg) {
  if (!messagesStorage[chatName]) messagesStorage[chatName] = [];
  messagesStorage[chatName].push(msg);
  if (messagesStorage[chatName].length > 100) {
    messagesStorage[chatName].shift();
  }
}

export const handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const { action } = event.queryStringParameters || {};

  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Invalid JSON' }) };
    }
  }

  // === Проверка пароля ===
  if (action === 'checkPassword' && event.httpMethod === 'POST') {
    const { password } = body;
    if (typeof password !== 'string') {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Password required' }) };
    }
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: password === PASSWORD }),
    };
  }

  // === Получение списка чатов ===
  if (action === 'list' && event.httpMethod === 'GET') {
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(CHATS.map(c => c.name)),
    };
  }

  // === Загрузка сообщений ===
  if (action === 'load' && event.httpMethod === 'GET') {
    const tag = event.queryStringParameters?.tag;
    if (!tag) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag required' }) };
    }
    if (!getChatByName(tag)) {
      return { statusCode: 404, headers, body: JSON.stringify({ ok: false, message: 'Chat not found' }) };
    }

    // Возвращаем сообщения из памяти
    const memMessages = messagesStorage[tag] || [];

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(memMessages),
    };
  }

  // === Отправка сообщения ===
  if (action === 'send' && event.httpMethod === 'POST') {
    const { tag, message } = body;
    if (!tag || !message) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag and message required' }) };
    }

    const chat = getChatByName(tag);
    if (!chat) {
      return { statusCode: 404, headers, body: JSON.stringify({ ok: false, message: 'Chat not found' }) };
    }

    try {
      // Отправляем в Telegram (например, сюда подставить id чата)
      // Здесь важно, чтобы у тебя был соответствующий chat_id для отправки!
      // Для примера — будем считать, что chat.id === Telegram chat_id
      const sentMsg = await sendTelegramMessage(chat.id, message);

      // Сохраняем в память (от кого "User")
      addMessageToStorage(tag, {
        from: 'User',
        text: message,
        date: Math.floor(Date.now() / 1000),
      });

      return { statusCode: 200, headers, body: JSON.stringify({ ok: true, sentMsg }) };
    } catch (e) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: e.message }) };
    }
  }

  // === Polling getUpdates ===
  if (action === 'pollUpdates' && event.httpMethod === 'GET') {
    if (!TELEGRAM_BOT_TOKEN) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: 'TELEGRAM_BOT_TOKEN not set' }) };
    }
    const url = `${API_TELEGRAM}/getUpdates?offset=${lastUpdateId + 1}&timeout=0`;
    try {
      const res = await fetch(url);
      const data = await res.json();
      if (!data.ok) {
        return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: data.description }) };
      }
      if (data.result.length > 0) {
        lastUpdateId = Math.max(...data.result.map(u => u.update_id));

        // Разбираем входящие сообщения
        for (const update of data.result) {
          if (!update.message || !update.message.text) continue;

          const chatId = update.message.chat.id;
          const text = update.message.text;
          const fromUser = update.message.from.username || update.message.from.first_name || 'Unknown';

          // Найдем tag для этого chatId (по id в CHATS)
          const chat = CHATS.find(c => c.id === chatId);
          if (!chat) continue; // если чат не найден — пропускаем

          // Сохраняем сообщение в память
          addMessageToStorage(chat.name, {
            from: fromUser,
            text,
            date: update.message.date,
          });
        }
      }
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    } catch (e) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: e.message }) };
    }
  }

  // Если экшн не найден
  return {
    statusCode: 400,
    headers,
    body: JSON.stringify({ ok: false, message: 'Unknown action or method' }),
  };
};
