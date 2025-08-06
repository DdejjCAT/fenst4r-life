// bee.js — серверная функция, node.js

const { Client } = require('pg');  // для работы с PostgreSQL
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'your_secret_key';
const CONNECTION_STRING = process.env.DATABASE_URL || process.env.NEON_CONNECTION;

const client = new Client({
  connectionString: CONNECTION_STRING,
  ssl: { rejectUnauthorized: false }
});

let connected = false;
async function connect() {
  if (!connected) {
    await client.connect();
    connected = true;
  }
}

function generateToken(user) {
  return jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
}

async function authorize(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

async function handler(event, context) {
  await connect();

  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  let body = {};
  try {
    body = JSON.parse(event.body);
  } catch (e) {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const { action, token } = body;

  // Некоторые действия требуют авторизации
  const userData = token ? await authorize(token) : null;

  switch (action) {
    case 'register': {
      const { username, password } = body;
      if (!username || !password) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Нужно username и password' }) };
      }
      const hashed = await bcrypt.hash(password, 10);
      try {
        const res = await client.query('INSERT INTO users(username, password) VALUES($1, $2) RETURNING id, username', [username, hashed]);
        const user = res.rows[0];
        const token = generateToken(user);
        return { statusCode: 200, body: JSON.stringify({ token }) };
      } catch (e) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Пользователь уже существует' }) };
      }
    }

    case 'login': {
      const { username, password } = body;
      if (!username || !password) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Нужно username и password' }) };
      }
      const res = await client.query('SELECT id, username, password FROM users WHERE username=$1', [username]);
      if (res.rows.length === 0) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Пользователь не найден' }) };
      }
      const user = res.rows[0];
      const passOk = await bcrypt.compare(password, user.password);
      if (!passOk) {
        return { statusCode: 400, body: JSON.stringify({ error: 'Неверный пароль' }) };
      }
      const token = generateToken(user);
      return { statusCode: 200, body: JSON.stringify({ token }) };
    }

    case 'getContacts': {
      if (!userData) return { statusCode: 401, body: 'Unauthorized' };
      const res = await client.query('SELECT id, username FROM users WHERE id != $1', [userData.id]);
      return { statusCode: 200, body: JSON.stringify({ contacts: res.rows }) };
    }

    case 'getChats': {
      if (!userData) return { statusCode: 401, body: 'Unauthorized' };
      // Пример: получить чаты пользователя
      const res = await client.query(`
        SELECT c.id, c.name, c.type
        FROM chats c
        JOIN chat_members m ON c.id = m.chat_id
        WHERE m.user_id = $1
      `, [userData.id]);
      return { statusCode: 200, body: JSON.stringify({ chats: res.rows }) };
    }

    case 'getMessages': {
      if (!userData) return { statusCode: 401, body: 'Unauthorized' };
      const { chatId } = body;
      if (!chatId) return { statusCode: 400, body: 'chatId required' };

      const res = await client.query(`
        SELECT m.id, m.content, m.type, m.file_url, u.username as nick
        FROM messages m
        JOIN users u ON m.user_id = u.id
        WHERE m.chat_id = $1
        ORDER BY m.created_at ASC
      `, [chatId]);

      return { statusCode: 200, body: JSON.stringify({ messages: res.rows }) };
    }

    case 'sendMessage': {
      if (!userData) return { statusCode: 401, body: 'Unauthorized' };
      const { chatId, content, type = 'text', fileUrl = null } = body;
      if (!chatId) return { statusCode: 400, body: 'chatId required' };

      await client.query(`
        INSERT INTO messages(chat_id, user_id, content, type, file_url, created_at)
        VALUES ($1, $2, $3, $4, $5, NOW())
      `, [chatId, userData.id, content, type, fileUrl]);

      return { statusCode: 200, body: JSON.stringify({ success: true }) };
    }

    case 'createPrivateChat': {
      if (!userData) return { statusCode: 401, body: 'Unauthorized' };
      const { withUserId } = body;
      if (!withUserId) return { statusCode: 400, body: 'withUserId required' };

      // Проверим есть ли чат между двумя пользователями
      const res = await client.query(`
        SELECT c.id FROM chats c
        JOIN chat_members m1 ON c.id = m1.chat_id AND m1.user_id = $1
        JOIN chat_members m2 ON c.id = m2.chat_id AND m2.user_id = $2
        WHERE c.type = 'private'
      `, [userData.id, withUserId]);

      if (res.rows.length > 0) {
        return { statusCode: 200, body: JSON.stringify({ chatId: res.rows[0].id }) };
      }

      // Создаем чат и участников
      const chatRes = await client.query(`
        INSERT INTO chats(type) VALUES('private') RETURNING id
      `);
      const chatId = chatRes.rows[0].id;
      await client.query('INSERT INTO chat_members(chat_id, user_id) VALUES($1, $2), ($1, $3)', [chatId, userData.id, withUserId]);

      return { statusCode: 200, body: JSON.stringify({ chatId }) };
    }

    case 'createGroupChat': {
      if (!userData) return { statusCode: 401, body: 'Unauthorized' };
      const { name, members } = body;
      if (!name || !Array.isArray(members)) return { statusCode: 400, body: 'name и members обязательны' };

      const chatRes = await client.query(`
        INSERT INTO chats(name, type) VALUES ($1, 'group') RETURNING id
      `, [name]);
      const chatId = chatRes.rows[0].id;

      // Добавляем участников
      const vals = members.map((id, i) => `(${chatId}, $${i + 1})`).join(',');
      await client.query(`
        INSERT INTO chat_members(chat_id, user_id) VALUES ${vals}
      `, members);

      // Добавляем создателя тоже
      await client.query('INSERT INTO chat_members(chat_id, user_id) VALUES ($1, $2)', [chatId, userData.id]);

      return { statusCode: 200, body: JSON.stringify({ chatId }) };
    }

    default:
      return { statusCode: 400, body: JSON.stringify({ error: 'Unknown action' }) };
  }
}

module.exports = { handler };
