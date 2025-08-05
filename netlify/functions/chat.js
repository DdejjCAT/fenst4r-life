import fetch from 'node-fetch';

const PASSWORD = 'asdik10a022';
const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_API = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;

let chats = {
  swlgteam: {
    telegram_chat_id: -1001234567890,
    messages: []
  },
  error_kill: {
    telegram_chat_id: -1009876543210,
    messages: []
  },
  ZeroPoint: {
    telegram_chat_id: -1001122334455,
    messages: []
  }
};

async function sendTelegramMessage(chatId, text) {
  if (!TELEGRAM_TOKEN) throw new Error('Telegram token not set');
  const res = await fetch(`${TELEGRAM_API}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(`Telegram API error: ${res.status} - ${error}`);
  }
  return res.json();
}

export const handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const query = event.queryStringParameters || {};
  const action = query.action || '';

  let body = {};
  if (event.body) {
    try {
      body = JSON.parse(event.body);
    } catch {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Invalid JSON' }),
      };
    }
  }

  // Проверка пароля
  if (action === 'checkPassword' && event.httpMethod === 'POST') {
    if (typeof body.password !== 'string') {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Password required' }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: body.password === PASSWORD }) };
  }

  // Список чатов
  if (action === 'list' && event.httpMethod === 'GET') {
    return { statusCode: 200, headers, body: JSON.stringify(Object.keys(chats)) };
  }

  // Загрузка сообщений чата
  if (action === 'load' && event.httpMethod === 'GET') {
    const tag = query.tag;
    if (!tag || !chats[tag]) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag invalid or missing' }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify(chats[tag].messages) };
  }

  // Отправка сообщения
  if (action === 'send' && event.httpMethod === 'POST') {
    const { tag, message } = body;
    if (!tag || !message || !chats[tag]) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag or message invalid/missing' }) };
    }

    const msgObj = { from: 'User', text: message, created_at: new Date().toISOString() };
    chats[tag].messages.push(msgObj);

    // Отправить в Telegram
    if (chats[tag].telegram_chat_id && TELEGRAM_TOKEN) {
      try {
        await sendTelegramMessage(chats[tag].telegram_chat_id, message);
      } catch (e) {
        console.error('Telegram send error:', e.message);
      }
    }

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  return {
    statusCode: 400,
    headers,
    body: JSON.stringify({ ok: false, message: 'Unknown action or method' }),
  };
};
