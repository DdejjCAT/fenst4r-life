import fetch from 'node-fetch';

const BOT_TOKEN = process.env.BOT_TOKEN || '8247896267:AAFUuv2xAbmfDlgusWMsc99_74WHpEzB-VE';

const PASSWORD = 'asdik10a022'; // Защитный пароль для API

// Чаты: name -> { chatId, title }
const CHATS = {
  swlgteam: { chatId: 5199545588, title: 'SWLG' },
  error_kill: { chatId: 7404596587, title: 'EK' },
  ZeroPoint: { chatId: 7809269779, title: 'ZPV' },
};

// Временное хранилище сообщений (потеряется при cold start)
const MESSAGES = {
  swlgteam: [],
  error_kill: [],
  ZeroPoint: [],
};

function sendTelegramMessage(chatId, text) {
  const url = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;
  return fetch(url, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
    }),
  })
  .then(res => res.json());
}

export const handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  };

  const query = event.queryStringParameters || {};
  const action = query.action || '';

  // Парсим тело, если есть
  let body = {};
  if(event.body){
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

  // Проверка пароля для всех действий кроме checkPassword
  if(action !== 'checkPassword'){
    if(!body.password || body.password !== PASSWORD){
      return {
        statusCode: 403,
        headers,
        body: JSON.stringify({ ok: false, message: 'Invalid or missing password' }),
      };
    }
  }

  // Действия API:

  if(action === 'checkPassword' && event.httpMethod === 'POST'){
    if(typeof body.password !== 'string'){
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Password required' }),
      };
    }
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: body.password === PASSWORD }),
    };
  }

  if(action === 'list' && event.httpMethod === 'GET'){
    // Отдаём список чатов
    const list = Object.entries(CHATS).map(([name, {title}]) => ({ name, title }));
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(list),
    };
  }

  if(action === 'load' && event.httpMethod === 'GET'){
    const tag = query.tag;
    if(!tag || !CHATS[tag]){
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Tag required and must be valid' }),
      };
    }
    // Возвращаем последние 100 сообщений из памяти
    const msgs = MESSAGES[tag] || [];
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(msgs.slice(-100)),
    };
  }

  if(action === 'send' && event.httpMethod === 'POST'){
    const { tag, message } = body;
    if(!tag || !message){
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Tag and message required' }),
      };
    }
    if(!CHATS[tag]){
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ ok: false, message: 'Invalid tag' }),
      };
    }
    const chatId = CHATS[tag].chatId;

    // Отправляем сообщение в Telegram
    const tgResp = await sendTelegramMessage(chatId, message);

    if(!tgResp.ok){
      return {
        statusCode: 500,
        headers,
        body: JSON.stringify({ ok: false, message: 'Telegram send error: ' + (tgResp.description || 'unknown') }),
      };
    }

    // Сохраняем в память
    if(!MESSAGES[tag]) MESSAGES[tag] = [];
    MESSAGES[tag].push({
      from: 'User',
      text: message,
      date: Math.floor(Date.now() / 1000),
    });

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ ok: true }),
    };
  }

  // Неизвестное действие
  return {
    statusCode: 400,
    headers,
    body: JSON.stringify({ ok: false, message: 'Unknown action or method' }),
  };
};
