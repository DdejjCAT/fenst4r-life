const PASSWORD = 'asdik10a022';

const chats = [
  { id: 5199545588, name: 'swlgteam', title: 'SWLG' },
  { id: 7404596587, name: 'error_kill', title: 'EK' },
  { id: 7809269779, name: 'ZeroPoint', title: 'ZPV' },
];

// Хранилище сообщений в памяти (сброс при деплое!)
const messagesStore = {
  swlgteam: [],
  error_kill: [],
  ZeroPoint: [],
};

function checkPassword(body, query) {
  const reqPassword = (body && body.password) || (query && query.password);
  return reqPassword === PASSWORD;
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

  if (action === 'checkPassword' && event.httpMethod === 'POST') {
    if (body.password === PASSWORD) {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    } else {
      return { statusCode: 200, headers, body: JSON.stringify({ ok: false }) };
    }
  }

  if (action === 'list' && event.httpMethod === 'GET') {
    // Возвращаем список чатов
    const list = chats.map(c => ({ name: c.name, title: c.title }));
    return { statusCode: 200, headers, body: JSON.stringify(list) };
  }

  if (action === 'load' && event.httpMethod === 'GET') {
    const tag = query.tag;
    if (!tag || !messagesStore.hasOwnProperty(tag)) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag required or invalid' }) };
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
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag and message required' }) };
    }
    if (!messagesStore.hasOwnProperty(tag)) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Invalid tag' }) };
    }
    messagesStore[tag].push({ from: 'User', text: message });
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  if (action === 'sendall' && event.httpMethod === 'POST') {
    const { message } = body;
    if (!message) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Message required' }) };
    }
    for (const tag in messagesStore) {
      messagesStore[tag].push({ from: 'User', text: message });
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  if (action === 'sendstatus' && event.httpMethod === 'POST') {
    const { status } = body;
    if (!['bad', 'normal', 'good'].includes(status)) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Invalid status' }) };
    }
    let text = '';
    let color = '';
    switch (status) {
      case 'bad': text = 'Уведомление от ССС: Состояние ужасное'; color = 'red'; break;
      case 'normal': text = 'Уведомление от ССС: Состояние нормальное'; color = 'orange'; break;
      case 'good': text = 'Уведомление от ССС: Состояние хорошее'; color = 'green'; break;
    }
    for (const tag in messagesStore) {
      messagesStore[tag].push({ from: 'ССС', text, color });
    }
    return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
  }

  return {
    statusCode: 400,
    headers,
    body: JSON.stringify({ ok: false, message: 'Unknown action or method' }),
  };
};
