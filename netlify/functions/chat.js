import { Client } from 'pg';
import fetch from 'node-fetch';

const PASSWORD = 'asdik10a022'; // Ваш пароль из кода
const TELEGRAM_TOKEN = "8247896267:AAFUuv2xAbmfDlgusWMsc99_74WHpEzB-VE";
const TELEGRAM_API = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;

async function queryDB(query, params = []) {
  const client = new Client({
    connectionString: process.env.NEON_CONNECTION,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();

  try {
    const res = await client.query(query, params);
    return res;
  } finally {
    await client.end();
  }
}

async function sendTelegramMessage(chatId, text) {
  const res = await fetch(`${TELEGRAM_API}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
    }),
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`Telegram API error: ${res.status} - ${errorText}`);
  }

  return res.json();
}

export const handler = async (event) => {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*', // Если нужен CORS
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

  if (action === 'checkPassword' && event.httpMethod === 'POST') {
    if (typeof body.password !== 'string') {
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

  if (action === 'list' && event.httpMethod === 'GET') {
    try {
      const res = await queryDB('SELECT name FROM chats ORDER BY id');
      const chats = res.rows.map((r) => r.name);
      return { statusCode: 200, headers, body: JSON.stringify(chats) };
    } catch (e) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: e.message }) };
    }
  }

  if (action === 'load' && event.httpMethod === 'GET') {
    const tag = query.tag;
    if (!tag) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag required' }) };
    }

    try {
      const chatRes = await queryDB('SELECT id FROM chats WHERE name = $1', [tag]);
      if (chatRes.rowCount === 0) {
        return { statusCode: 404, headers, body: JSON.stringify({ ok: false, message: 'Chat not found' }) };
      }
      const chatId = chatRes.rows[0].id;

      const msgRes = await queryDB(
        'SELECT sender as from, message as text, created_at FROM messages WHERE chat_id = $1 ORDER BY created_at ASC LIMIT 100',
        [chatId]
      );

      return { statusCode: 200, headers, body: JSON.stringify(msgRes.rows) };
    } catch (e) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: e.message }) };
    }
  }

  if (action === 'send' && event.httpMethod === 'POST') {
    const { tag, message } = body;
    if (!tag || !message) {
      return { statusCode: 400, headers, body: JSON.stringify({ ok: false, message: 'Tag and message required' }) };
    }

    try {
      const chatRes = await queryDB('SELECT id, telegram_chat_id FROM chats WHERE name = $1', [tag]);
      if (chatRes.rowCount === 0) {
        return { statusCode: 404, headers, body: JSON.stringify({ ok: false, message: 'Chat not found' }) };
      }
      const chatId = chatRes.rows[0].id;
      const telegramChatId = chatRes.rows[0].telegram_chat_id;

      await queryDB('INSERT INTO messages (chat_id, sender, message) VALUES ($1, $2, $3)', [
        chatId,
        'User',
        message,
      ]);

      if (telegramChatId && TELEGRAM_TOKEN) {
        try {
          await sendTelegramMessage(telegramChatId, message);
        } catch (e) {
          // Можно залогировать ошибку, но не прерывать основной процесс
          console.error('Telegram send error:', e.message);
        }
      }

      return { statusCode: 200, headers, body: JSON.stringify({ ok: true }) };
    } catch (e) {
      return { statusCode: 500, headers, body: JSON.stringify({ ok: false, message: e.message }) };
    }
  }

  return {
    statusCode: 400,
    headers,
    body: JSON.stringify({ ok: false, message: 'Unknown action or method' }),
  };
};
