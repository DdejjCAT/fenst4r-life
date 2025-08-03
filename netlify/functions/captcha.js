
const crypto = require("crypto");
const fetch = require("node-fetch");

exports.handler = async function(event) {
  const secret = "hmac_dummy_secret";
  const isPost = event.httpMethod === "POST";

  if (!isPost) {
    const prompt = `
Ты — генератор нестандартных капч. Придумай вопрос, который сложно понять нейросети, но просто человеку. Без изображений. Формат:
{
  "question": "вопрос",
  "options": ["вариант1", "вариант2", "вариант3", "вариант4"],
  "correct": "правильный вариант"
}`;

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
    if (!json.reply || !json.reply.question || !json.reply.options || !json.reply.correct) {
      return { statusCode: 500, body: JSON.stringify({ error: "bad AI response", data: json }) };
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
        question: json.reply.question,
        options: json.reply.options,
        correct_hash: crypto.createHash("sha1").update(json.reply.correct.toLowerCase()).digest("hex")
      })
    };
  } else {
    const { id, token, timestamp, answer, correct_hash } = JSON.parse(event.body || "{}");

    const expected = crypto.createHmac("sha256", secret).update(id + "." + timestamp).digest("hex");

    if (expected !== token) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "invalid token" }) };
    }

    if (Date.now() - parseInt(timestamp) > 2 * 60 * 1000) {
      return { statusCode: 400, body: JSON.stringify({ success: false, reason: "expired" }) };
    }

    const provided = crypto.createHash("sha1").update(answer.toLowerCase()).digest("hex");
    return {
      statusCode: 200,
      body: JSON.stringify({ success: provided === correct_hash })
    };
  }
};
