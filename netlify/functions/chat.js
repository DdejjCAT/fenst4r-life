import fetch from 'node-fetch';

const PASSWORD = 'asdik10a022';

const chats = [
  { id: 5199545588, name: 'swlgteam', title: 'SWLG' },
  { id: 7404596587, name: 'error_kill', title: 'EK' },
  { id: 7809269779, name: 'ZeroPoint', title: 'ZPV' },
  { id: 5185202715, name: 'Seretere0566', title: 'S0566' },
];

// Хранилище сообщений (в памяти, сбрасывается при деплое)
const messagesStore = {
  swlgteam: [],
  error_kill: [],
  ZeroPoint: [],
};

// Храним последний update_id, чтобы не брать повторно
let lastUpdateId = 0;

function checkPassword(body, query) {
  const reqPassword = (body && body.password) || (query && query.password);
  return reqPassword === PASSWORD;
}

async function fetchTelegramUpdates(botToken) {
  const url = `https://api.telegram.org/bot${botToken}/getUpdates?offset=${lastUpdateId + 1}&timeout=1`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    if (!data.ok) {
      console.error('Telegram getUpdates error:', data.description);
      return;
    }
    for (const update of data.result) {
      lastUpdateId = update.update_id;
      if (update.message && update.message.chat && update.message.text) {
        // Найдем чат по chat.id
        const chat = chats.find(c => c.id === update.message.chat.id);
        if (chat) {
          // Добавим сообщение в память
          messagesStore[chat.name].push({
            from: update.message.from.username || update.message.from.first_name || 'User',
            text: update.message.text,
            date: update.message.date,
          });
          // Ограничим длину массива, например, 100 сообщений
          if (messagesStore[chat.name].length > 100) {
            messagesStore[chat.name].shift();
          }
        }
      }
    }
  } catch (e) {
    console.error('Error fetching telegram updates:', e);
  }
}

export const handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const query = event.queryStringParameters || {};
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

  const action = query.action || '';

  // Проверка пароля (кроме checkPassword)
  if (action !== 'checkPassword') {
    if (!checkPassword(body, query)) {
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({ ok: false, message: 'Invalid or missing password' }),
      };
    }
  }

  // Ваш токен бота должен храниться в environment variable TG_BOT_TOKEN
  const BOT_TOKEN = "8265491510:AAFi6zR9AOIEhq2D4j2Fct7CUO_v7oJC7q8"
  if (!BOT_TOKEN) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ ok: false, message: 'Bot token not configured' }),
    };
  }

  // Обновляем сообщения из Telegram
  await fetchTelegramUpdates(BOT_TOKEN);

  if (action === 'checkPassword' && event.httpMethod === 'POST') {
    if (body.password === PASSWORD) {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    } else {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: false }) };
    }
  }

  if (action === 'list' && event.httpMethod === 'GET') {
    const list = chats.map(c => ({ name: c.name, title: c.title }));
    return { statusCode: 200, headers, body: JSON.stringify(list) };
  }

  if (action === 'load' && event.httpMethod === 'GET') {
    const tag = query.tag;
    if (!tag || !messagesStore.hasOwnProperty(tag)) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Tag required or invalid' }),
      };
    }
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(messagesStore[tag]),
    };
  }

  if (action === 'send' && event.httpMethod === 'POST') {
    const { tag, message } = body;
    if (!tag || !message) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Tag and message required' }),
      };
    }
    const chat = chats.find(c => c.name === tag);
    if (!chat) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Invalid tag' }),
      };
    }

    // Отправляем сообщение в Telegram
    const sendRes = await fetch(
      `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chat.id,
          text: message,
        }),
      }
    );
    const sendData = await sendRes.json();
    if (!sendData.ok) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ ok: false, message: `Telegram send error: ${sendData.description}` }),
      };
    }

    // Добавляем сообщение в память
    messagesStore[tag].push({ from: 'User', text: message, date: Math.floor(Date.now() / 1000) });
    if (messagesStore[tag].length > 100) messagesStore[tag].shift();

    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  if (action === 'sendall' && event.httpMethod === 'POST') {
    const { message } = body;
    if (!message) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Message required' }),
      };
    }

    let errors = [];
    for (const chat of chats) {
      const sendRes = await fetch(
        `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chat.id,
            text: message,
          }),
        }
      );
      const sendData = await sendRes.json();
      if (!sendData.ok) {
        errors.push(`${chat.name}: ${sendData.description}`);
      } else {
        messagesStore[chat.name].push({ from: 'User', text: message, date: Math.floor(Date.now() / 1000) });
        if (messagesStore[chat.name].length > 100) messagesStore[chat.name].shift();
      }
    }
    if (errors.length) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ ok: false, message: 'Errors: ' + errors.join('; ') }),
      };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  if (action === 'sendstatus' && event.httpMethod === 'POST') {
    const { status } = body;
    if (!['bad', 'normal', 'good'].includes(status)) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Invalid status' }),
      };
    }
    let text = '';
    let color = '';
    switch (status) {
      case 'bad': text = 'Уведомление от ССС: Состояние ужасное'; color = 'red'; break;
      case 'normal': text = 'Уведомление от ССС: Состояние нормальное'; color = 'orange'; break;
      case 'good': text = 'Уведомление от ССС: Состояние хорошее'; color = 'green'; break;
    }
    let errors = [];
    for (const chat of chats) {
      const sendRes = await fetch(
        `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chat.id,
            text,
          }),
        }
      );
      const sendData = await sendRes.json();
      if (!sendData.ok) {
        errors.push(`${chat.name}: ${sendData.description}`);
      } else {
        messagesStore[chat.name].push({ from: 'ССС', text, color, date: Math.floor(Date.now() / 1000) });
        if (messagesStore[chat.name].length > 100) messagesStore[chat.name].shift();
      }
    }
    if (errors.length) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ ok: false, message: 'Errors: ' + errors.join('; ') }),
      };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  return {
    statusCode: 400,
    headers,
    body: JSON.stringify({ ok: false, message: 'Unknown action or method' }),
  };
};
