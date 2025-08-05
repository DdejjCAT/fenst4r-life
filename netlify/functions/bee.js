const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*', // Лучше заменить на фронтенд URL для безопасности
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

// Проверка пароля пользователя (для смены ника и удаления аккаунта)
async function checkPassword(client, userId, password) {
  const res = await client.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
  if (res.rowCount === 0) return false;
  return bcrypt.compareSync(password, res.rows[0].password_hash);
}

exports.handler = async function(event) {
  // CORS preflight
  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: CORS_HEADERS, body: '' };
  }

  const client = await connect();

  try {
    if (event.httpMethod === 'POST') {
      let body;
      try {
        body = JSON.parse(event.body);
      } catch {
        return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid JSON' }) };
      }

      switch(body.action) {
        case 'register': {
          const { nick, password, avatarBase64 } = body;
          if (!nick || !password) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick and password required' }) };
          }

          const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [nick]);
          if (exists.rowCount > 0) {
            return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick already exists' }) };
          }

          const hash = bcrypt.hashSync(password, 10);

          await client.query(
            'INSERT INTO users (nick, password_hash, avatar_base64) VALUES ($1, $2, $3)',
            [nick, hash, avatarBase64 || null]
          );
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
        }

        case 'login': {
          const { nick, password } = body;
          if (!nick || !password) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick and password required' }) };
          }
          const res = await client.query('SELECT id, nick, password_hash FROM users WHERE nick = $1', [nick]);
          if (res.rowCount === 0) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid nick or password' }) };
          }
          const user = res.rows[0];
          if (!bcrypt.compareSync(password, user.password_hash)) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid nick or password' }) };
          }
          const token = generateToken(user);
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ token, nick: user.nick }) };
        }

        case 'changeNick': {
          const token = event.headers.authorization?.replace('Bearer ', '');
          const userData = verifyToken(token);
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }

          const { newNick, password } = body;
          if (!newNick || !password) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'New nick and password required' }) };
          }

          // Проверяем пароль
          if (!(await checkPassword(client, userData.id, password))) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid password' }) };
          }

          // Проверяем, что новый ник свободен
          const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [newNick]);
          if (exists.rowCount > 0) {
            return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick already exists' }) };
          }

          await client.query('UPDATE users SET nick = $1 WHERE id = $2', [newNick, userData.id]);
          // Генерируем новый токен с обновлённым ником
          const newToken = generateToken({ id: userData.id, nick: newNick });
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true, nick: newNick, token: newToken }) };
        }

        case 'deleteAccount': {
          const token = event.headers.authorization?.replace('Bearer ', '');
          const userData = verifyToken(token);
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }

          const { password } = body;
          if (!password) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Password required' }) };
          }

          if (!(await checkPassword(client, userData.id, password))) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid password' }) };
          }

          // Удаляем аккаунт и все сообщения пользователя
          await client.query('DELETE FROM messages WHERE user_id = $1', [userData.id]);
          await client.query('DELETE FROM users WHERE id = $1', [userData.id]);
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
        }

        case 'createChannel': {
          const token = event.headers.authorization?.replace('Bearer ', '');
          const userData = verifyToken(token);
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }

          const { name } = body;
          if (!name) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel name required' }) };
          }

          const exists = await client.query('SELECT 1 FROM channels WHERE name = $1', [name]);
          if (exists.rowCount > 0) {
            return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel already exists' }) };
          }

          const res = await client.query('INSERT INTO channels (name) VALUES ($1) RETURNING id, name', [name]);
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true, channel: res.rows[0] }) };
        }

        case 'sendMessage': {
          const token = event.headers.authorization?.replace('Bearer ', '');
          const userData = verifyToken(token);
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }

          const { channel, message } = body;
          if (!channel || !message) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel and message required' }) };
          }

          const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
          if (chRes.rowCount === 0) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid channel' }) };
          }

          await client.query(
            'INSERT INTO messages (channel_id, user_id, message) VALUES ($1, $2, $3)',
            [channel, userData.id, message]
          );
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
        }

        default:
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unknown action' }) };
      }
    }

    if (event.httpMethod === 'GET') {
      const url = new URL(event.rawUrl);
      const action = url.searchParams.get('action');
      const token = event.headers.authorization?.replace('Bearer ', '');
      const userData = verifyToken(token);

      switch(action) {
        case 'channels': {
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }
          const res = await client.query('SELECT id, name FROM channels ORDER BY id');
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
        }

        case 'messages': {
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }
          const channel = url.searchParams.get('channel');
          if (!channel) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel required' }) };
          }
          const chRes = await client.query('SELECT 1 FROM channels WHERE id = $1', [channel]);
          if (chRes.rowCount === 0) {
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
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
        }

        case 'searchChannels': {
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }
          const q = url.searchParams.get('q') || '';
          const res = await client.query(
            'SELECT id, name FROM channels WHERE name ILIKE $1 ORDER BY id LIMIT 50',
            [`%${q}%`]
          );
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
        }

        case 'searchMessages': {
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }
          const q = url.searchParams.get('q') || '';
          const res = await client.query(
            `SELECT m.id, m.message, m.timestamp, u.nick, u.avatar_base64, c.name as channel_name
             FROM messages m
             JOIN users u ON m.user_id = u.id
             JOIN channels c ON m.channel_id = c.id
             WHERE m.message ILIKE $1
             ORDER BY m.timestamp DESC
             LIMIT 100`,
            [`%${q}%`]
          );
          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
        }

        default:
          return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unknown GET action' }) };
      }
    }

    return { statusCode: 405, headers: CORS_HEADERS, body: 'Method Not Allowed' };
  } finally {
    await client.end();
  }
};
