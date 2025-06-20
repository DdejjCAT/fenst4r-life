// netlify/functions/check_license.js
const fetch = require('node-fetch');

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const { user_id, hwid } = JSON.parse(event.body);
  console.log(`🔍 Запрос лицензии: user_id=${user_id}, hwid=${hwid}`);

  try {
    // Загружаем JSON с лицензиями
    const response = await fetch('https://raw.githubusercontent.com/ваш-аккаунт/репозиторий/main/licenses.json');
    let licenses = await response.json();
    
    // Если пользователя нет в базе
    if (!licenses[user_id]) {
      console.log(`❌ Пользователь ${user_id} не найден`);
      return { statusCode: 404, body: JSON.stringify({ status: "error", message: "Лицензия не найдена" }) };
    }

    const userLicense = licenses[user_id];
    const now = new Date();
    const expiryDate = new Date(userLicense.expiry);

    // Проверка срока действия
    if (expiryDate < now) {
      console.log(`⌛ Лицензия ${user_id} истекла`);
      return { statusCode: 403, body: JSON.stringify({ status: "error", message: "Лицензия истекла" }) };
    }

    // Если HWID уже привязан
    if (userLicense.allowed_hwid.includes(hwid)) {
      console.log(`✅ HWID ${hwid} подтвержден`);
      return {
        statusCode: 200,
        body: JSON.stringify({
          status: "ok",
          license_exp: userLicense.expiry,
          is_vip: userLicense.is_vip,
          is_admin: userLicense.is_admin
        })
      };
    }

    // Добавляем новый HWID
    userLicense.allowed_hwid.push(hwid);
    console.log(`➕ Новый HWID добавлен: ${hwid}`);

    // Здесь должен быть код для обновления JSON на GitHub
    // await updateOnGitHub(licenses);

    return {
      statusCode: 200,
      body: JSON.stringify({
        status: "ok",
        license_exp: userLicense.expiry,
        is_vip: userLicense.is_vip,
        is_admin: userLicense.is_admin,
        message: "Новый HWID добавлен"
      })
    };

  } catch (err) {
    console.error(`🔥 Ошибка: ${err.message}`);
    return { statusCode: 500, body: JSON.stringify({ status: "error", message: err.message }) };
  }
};
