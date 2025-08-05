const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

async function verifyToken(token) {
  try {
    return jwt.verify(token, SECRET);
  } catch {
    return null;
  }
}

async function connectDB() {
  const client = new Client({
    connectionString: CONNECTION_STRING,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();
  return client;
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: CORS_HEADERS,
      body: '',
    };
  }

  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return {
      statusCode: 400,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Invalid JSON' }),
    };
  }

  const { action, token } = body;

  // Действия, не требующие авторизации
  if (action === 'register') {
    const { username, password } = body;
    if (!username || !password) {
      return {
        statusCode: 400,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Username and password required' }),
      };
    }

    const client = await connectDB();

    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        avatar_url TEXT
      );
    `);

    // Проверка на существующего пользователя
    const exists = await client.query('SELECT 1 FROM users WHERE username = $1', [username]);
    if (exists.rowCount > 0) {
      await client.end();
      return {
        statusCode: 409,
        headers: CORS_HEADERS,
        body: JSON.stringify({ error: 'Username already exists' }),
      };
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await client.query('INSERT INTO users (username, password_hash) VALUES ($1, $2)', [username, hashedPassword]);
    await client.end();

    return {
      statusCode: 200,
      headers: CORS_HEADERS,
      body: JSON.stringify({ success: true, message: 'User registered' }),
    };
  }

  // Для всех остальных действий нужна авторизация
  if (!token) {
    return {
      statusCode: 401,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Authorization token required' }),
    };
  }

  const userData = await verifyToken(token);
  if (!userData) {
    return {
      statusCode: 401,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: 'Invalid or expired token' }),
    };
  }

  const client = await connectDB();

  // Создание таблиц, если их нет — можно вынести в отдельный скрипт миграций, но для упрощения здесь
  await client.query(`
    CREATE TABLE IF NOT EXISTS chats (
      id SERIAL PRIMARY KEY,
      name TEXT,
      is_group BOOLEAN NOT NULL DEFAULT FALSE
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS chat_members (
      chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (chat_id, user_id)
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS messages (
      id SERIAL PRIMARY KEY,
      chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
  `);

  try {
    switch (action) {
      case 'login':
        // Не требует токена, но на всякий случай обработать тут тоже можно
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Already logged in' }),
        };

      case 'getChats': {
        // Получаем все чаты пользователя с последним сообщением
        const res = await client.query(`
          SELECT c.id, c.name, c.is_group,
            (SELECT content FROM messages m WHERE m.chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message,
            (SELECT created_at FROM messages m WHERE m.chat_id = c.id ORDER BY created_at DESC LIMIT 1) AS last_message_time
          FROM chats c
          JOIN chat_members cm ON c.id = cm.chat_id
          WHERE cm.user_id = $1
          ORDER BY last_message_time DESC NULLS LAST, c.id DESC
        `, [userData.id]);

        await client.end();

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ chats: res.rows }),
        };
      }

      case 'getMessages': {
        const { chatId } = body;
        if (!chatId) {
          await client.end();
          return {
            statusCode: 400,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'chatId is required' }),
          };
        }

        // Проверяем членство пользователя в чате
        const mem = await client.query('SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2', [chatId, userData.id]);
        if (mem.rowCount === 0) {
          await client.end();
          return {
            statusCode: 403,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'You are not a member of this chat' }),
          };
        }

        const res = await client.query(`
          SELECT m.id, m.content, m.created_at, u.username
          FROM messages m
          JOIN users u ON m.user_id = u.id
          WHERE m.chat_id = $1
          ORDER BY m.created_at ASC
          LIMIT 100
        `, [chatId]);

        await client.end();

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ messages: res.rows }),
        };
      }

      case 'createGroupChat': {
        const { name } = body;
        if (!name) {
          await client.end();
          return {
            statusCode: 400,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'Chat name is required' }),
          };
        }

        // Создаем групповый чат
        const chatRes = await client.query('INSERT INTO chats (name, is_group) VALUES ($1, TRUE) RETURNING id, name', [name]);
        const chat = chatRes.rows[0];

        // Добавляем создателя в участников
        await client.query('INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2)', [chat.id, userData.id]);

        await client.end();

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ success: true, chat }),
        };
      }

      case 'createPrivateChat': {
        const { otherUserId } = body;
        if (!otherUserId || otherUserId === userData.id) {
          await client.end();
          return {
            statusCode: 400,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'Invalid otherUserId' }),
          };
        }

        // Проверяем, есть ли уже приватный чат между этими пользователями
        const existing = await client.query(`
          SELECT c.id FROM chats c
          JOIN chat_members cm1 ON c.id = cm1.chat_id AND cm1.user_id = $1
          JOIN chat_members cm2 ON c.id = cm2.chat_id AND cm2.user_id = $2
          WHERE c.is_group = false
        `, [userData.id, otherUserId]);

        if (existing.rowCount > 0) {
          await client.end();
          return {
            statusCode: 200,
            headers: CORS_HEADERS,
            body: JSON.stringify({ chatId: existing.rows[0].id }),
          };
        }

        // Создаем новый приватный чат
        const newChat = await client.query('INSERT INTO chats (is_group) VALUES (false) RETURNING id');
        const chatId = newChat.rows[0].id;

        // Добавляем участников
        await client.query(
          'INSERT INTO chat_members (chat_id, user_id) VALUES ($1, $2), ($1, $3)',
          [chatId, userData.id, otherUserId]
        );

        await client.end();

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ chatId }),
        };
      }

      case 'sendMessage': {
        const { chatId, content } = body;
        if (!chatId || !content) {
          await client.end();
          return {
            statusCode: 400,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'chatId and content required' }),
          };
        }

        // Проверяем членство
        const mem = await client.query('SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2', [chatId, userData.id]);
        if (mem.rowCount === 0) {
          await client.end();
          return {
            statusCode: 403,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'You are not a member of this chat' }),
          };
        }

        await client.query('INSERT INTO messages (chat_id, user_id, content) VALUES ($1, $2, $3)', [chatId, userData.id, content]);
        await client.end();

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ success: true }),
        };
      }

      case 'deleteChat': {
        const { chatId } = body;
        if (!chatId) {
          await client.end();
          return {
            statusCode: 400,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'chatId required' }),
          };
        }

        // Проверяем, что пользователь состоит в этом чате
        const mem = await client.query('SELECT 1 FROM chat_members WHERE chat_id = $1 AND user_id = $2', [chatId, userData.id]);
        if (mem.rowCount === 0) {
          await client.end();
          return {
            statusCode: 403,
            headers: CORS_HEADERS,
            body: JSON.stringify({ error: 'You are not a member of this chat' }),
          };
        }

        // Удаляем чат (сообщения и участники удалятся по каскаду)
        await client.query('DELETE FROM chats WHERE id = $1', [chatId]);
        await client.end();

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ success: true }),
        };
      }

      case 'getContacts': {
        // Получаем список всех пользователей кроме текущего
        const res = await client.query('SELECT id, username, avatar_url FROM users WHERE id != $1 ORDER BY username ASC', [userData.id]);
        await client.end();

        return {
          statusCode: 200,
          headers: CORS_HEADERS,
          body: JSON.stringify({ contacts: res.rows }),
        };
      }

      default:
        await client.end();
        return {
          statusCode: 400,
          headers: CORS_HEADERS,
          body: JSON.stringify({ error: 'Unknown action' }),
        };
    }
  } catch (err) {
    return {
      statusCode: 500,
      headers: CORS_HEADERS,
      body: JSON.stringify({ error: err.message }),
    };
  }
};
