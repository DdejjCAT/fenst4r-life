const fs = require("fs");
const path = require("path");

exports.handler = async (event) => {
  const licensePath = path.resolve(__dirname, "license.json");

  let data = {};
  try {
    // Попытка прочитать файл
    const content = fs.readFileSync(licensePath, "utf-8");
    data = JSON.parse(content);
  } catch (e) {
    // Если файла нет или ошибка парсинга — создаём пустой файл
    if (e.code === "ENOENT") {
      // Файл не найден — создаём пустой
      try {
        fs.writeFileSync(licensePath, JSON.stringify({}, null, 2));
        console.log("license.json создан автоматически");
      } catch (writeErr) {
        console.error("Ошибка при создании license.json:", writeErr);
        return {
          statusCode: 500,
          body: JSON.stringify({ error: "Cannot create license.json" }),
        };
      }
    } else {
      // Если ошибка другая (например, парсинг) — возвращаем ошибку
      console.error("Ошибка при чтении license.json:", e);
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "Cannot load license.json" }),
      };
    }
  }

  const { user_id, hwid } = event.queryStringParameters || {};

  if (!user_id || !hwid) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing user_id or hwid" }),
    };
  }

  const record = data[user_id];
  if (!record || record.hwid !== hwid) {
    return {
      statusCode: 200,
      body: JSON.stringify({ valid: false }),
    };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({ valid: true }),
  };
};
