// index.js — единая Netlify Function для всех действий мессенджера

const { Client } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const AWS = require('aws-sdk');
const Busboy = require('busboy');

// Переменные окружения
const SECRET = process.env.JWT_SECRET || 'change_me_please';
const CONNECTION_STRING = process.env.NEON_CONNECTION;
const S3_BUCKET = process.env.S3_BUCKET;

// Настройка AWS S3
const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION,
});

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
};

// Проверка токена
async function verifyToken(token) {
  try { return jwt.verify(token, SECRET); }
  catch { return null; }
}

// Обёртка для работы с БД
async function withDb(fn) {
  const client = new Client({ connectionString: CONNECTION_STRING, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try { return await fn(client); }
  finally { await client.end(); }
}

// Ответ
function makeResponse(statusCode, body) {
  return { statusCode, headers: CORS_HEADERS, body: JSON.stringify(body) };
}

exports.handler = async (event) => {
  if (event.httpMethod === 'OPTIONS') return makeResponse(204, '');

  // Если файл multipart
  if (event.headers['content-type'] && event.headers['content-type'].includes('multipart/form-data')) {
    return handleMultipart(event);
  }

  // JSON body
  const { action, token, ...body } = JSON.parse(event.body || '{}');

  // --- Регистрация ---
  if (action === 'register') {
    const { username, password } = body;
    if (!username || !password) return makeResponse(400, { error: 'username и password обязательны' });

    return withDb(async (db) => {
      const { rowCount } = await db.query('SELECT 1 FROM users WHERE username=$1', [username]);
      if (rowCount) return makeResponse(400, { error: 'Имя пользователя занято' });
      const hash = await bcrypt.hash(password, 10);
      await db.query('INSERT INTO users(username, password_hash) VALUES($1,$2)', [username, hash]);
      return makeResponse(200, { success: true });
    });
  }

  // --- Логин ---
  if (action === 'login') {
    const { username, password } = body;
    return withDb(async (db) => {
      const res = await db.query('SELECT * FROM users WHERE username=$1', [username]);
      const user = res.rows[0];
      if (!user || !await bcrypt.compare(password, user.password_hash)) {
        return makeResponse(401, { error: 'Неверные учётные данные' });
      }
      const token = jwt.sign({ id: user.id, username: user.username }, SECRET, { expiresIn: '7d' });
      return makeResponse(200, { token });
    });
  }

  // Остальные действия требуют верификации
  const userData = await verifyToken(token);
  if (!userData) return makeResponse(401, { error: 'Требуется авторизация' });
  const userId = userData.id;

  // --- Контакты ---
  if (action === 'getContacts') {
    return withDb(async (db) => {
      const res = await db.query('SELECT id, username, avatar_url FROM users WHERE id != $1', [userId]);
      return makeResponse(200, { contacts: res.rows });
    });
  }

  // --- Список чатов ---
  if (action === 'getChats') {
    return withDb(async (db) => {
      const res = await db.query(
        `SELECT c.id, c.name, c.type, c.owner_id FROM chats c
         JOIN chat_members cm ON cm.chat_id=c.id
         WHERE cm.user_id=$1 ORDER BY c.id DESC`,
        [userId]
      );
      return makeResponse(200, { chats: res.rows });
    });
  }

  // --- Сообщения ---
  if (action === 'getMessages') {
    const { chatId } = body;
    return withDb(async (db) => {
      // проверка
      const chk = await db.query('SELECT 1 FROM chat_members WHERE chat_id=$1 AND user_id=$2', [chatId, userId]);
      if (!chk.rowCount) return makeResponse(403, { error: 'Нет доступа' });

      const res = await db.query(
        `SELECT m.id, m.content, m.type, m.file_url, m.created_at,
                u.id as from, u.username as nick
         FROM messages m JOIN users u ON u.id=m.user_id
         WHERE m.chat_id=$1 ORDER BY m.created_at ASC`,
        [chatId]
      );
      return makeResponse(200, { messages: res.rows });
    });
  }

  // --- Отправка сообщения ---
  if (action === 'sendMessage') {
    const { chatId, content, type = 'text', fileUrl } = body;
    return withDb(async (db) => {
      const chk = await db.query('SELECT 1 FROM chat_members WHERE chat_id=$1 AND user_id=$2', [chatId, userId]);
      if (!chk.rowCount) return makeResponse(403, { error: 'Нет доступа' });
      await db.query(
        `INSERT INTO messages(chat_id, user_id, content, type, file_url)
         VALUES($1,$2,$3,$4,$5)`,
        [chatId, userId, content, type, fileUrl || null]
      );
      return makeResponse(200, { success: true });
    });
  }

  // --- Создать групповой чат ---
  if (action === 'createGroupChat') {
    const { name, members = [] } = body;
    return withDb(async (db) => {
      const res = await db.query(
        'INSERT INTO chats(name,type,owner_id) VALUES($1,$2,$3) RETURNING id',
        [name, 'group', userId]
      );
      const chatId = res.rows[0].id;
      const all = [...new Set([userId, ...members])];
      for (const id of all) {
        await db.query('INSERT INTO chat_members(chat_id,user_id) VALUES($1,$2)', [chatId, id]);
      }
      return makeResponse(200, { chatId });
    });
  }

  // --- Создать приватный чат ---
  if (action === 'createPrivateChat') {
    const { withUserId } = body;
    return withDb(async (db) => {
      const exists = await db.query(
        `SELECT c.id FROM chats c
         JOIN chat_members m1 ON m1.chat_id=c.id AND m1.user_id=$1
         JOIN chat_members m2 ON m2.chat_id=c.id AND m2.user_id=$2
         WHERE c.type='private'`,
        [userId, withUserId]
      );
      if (exists.rowCount) return makeResponse(200, { chatId: exists.rows[0].id });
      const res = await db.query(`INSERT INTO chats(type) VALUES('private') RETURNING id`);
      const chatId = res.rows[0].id;
      await db.query(
        'INSERT INTO chat_members(chat_id,user_id) VALUES($1,$2),($1,$3)',
        [chatId, userId, withUserId]
      );
      return makeResponse(200, { chatId });
    });
  }

  // --- Редактировать сообщение ---
  if (action === 'editMessage') {
    const { messageId, newContent } = body;
    return withDb(async (db) => {
      // владелец?
      const res = await db.query('SELECT user_id FROM messages WHERE id=$1', [messageId]);
      if (!res.rowCount || res.rows[0].user_id !== userId) return makeResponse(403, { error: 'Нет прав' });
      await db.query('UPDATE messages SET content=$1 WHERE id=$2', [newContent, messageId]);
      return makeResponse(200, { success: true });
    });
  }

  // --- Удалить сообщение ---
  if (action === 'deleteMessage') {
    const { messageId } = body;
    return withDb(async (db) => {
      const res = await db.query('SELECT user_id FROM messages WHERE id=$1', [messageId]);
      if (!res.rowCount || res.rows[0].user_id !== userId) return makeResponse(403, { error: 'Нет прав' });
      await db.query('DELETE FROM messages WHERE id=$1', [messageId]);
      return makeResponse(200, { success: true });
    });
  }

  // --- Добавить/удалить участника ---
  if (action === 'addMember' || action === 'removeMember') {
    const { chatId, userId: target } = body;
    return withDb(async (db) => {
      // только владелец
      const owner = await db.query('SELECT owner_id FROM chats WHERE id=$1', [chatId]);
      if (!owner.rowCount || owner.rows[0].owner_id !== userId) return makeResponse(403, { error: 'Нет прав' });
      if (action === 'addMember') {
        await db.query('INSERT INTO chat_members(chat_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [chatId, target]);
      } else {
        await db.query('DELETE FROM chat_members WHERE chat_id=$1 AND user_id=$2', [chatId, target]);
      }
      return makeResponse(200, { success: true });
    });
  }

  // --- Переименовать групповой чат ---
  if (action === 'renameChat') {
    const { chatId, newName } = body;
    return withDb(async (db) => {
      const ow = await db.query('SELECT owner_id FROM chats WHERE id=$1', [chatId]);
      if (!ow.rowCount || ow.rows[0].owner_id !== userId) return makeResponse(403, { error: 'Нет прав' });
      await db.query('UPDATE chats SET name=$1 WHERE id=$2', [newName, chatId]);
      return makeResponse(200, { success: true });
    });
  }

  // --- Пометка прочитанным ---
  if (action === 'markRead') {
    const { chatId } = body;
    // реализация: сохраняем в отдельную таблицу read_receipts (chat_id, user_id, last_read)
    return makeResponse(200, { success: true });
  }

  return makeResponse(400, { error: 'Неизвестное действие' });
};

// Обработка multipart для загрузки файлов/фото
async function handleMultipart(event) {
  return new Promise((resolve, reject) => {
    const busboy = new Busboy({ headers: event.headers });
    let chatId;
    let token;
    const fields = {};

    // Прочитать поля
    busboy.on('field', (fieldname, val) => {
      fields[fieldname] = val;
    });

    // Файл
    busboy.on('file', (fieldname, file, filename, encoding, mimetype) => {
      const key = `chats/${fields.chatId}/${Date.now()}_${filename}`;
      const uploadParams = { Bucket: S3_BUCKET, Key: key, Body: file, ContentType: mimetype };
      s3.upload(uploadParams, (err, data) => {
        if (err) return reject(err);
        // после загрузки сохраняем в БД как сообщение
        withDb(async db => {
          const userData = await verifyToken(fields.token);
          if (!userData) throw new Error('Unauthorized');
          await db.query(
            `INSERT INTO messages(chat_id,user_id,content,type,file_url)
             VALUES($1,$2,$3,$4,$5)`,
            [fields.chatId, userData.id, filename, fieldname === 'photo' ? 'photo' : 'file', data.Location]
          );
        }).then(() => resolve(makeResponse(200, { success: true, url: data.Location })))
          .catch(err => reject(err));
      });
    });

    busboy.end(Buffer.from(event.body, 'base64'));
  });
}
