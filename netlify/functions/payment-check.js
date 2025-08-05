const https = require("https");
const fs = require("fs");
const path = require("path");

// Путь к JSON-файлам
const LICENSE_PATH = path.join(__dirname, "check_license.json");
const VIP_PATH = path.join(__dirname, "check_vip.json");

// Утилита загрузки платежей от CryptoBot
function fetchJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers }, (res) => {
      let data = "";
      res.on("data", chunk => data += chunk);
      res.on("end", () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error("Invalid JSON"));
        }
      });
    }).on("error", reject);
  });
}

// Загрузка и сохранение JSON
function loadJson(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return {};
  }
}
function saveJson(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
}

exports.handler = async (event) => {
  const { username, user_id } = event.queryStringParameters || {};

  if (!username || !user_id) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing username or user_id" }),
    };
  }

  // Укажи свой токен
  const CRYPTOBOT_TOKEN = "441327:AA7Ilu87PDuWGc3r5hXXrI8ohlgpmLpZVL3";
  const apiUrl = "https://pay.crypt.bot/api/getInvoices";
  const headers = { "Crypto-Pay-API-Token": CRYPTOBOT_TOKEN };

  let invoices;
  try {
    const response = await fetchJson(apiUrl, headers);
    invoices = response.result;
  } catch (err) {
    console.error("Ошибка запроса к CryptoBot:", err);
    return { statusCode: 500, body: "Ошибка загрузки платежей" };
  }

  // Находим успешную оплату
  const invoice = invoices.find(inv =>
    inv.status === "paid" &&
    inv.comment === username &&
    inv.asset === "USDT"
  );

  if (!invoice) {
    return {
      statusCode: 404,
      body: JSON.stringify({ error: "Оплата не найдена" }),
    };
  }

  const amount = parseFloat(invoice.amount);
  const now = new Date();

  // Расчёт даты окончания
  function extendDate(existing, monthsToAdd) {
    let date = existing ? new Date(existing) : now;
    date.setMonth(date.getMonth() + monthsToAdd);
    return date.toISOString();
  }

  if (amount >= 2) {
    const months = Math.floor(amount / 2);
    const vipData = loadJson(VIP_PATH);
    const current = vipData[user_id]?.expiry;
    vipData[user_id] = {
      expiry: extendDate(current, months)
    };
    saveJson(VIP_PATH, vipData);
  }

  if (amount >= 1) {
    const months = Math.floor(amount);
    const licData = loadJson(LICENSE_PATH);
    const current = licData[user_id]?.expiry;
    licData[user_id] = {
      hwid: licData[user_id]?.hwid || "unknown",
      expiry: extendDate(current, months)
    };
    saveJson(LICENSE_PATH, licData);
  }

  return {
    statusCode: 200,
    body: JSON.stringify({ success: true }),
  };
};
