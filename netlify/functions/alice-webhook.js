import fetch from 'node-fetch';  // или const fetch = require('node-fetch');

const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e'; // твой AI21 ключ
const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

// Встроенный системный промпт (пример Alice)
const SYSTEM_PROMPT = `
Ты — дружелюбный помощник NEIROST4R для Алисы Яндекс. Отвечай быстро, просто и по-доброму, как хороший друг. 
Не размышляй долго, не объясняй сложно — только по делу, коротко и понятно. Говори живо и легко, будто общаешься вживую.
`;

function normalize(text) {
  return text
    .toLowerCase()
    .replace(/[.,!?—–-]/g, '')
    .trim();
}

export async function handler(event) {
  console.log("Webhook received", event.httpMethod, event.body);

  if (event.httpMethod === "GET") {
    return {
      statusCode: 200,
      body: "NEIROST4R webhook alive",
    };
  }

  if (event.httpMethod !== "POST") {
    return {
      statusCode: 405,
      body: "Method Not Allowed",
    };
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch (e) {
    console.error("Ошибка парсинга тела:", e);
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Неверный JSON" }),
    };
  }

  const userMessageRaw = body.request?.original_utterance || "";
  const userMessage = userMessageRaw.trim().toLowerCase();
  const normalizedMessage = normalize(userMessage);

  console.log("User message:", userMessageRaw);

  if (["стоп", "выход", "пока", "закрыть", "закончить", "до свидания"].includes(userMessage)) {
    return respond("До свидания! Если захотите, всегда можете вернуться.", true, body.version);
  }

  if (["помощь", "что ты умеешь"].includes(normalizedMessage)) {
    return respond(
      "Навык использует нейросеть NEIROST4R. Просто задайте вопрос или начните диалог.",
      false,
      body.version
    );
  }

  if (userMessage === "" || userMessage === "привет") {
    return respond(
      "Привет! Это навык с NEIROST4R. Задай вопрос или скажи 'Помощь', чтобы узнать, что я умею.",
      false,
      body.version
    );
  }

  // Формируем тело запроса к AI21 Studio
  const payload = {
    model: "jamba-large",
    maxTokens: 1000,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userMessageRaw }
    ]
  };

  try {
    const aiRes = await fetch(API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    if (!aiRes.ok) {
      const errorText = await aiRes.text();
      console.error("Ошибка от нейросети:", aiRes.status, errorText);
      return respond("Извините, нейросеть сейчас недоступна.", true, body.version);
    }

    const data = await aiRes.json();
    const aiAnswerRaw = data.choices?.[0]?.message?.content;

    if (!aiAnswerRaw) {
      console.error("Нет поля reply в ответе AI");
      return respond("Извините, нейросеть не ответила.", true, body.version);
    }

    const cleanedAnswer = stripFormatting(aiAnswerRaw);
    return respond(cleanedAnswer, false, body.version);

  } catch (e) {
    console.error("Ошибка обращения к нейросети:", e);
    return respond("Произошла ошибка при обращении к нейросети.", true, body.version);
  }
}

function respond(text, endSession, version = "1.0") {
  console.log("Отправка ответа:", text);
  return {
    statusCode: 200,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      response: { text, end_session: endSession },
      version,
    }),
  };
}

// Удаляет форматирование: Markdown, HTML, символы
function stripFormatting(text) {
  return text
    .replace(/[*_~`#>\[\]()\-+=>|]/g, '') // Markdown спецсимволы
    .replace(/<\/?[^>]+(>|$)/g, '')       // HTML теги
    .replace(/&[a-z]+;/gi, '')            // HTML сущности (&nbsp; и т.п.)
    .trim();
}
