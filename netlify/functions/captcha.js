const crypto = require("crypto");
const fetch = require("node-fetch");

exports.handler = async function(event) {
  const secret = "hmac_dummy_secret";
  const isPost = event.httpMethod === "POST";

  if (!isPost) {
    // Формируем запрос к AI для генерации капчи
    const prompt = `
Ты — генератор нестандартных капч. Придумай вопрос, который сложно понять нейросети, но просто человеку. Без изображений. Формат:
{
  "question": "вопрос",
  "options": ["вариант1", "вариант2", "вариант3", "вариант4"],
  "correct": "правильный вариант"
}
Не добавляй никаких источников, пояснений или дополнительного текста — только строго этот JSON.`;

    const res = await fetch("https://fenst4r.life/api/ai_v3", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: "custom",
        message: prompt,
        need_search: false,
        flags: {
          raw: true,
          clean: true,
          string: false,
          model: "jamba-large"
        }
      })
    });

    const json = await res.json();

    let replyObj;
    try {
      replyObj = JSON.parse(json.reply);
    } catch (e) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "bad AI response parse error", data: json }),
      };
    }

    if (!replyObj.question || !replyObj.options || !replyObj.correct) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: "bad AI response", data: json }),
      };
    }

    const id = crypto.randomUUID();
    const timestamp = Date.now();
    const token = crypto.createHmac("sha256", secret).update(id + "." + timestamp).digest("hex");

    return {
      statusCode: 200,
      body: JSON.stringify({
        id,
        timestamp,
        token,
        question: replyObj.question,
        options: replyObj.options,
        correct_hash: crypto.createHash("sha1").update(replyObj.correct.toLowerCase()).digest("hex"),
      }),
    };
  } else {
    // Обработка POST-запроса — проверка ответа пользователя
    let bodyData;
    try {
      bodyData = JSON.parse(event.body || "{}");
    } catch {
      return {
        statusCode: 400,
        body: JSON.stringify({ success: false, reason: "invalid JSON" }),
      };
    }

    const { id, token, timestamp, answer, correct_hash } = bodyData;

    if (!id || !token || !timestamp || !answer || !correct_hash) {
      return {
        statusCode: 400,
        body: JSON.stringify({ success: false, reason: "missing parameters" }),
      };
    }

    const expectedToken = crypto.createHmac("sha256", secret).update(id + "." + timestamp).digest("hex");

    if (expectedToken !== token) {
      return {
        statusCode: 400,
        body: JSON.stringify({ success: false, reason: "invalid token" }),
      };
    }

    if (Date.now() - parseInt(timestamp) > 2 * 60 * 1000) {
      return {
        statusCode: 400,
        body: JSON.stringify({ success: false, reason: "expired" }),
      };
    }

    const providedHash = crypto.createHash("sha1").update(answer.toLowerCase()).digest("hex");

    return {
      statusCode: 200,
      body: JSON.stringify({ success: providedHash === correct_hash }),
    };
  }
};
