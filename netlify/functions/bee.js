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

async function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  try {
    const body = JSON.parse(event.body);
    const { action, token } = body;

    const client = new Client({
      connectionString: CONNECTION_STRING,
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();

    // --- Инициализация таблиц (для простоты, лучше делать миграции отдельно) ---
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        avatar_url TEXT
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS chats (
        id SERIAL PRIMARY KEY,
        name TEXT,
        type TEXT NOT NULL, -- 'private' или 'group'
        owner_id INTEGER REFERENCES users(id)
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS chat_members (
        id SERIAL PRIMARY KEY,
        chat_id INTEGER REFERENCES chats(id),
        user_id INTEGER REFERENCES users(id)
      );
    `);
    await client.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        chat_id INTEGER REFERENCES chats(id),
        user_id INTEGER REFERENCES users(id),
        content TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // --- Обработка регистрации ---
    if (action === 'register') {
      const { username, password } = body;
      if (!username || !password) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Username and password required' }),
        };
      }

      const existing = await client.query('SELECT id FROM users WHERE username=$1', [username]);
      if (existing.rows.length > 0) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Username already exists' }),
        };
      }

      const password_hash = await bcrypt.hash(password, 10);
      await client.query('INSERT INTO users (username, password_hash) VALUES ($1, $2)', [username, password_hash]);

      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ success: true, message: 'User registered' }),
      };
    }

    // --- Авторизация ---
    if (action === 'login') {
      const { username, password } = body;
      if (!username || !password) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Username and password required' }),
        };
      }

      const res = await client.query('SELECT * FROM users WHERE username = $1', [username]);
      const user = res.rows[0];
      if (!user) {
        await client.end();
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'User not found' }),
        };
      }

      const valid = await bcrypt.compare(password, user.password_hash);
      if (!valid) {
        await client.end();
        return {
          statusCode: 401,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Invalid password' }),
        };
      }

      const token = jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ token }),
      };
    }

    // --- Дальше действия требуют токена и валидации ---
    const userData = await verifyToken(token);
    if (!userData) {
      await client.end();
      return {
        statusCode: 401,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Authorization token required or invalid' }),
      };
    }

    const userId = userData.id;

    // --- Получить список контактов (все пользователи, кроме себя) ---
    if (action === 'getContacts') {
      const res = await client.query('SELECT id, username, avatar_url FROM users WHERE id != $1', [userId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ contacts: res.rows }),
      };
    }

    // --- Получить список чатов пользователя ---
    if (action === 'getChats') {
      const res = await client.query(`
        SELECT c.id, c.name, c.type
        FROM chats c
        JOIN chat_members cm ON cm.chat_id = c.id
        WHERE cm.user_id = $1
        ORDER BY c.id DESC
      `, [userId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ chats: res.rows }),
      };
    }

    // --- Получить сообщения конкретного чата ---
    if (action === 'getMessages') {
      const { chatId } = body;
      if (!chatId) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'chatId required' }),
        };
      }
      // Проверим что пользователь состоит в чате
      const memberCheck = await client.query('SELECT * FROM chat_members WHERE chat_id=$1 AND user_id=$2', [chatId, userId]);
      if (memberCheck.rows.length === 0) {
        await client.end();
        return {
          statusCode: 403,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Access denied to this chat' }),
        };
      }
      const res = await client.query(`
        SELECT m.id, m.content, m.created_at, u.username as nick, u.id as from
        FROM messages m
        JOIN users u ON u.id = m.user_id
        WHERE m.chat_id = $1
        ORDER BY m.created_at ASC
      `, [chatId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ messages: res.rows }),
      };
    }

    // --- Отправить сообщение ---
    if (action === 'sendMessage') {
      const { chatId, message } = body;
      if (!chatId || !message) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'chatId and message required' }),
        };
      }
      // Проверка участия в чате
      const memberCheck = await client.query('SELECT * FROM chat_members WHERE chat_id=$1 AND user_id=$2', [chatId, userId]);
      if (memberCheck.rows.length === 0) {
        await client.end();
        return {
          statusCode: 403,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Access denied to this chat' }),
        };
      }
      await client.query('INSERT INTO messages (chat_id, user_id, content) VALUES ($1, $2, $3)', [chatId, userId, message]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ success: true }),
      };
    }

    // --- Создать групповой чат ---
    if (action === 'createGroupChat') {
      const { name } = body;
      if (!name) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Chat name required' }),
        };
      }
      const res = await client.query(
        'INSERT INTO chats (name, type, owner_id) VALUES ($1, $2, $3) RETURNING id',
        [name, 'group', userId]
      );
      const chatId = res.rows[0].id;
      // Добавляем создателя в чат
      await client.query('INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2)', [chatId, userId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ chatId }),
      };
    }

    // --- Создать приватный чат с другим пользователем ---
    if (action === 'createPrivateChat') {
      const { withUserId } = body;
      if (!withUserId) {
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'withUserId required' }),
        };
      }
      // Проверим есть ли уже приватный чат с этим пользователем
      const existingChat = await client.query(`
        SELECT c.id FROM chats c
        JOIN chat_members cm1 ON cm1.chat_id = c.id AND cm1.user_id = $1
        JOIN chat_members cm2 ON cm2.chat_id = c.id AND cm2.user_id = $2
        WHERE c.type = 'private'
      `, [userId, withUserId]);
      if (existingChat.rows.length > 0) {
        await client.end();
        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ chatId: existingChat.rows[0].id }),
        };
      }
      // Создадим новый чат
      const res = await client.query(
        'INSERT INTO chats (type) VALUES ($1) RETURNING id',
        ['private']
      );
      const chatId = res.rows[0].id;
      // Добавим участников
      await client.query('INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2), ($1, $3)', [chatId, userId, withUserId]);
      await client.end();
      return {
        statusCode: 200,
        headers: CORS_HEADERS,
        body: JSON.stringify({ chatId }),
      };
    }

    await client.end();

    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Unknown action' }),
    };

  } catch (err) {
    console.error('Error:', err);
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
