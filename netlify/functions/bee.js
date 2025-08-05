const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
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
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  const client = await connect();

  if (event.httpMethod === 'POST') {
    let body;
    try {
      body = JSON.parse(event.body);
    } catch {
      await client.end();
      return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid JSON' }) };
    }

    switch(body.action) {
      case 'register': {
        const { nick, password, avatarBase64 } = body;
        if (!nick || !password) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick and password required' }) };
        }
        const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [nick]);
        if (exists.rowCount > 0) {
          await client.end();
          return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick already exists' }) };
        }
        const hash = bcrypt.hashSync(password, 10);
        await client.query(
          'INSERT INTO users (nick, password_hash, avatar_base64) VALUES ($1, $2, $3)',
          [nick, hash, avatarBase64 || null]
        );
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
      }

      case 'login': {
        const { nick, password } = body;
        if (!nick || !password) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick and password required' }) };
        }
        const res = await client.query('SELECT id, nick, password_hash FROM users WHERE nick = $1', [nick]);
        if (res.rowCount === 0) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid nick or password' }) };
        }
        const user = res.rows[0];
        if (!bcrypt.compareSync(password, user.password_hash)) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid nick or password' }) };
        }
        const token = generateToken(user);
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ token, nick: user.nick }) };
      }

      case 'sendMessage': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        const { channel, message } = body;
        if (!channel || !message) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel and message required' }) };
        }
        const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
        if (chRes.rowCount === 0) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid channel' }) };
        }
        await client.query(
          'INSERT INTO messages (channel_id, user_id, message) VALUES ($1, $2, $3)',
          [channel, userData.id, message]
        );
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
      }

      case 'createChannel': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        const { name, type } = body;
        if (!name || !type) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Name and type required' }) };
        }
        const exists = await client.query('SELECT 1 FROM channels WHERE name = $1', [name]);
        if (exists.rowCount > 0) {
          await client.end();
          return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel name already exists' }) };
        }
        await client.query('INSERT INTO channels (name, type) VALUES ($1, $2)', [name, type]);
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
      }

      case 'searchChannels': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        const { query } = body;
        if (!query) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Query required' }) };
        }
        const res = await client.query(
          "SELECT id, name, type FROM channels WHERE name ILIKE '%' || $1 || '%' ORDER BY id",
          [query]
        );
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
      }

      case 'searchMessages': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        const { channel, query } = body;
        if (!channel || !query) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel and query required' }) };
        }
        const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
        if (chRes.rowCount === 0) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid channel' }) };
        }
        const res = await client.query(
          `SELECT m.id, m.message, m.timestamp, u.nick, u.avatar_base64
           FROM messages m
           JOIN users u ON m.user_id = u.id
           WHERE m.channel_id = $1 AND m.message ILIKE '%' || $2 || '%'
           ORDER BY m.timestamp ASC
           LIMIT 100`,
          [channel, query]
        );
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
      }

      case 'changeNick': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        const { newNick } = body;
        if (!newNick) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'New nick required' }) };
        }
        const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [newNick]);
        if (exists.rowCount > 0) {
          await client.end();
          return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick already exists' }) };
        }
        await client.query('UPDATE users SET nick = $1 WHERE id = $2', [newNick, userData.id]);
        const updatedUser = { id: userData.id, nick: newNick };
        const newToken = generateToken(updatedUser);
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true, token: newToken, nick: newNick }) };
      }

      case 'deleteAccount': {
        const token = event.headers.authorization?.replace('Bearer ', '');
        const userData = verifyToken(token);
        if (!userData) {
          await client.end();
          return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
        }
        // Удаляем сообщения пользователя
        await client.query('DELETE FROM messages WHERE user_id = $1', [userData.id]);
        // Удаляем пользователя
        await client.query('DELETE FROM users WHERE id = $1', [userData.id]);
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
      }

      default:
        await client.end();
        return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unknown action' }) };
    }
  }

  if (event.httpMethod === 'GET') {
    const url = new URL(event.rawUrl);
    const action = url.searchParams.get('action');
    const token = event.headers.authorization?.replace('Bearer ', '');
    const userData = verifyToken(token);

    if (!userData) {
      await client.end();
      return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
    }

    switch(action) {
      case 'channels': {
        const res = await client.query('SELECT id, name, type FROM channels ORDER BY id');
        await client.end();
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
      }
      case 'messages': {
        const channel = url.searchParams.get('channel') || 'general';
        const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
        if (chRes.rowCount === 0) {
          await client.end();
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid channel' }) };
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
        return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
      }
      default:
        await client.end();
        return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unknown GET action' }) };
    }
  }

  await client.end();
  return { statusCode: 405, headers: CORS_HEADERS, body: 'Method Not Allowed' };
};
