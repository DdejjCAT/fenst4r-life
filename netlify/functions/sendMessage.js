const fetch = require("node-fetch");
const fs = require("fs");
const path = require("path");

const TOKEN = "8247896267:AAFUuv2xAbmfDlgusWMsc99_74WHpEzB-VE"; // Замени на токен бота
const TAGS = {
  swlgteam: 5199545588,
  error_kill: 7404596587,
  ZeroPoint: 7809269779
};

exports.handler = async (event) => {
  const { message, tag } = JSON.parse(event.body || "{}");
  if (!TAGS[tag]) return { statusCode: 400, body: "invalid tag" };

  const chatId = TAGS[tag];
  const res = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: "POST",
    body: JSON.stringify({ chat_id: chatId, text: message }),
    headers: { "Content-Type": "application/json" }
  });

  const chatPath = path.resolve(__dirname, `../../data/chat/${tag}.json`);
  let history = [];
  if (fs.existsSync(chatPath)) {
    history = JSON.parse(fs.readFileSync(chatPath, "utf-8"));
  }
  history.push({ from: "you", text: message });
  fs.writeFileSync(chatPath, JSON.stringify(history, null, 2));

  return { statusCode: 200, body: JSON.stringify({ ok: true }) };
};
