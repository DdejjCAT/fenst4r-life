import fetch from 'node-fetch';

const PASSWORD = 'asdik10a022';

const chats = [
  { id: 5199545588, name: 'swlgteam', title: 'SWLG' },
  { id: 7404596587, name: 'error_kill', title: 'EK' },
  { id: 7809269779, name: 'ZeroPointV', title: 'ZPV' },
  { id: 5185202715, name: 'Seretere0566', title: 'SERE' },
  { id: 5217043881, name: 'Ralsei_siga', title: 'ZEPEN' },
];

const messagesStore = {
  swlgteam: [],
  error_kill: [],
  ZeroPoint: [],
  Seretere0566: [],
};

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
        const chat = chats.find(c => c.id === update.message.chat.id);
        if (chat) {
          messagesStore[chat.name].push({
            from: update.message.from.username || update.message.from.first_name || 'User',
            text: update.message.text,
            date: update.message.date,
          });
          if (messagesStore[chat.name].length > 100) messagesStore[chat.name].shift();
        }
      }
    }
  } catch (e) {
    console.error('Error fetching telegram updates:', e);
  }
}

async function sendTelegramMessage(botToken, chat, text, from = 'User', color = null) {
  const last = messagesStore[chat.name].at(-1);
  if (last && last.text === text) {
    console.log(`Duplicate message to ${chat.name}, skipped.`);
    return { ok: true, skipped: true };
  }

  const res = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chat.id,
        text,
      }),
    }
  );
  const data = await res.json();
  if (!data.ok) return { ok: false, error: data.description };

  messagesStore[chat.name].push({
    from,
    text,
    date: Math.floor(Date.now() / 1000),
    ...(color ? { color } : {}),
  });
  if (messagesStore[chat.name].length > 100) messagesStore[chat.name].shift();
  return { ok: true };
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
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Invalid JSON' }) };
    }
  }

  const action = query.action || '';

  if (action !== 'checkPassword' && !checkPassword(body, query)) {
    return {
      statusCode: 403,
      headers,
      body: JSON.stringify({ ok: false, message: 'Invalid or missing password' }),
    };
  }

  const BOT_TOKEN = process.env.TG_BOT_TOKEN || "your-token-here"; // Заменить перед деплоем
  if (!BOT_TOKEN) {
    return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: 'Bot token not configured' }) };
  }

  await fetchTelegramUpdates(BOT_TOKEN);

  if (action === 'checkPassword' && event.httpMethod === 'POST') {
    return { statusCode: 200, headers, body: JSON.stringify({ ok: body.password === PASSWORD }) };
  }

  if (action === 'list' && event.httpMethod === 'GET') {
    return { statusCode: 200, headers, body: JSON.stringify(chats.map(c => ({ name: c.name, title: c.title }))) };
  }

  if (action === 'load' && event.httpMethod === 'GET') {
    const tag = query.tag;
    if (!tag || !messagesStore[tag]) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag required or invalid' }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify(messagesStore[tag]) };
  }

  if (action === 'send' && event.httpMethod === 'POST') {
    const { tag, message } = body;
    if (!tag || !message) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag and message required' }) };
    }
    const chat = chats.find(c => c.name === tag);
    if (!chat) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Invalid tag' }) };
    }

    const result = await sendTelegramMessage(BOT_TOKEN, chat, message);
    if (!result.ok) {
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ ok: false, message: `Telegram send error: ${result.error}` }),
      };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true, skipped: result.skipped || false }) };
  }

  if (action === 'sendall' && event.httpMethod === 'POST') {
    const { message } = body;
    if (!message) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Message required' }) };
    }

    const results = await Promise.all(chats.map(c => sendTelegramMessage(BOT_TOKEN, c, message)));
    const errors = results
      .map((r, i) => (!r.ok ? `${chats[i].name}: ${r.error}` : null))
      .filter(Boolean);

    if (errors.length) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: 'Errors: ' + errors.join('; ') }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  if (action === 'sendstatus' && event.httpMethod === 'POST') {
    const { status } = body;
    const valid = {
      bad: { text: 'Уведомление от ССС: Состояние ужасное', color: 'red' },
      normal: { text: 'Уведомление от ССС: Состояние нормальное', color: 'orange' },
      good: { text: 'Уведомление от ССС: Состояние хорошее', color: 'green' },
    };

    if (!valid[status]) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Invalid status' }) };
    }

    const { text, color } = valid[status];
    const results = await Promise.all(chats.map(c => sendTelegramMessage(BOT_TOKEN, c, text, 'ССС', color)));
    const errors = results
      .map((r, i) => (!r.ok ? `${chats[i].name}: ${r.error}` : null))
      .filter(Boolean);

    if (errors.length) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: 'Errors: ' + errors.join('; ') }) };
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  return {
    statusCode: 400,
    headers,
    body: JSON.stringify({ ok: false, message: 'Unknown action or method' }),
  };
};
