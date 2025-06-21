const { Client } = require('pg');

// Преобразование snake_case → camelCase (например: is_vip → isVip)
const camelize = (obj) =>
  Object.fromEntries(
    Object.entries(obj).map(([k, v]) =>
      [k.replace(/_([a-z])/g, (_, char) => char.toUpperCase()), v]
    )
  );

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const { user_id, hwid, action } = JSON.parse(event.body);
  console.log(`▶️ Action: ${action}, user_id: ${user_id}, hwid: ${hwid}`);

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();

    const res = await client.query('SELECT * FROM licenses WHERE user_id = $1', [user_id]);
    if (res.rowCount === 0) {
      return {
        statusCode: 404,
        body: JSON.stringify({ status: "error", message: "Лицензия не найдена" })
      };
    }

    // Преобразуем поля из snake_case в camelCase
    const license = camelize(res.rows[0]);
    console.log("🧾 LICENSE DATA:", license);  // <-- отладка

    const baseResponse = {
      status: "ok",
      isVip: license.isVip,
      isAdmin: license.isAdmin,
      isBanned: license.isBanned,
      licenseExp: license.expiryDate
    };

    // Проверка полной лицензии
    if (action === "check_license") {
      if (license.hwid !== hwid) {
        return {
          statusCode: 403,
          body: JSON.stringify({ status: "error", message: "HWID не совпадает", hwidMatch: false })
        };
      }

      return {
        statusCode: 200,
        body: JSON.stringify({ ...baseResponse, hwidMatch: true })
      };
    }

    // Проверка VIP статуса
    if (action === "check_vip") {
      return {
        statusCode: 200,
        body: JSON.stringify(baseResponse)
      };
    }

    // Неизвестное действие
    return {
      statusCode: 400,
      body: JSON.stringify({ status: "error", message: "Неизвестный action" })
    };

  } catch (err) {
    console.error("🔥 Ошибка:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ status: "error", message: err.message })
    };
  } finally {
    await client.end();
  }
};
