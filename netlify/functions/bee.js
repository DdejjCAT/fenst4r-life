const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*', // Можно заменить на фронт URL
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

async function checkPassword(client, userId, password) {
  const res = await client.query('SELECT password_hash FROM users WHERE id = $1', [userId]);
  if (res.rowCount === 0) return false;
  return bcrypt.compareSync(password, res.rows[0].password_hash);
}

exports.handler = async function(event) {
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
          const { nick, password, avatarUrl } = body;
          if (!nick || !password) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick and password required' }) };
          }

          const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [nick]);
          if (exists.rowCount > 0) {
            return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick already exists' }) };
          }

          const hash = bcrypt.hashSync(password, 10);

          const res = await client.query(
            'INSERT INTO users (nick, password_hash, avatar_url) VALUES ($1, $2, $3) RETURNING id, nick',
            [nick, hash, avatarUrl || null]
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

          if (!(await checkPassword(client, userData.id, password))) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid password' }) };
          }

          const exists = await client.query('SELECT 1 FROM users WHERE nick = $1', [newNick]);
          if (exists.rowCount > 0) {
            return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Nick already exists' }) };
          }

          await client.query('UPDATE users SET nick = $1 WHERE id = $2', [newNick, userData.id]);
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

          // Удаляем аккаунт и связанные данные
          await client.query('DELETE FROM messages WHERE user_id = $1', [userData.id]);
          await client.query('DELETE FROM chat_members WHERE user_id = $1', [userData.id]);
          await client.query('DELETE FROM users WHERE id = $1', [userData.id]);

          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true }) };
        }

        case 'createChannel': {
          const token = event.headers.authorization?.replace('Bearer ', '');
          const userData = verifyToken(token);
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }

          const { name, isGroup } = body;
          if (!name) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Channel name required' }) };
          }

          // Проверка уникальности имени для публичных групп
          if (isGroup) {
            const exists = await client.query('SELECT 1 FROM chats WHERE name = $1 AND is_group = true', [name]);
            if (exists.rowCount > 0) {
              return { statusCode: 409, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Group with this name already exists' }) };
            }
          }

          const res = await client.query(
            'INSERT INTO chats (name, is_group) VALUES ($1, $2) RETURNING id, name, is_group',
            [name, !!isGroup]
          );

          // Добавляем создателя в участников
          await client.query('INSERT INTO chat_members (user_id, chat_id) VALUES ($1, $2)', [userData.id, res.rows[0].id]);

          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true, chat: res.rows[0] }) };
        }

        case 'createPrivateChat': {
          // Создаём приватный чат между двумя пользователями
          const token = event.headers.authorization?.replace('Bearer ', '');
          const userData = verifyToken(token);
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }

          const { otherUserId } = body;
          if (!otherUserId || otherUserId === userData.id) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Invalid other user id' }) };
          }

          // Проверяем, есть ли уже приватный чат между этими двумя пользователями
          const existing = await client.query(
            `SELECT c.id FROM chats c
             JOIN chat_members cm1 ON c.id = cm1.chat_id AND cm1.user_id = $1
             JOIN chat_members cm2 ON c.id = cm2.chat_id AND cm2.user_id = $2
             WHERE c.is_group = false`,
            [userData.id, otherUserId]
          );

          if (existing.rowCount > 0) {
            // Возвращаем существующий чат
            return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true, chatId: existing.rows[0].id }) };
          }

          // Создаём новый приватный чат
          const res = await client.query(
            'INSERT INTO chats (is_group) VALUES (false) RETURNING id'
          );

          const chatId = res.rows[0].id;

          // Добавляем участников
          await client.query('INSERT INTO chat_members (user_id, chat_id) VALUES ($1, $2), ($3, $2)', [userData.id, chatId, otherUserId]);

          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify({ success: true, chatId }) };
        }

        case 'sendMessage': {
          const token = event.headers.authorization?.replace('Bearer ', '');
          const userData = verifyToken(token);
          if (!userData) {
            return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
          }

          const { chatId, content } = body;
          if (!chatId || !content) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Chat ID and content required' }) };
          }

          // Проверяем, что пользователь входит в чат
          const memRes = await client.query('SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2', [chatId, userData.id]);
          if (memRes.rowCount === 0) {
            return { statusCode: 403, headers: CORS_HEADERS, body: JSON.stringify({ error: 'You are not a member of this chat' }) };
          }

          await client.query(
            'INSERT INTO messages (chat_id, user_id, content) VALUES ($1, $2, $3)',
            [chatId, userData.id, content]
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

      if (!userData) {
        return { statusCode: 401, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Unauthorized' }) };
      }

      switch(action) {
        case 'myChats': {
          // Получить все чаты пользователя с последним сообщением и инфо о других участниках
          const res = await client.query(
            `SELECT c.id, c.name, c.is_group,
              (SELECT content FROM messages m WHERE m.chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message,
              (SELECT created_at FROM messages m WHERE m.chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message_time
             FROM chats c
             JOIN chat_members cm ON c.id = cm.chat_id
             WHERE cm.user_id = $1
             ORDER BY last_message_time DESC NULLS LAST, c.id DESC`,
            [userData.id]
          );

          return { statusCode: 200, headers: CORS_HEADERS, body: JSON.stringify(res.rows) };
        }

        case 'messages': {
          const chatId = url.searchParams.get('chatId');
          if (!chatId) {
            return { statusCode: 400, headers: CORS_HEADERS, body: JSON.stringify({ error: 'Chat ID required' }) };
          }

          // Проверяем членство
          const memRes = await client.query('SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2', [chatId, userData.id]);
          if (memRes.rowCount === 0) {
            return { statusCode: 403, headers: CORS_HEADERS, body: JSON.stringify({ error: 'You are not a member of this chat' }) };
          }

          const res = await client.query(
            `SELECT m.id, m.content, m.created_at,
              u.nick, u.avatar_url
             FROM messages m
             LEFT JOIN users u ON m.user_id = u.id
             WHERE m.chat_id = $1
             ORDER BY m.created_at ASC
             LIMIT 100`,
            [chatId]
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
