const { Pool } = require('pg');

exports.handler = async (event) => {
  // 1. Проверка тела запроса
  if (!event.body) {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ error: "Пустое тело запроса" })
    };
  }

  // 2. Подключение к БД
  const pool = new Pool({
    connectionString: process.env.NETLIFY_DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    // 3. Парсинг данных
    const data = JSON.parse(event.body);
    
    // 4. Запрос к БД
    const client = await pool.connect();
    const result = await client.query(
      'SELECT * FROM licenses WHERE user_id = $1 AND hwid = $2',
      [data.user_id, data.hwid]
    );
    client.release();

    if (result.rows.length === 0) {
      return {
        statusCode: 404,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: "error", message: "Лицензия не найдена" })
      };
    }

    // 5. Успешный ответ
    const license = result.rows[0];
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: "ok",
        license_exp: license.expiry_date,
        is_banned: license.is_banned,
        is_admin: license.is_admin
      })
    };

  } catch (err) {
    // 6. Обработка ошибок
    console.error("Ошибка:", err);
    return {
      statusCode: 500,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ 
        status: "error",
        message: err.message 
      })
    };
  }
};
