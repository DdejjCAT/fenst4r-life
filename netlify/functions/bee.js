const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*', // или укажи frontend URL
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

async function connect() {
  const client = new Client({ connectionString: CONNECTION_STRING });
  await client.connect();
  return client;
}

function generateToken(user) {
  return jwt.sign({ id: user.id, nick: user.nick }, SECRET, { expiresIn: '7d' });
}

function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

exports.handler = async function(event) {
  // Ответ на preflight OPTIONS запрос
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }
  const client = await connect();

  if (event.httpMethod === 'POST') {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch {
      await client.end();
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid JSON' }) };
    }

    switch(body.action) {
      case 'register': {
        const { nick, password, avatarBase64 } = body;
        if (!nick || !password) {
          await client.end();
          return { statusCode: 400, body: JSON.stringify({ error: 'Nick and password required' }) };
        }

        // Проверка никнейма
        const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [nick]);
        if (exists.rowCount > 0) {
          await client.end();
          return { statusCode: 409, body: JSON.stringify({ error: 'Nick already exists' }) };
        }

        const hash = bcrypt.hashSync(password, 10);

        await client.query(
          'INSERT INTO users (nick, password_hash, avatar_base64) VALUES ($1, $2, $3)',
          [nick, hash, avatarBase64 || null]
        );
        await client.end();
        return { statusCode: 200, body: JSON.stringify({ success: true }) };
      }

      case 'login': {
        const { nick, password } = body;
        if (!nick || !password) {
          await client.end();
          return { statusCode: 400, body: JSON.stringify({ error: 'Nick and password required' }) };
        }
        const res = await client.query('SELECT id, nick, password_hash FROM users WHERE nick = $1', [nick]);
        if (res.rowCount === 0) {
          await client.end();
          return { statusCode: 401, body: JSON.stringify({ error: 'Invalid nick or password' }) };
        }
        const user = res.rows[0];
        if (!bcrypt.compareSync(password, user.password_hash)) {
          await client.end();
          return { statusCode: 401, body: JSON.stringify({ error: 'Invalid nick or password' }) };
        }
        const token = generateToken(user);
        await client.end();
        return { statusCode: 200, body: JSON.stringify({ token, nick: user.nick }) };
      }

      case 'sendMessage': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          await client.end();
          return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        const { channel, message } = body;
        if (!channel || !message) {
          await client.end();
          return { statusCode: 400, body: JSON.stringify({ error: 'Channel and message required' }) };
        }
        // Проверка канала
        const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
        if (chRes.rowCount === 0) {
          await client.end();
          return { statusCode: 400, body: JSON.stringify({ error: 'Invalid channel' }) };
        }

        await client.query(
          'INSERT INTO messages (channel_id, user_id, message) VALUES ($1, $2, $3)',
          [channel, userData.id, message]
        );
        await client.end();
        return { statusCode: 200, body: JSON.stringify({ success: true }) };
      }

      default:
        await client.end();
        return { statusCode: 400, body: JSON.stringify({ error: 'Unknown action' }) };
    }
  }

  if (event.httpMethod === 'GET') {
    const url = new URL(event.rawUrl);
    const action = url.searchParams.get('action');
    const token = event.headers.authorization?.replace('Bearer ', '');
    const userData = verifyToken(token);
    if (!userData) {
      await client.end();
      return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
    }

    switch(action) {
      case 'channels': {
        const res = await client.query('SELECT id, name FROM channels ORDER BY id');
        await client.end();
        return { statusCode: 200, body: JSON.stringify(res.rows) };
      }
      case 'messages': {
        const channel = url.searchParams.get('channel') || 'general';
        const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
        if (chRes.rowCount === 0) {
          await client.end();
          return { statusCode: 400, body: JSON.stringify({ error: 'Invalid channel' }) };
        }
        const res = await client.query(
          `SELECT m.id, m.message, m.timestamp, u.nick, u.avatar_base64
           FROM messages m
           JOIN users u ON m.user_id = u.id
           WHERE m.channel_id = $1
           ORDER BY m.timestamp ASC
           LIMIT 100`,
          [channel]
        );
        await client.end();
        return { statusCode: 200, body: JSON.stringify(res.rows) };
      }
      default:
        await client.end();
        return { statusCode: 400, body: JSON.stringify({ error: 'Unknown GET action' }) };
    }
  }

  await client.end();
  return { statusCode: 405, body: 'Method Not Allowed' };
};
