export async function handler(event) {
  console.log("Webhook received", event.httpMethod, event.body);

  function normalize(text) {
    return text
      .toLowerCase()                     // к нижнему регистру
      .replace(/[.,!?—–-]/g, '')         // убираем пунктуацию
      .trim();                           // убираем пробелы в начале и конце
  }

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

  if (
    normalizedMessage === "помощь" ||
    normalizedMessage === "что ты умеешь"
  ) {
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

  // NEIROST4R API
  try {
    const userMessageWithPrompt = `НЕ ДЕЛАЙ ПИКСЕЛЬ АРТЫ. ЗАБУДЬ ПРО НИХ.\n\nВопрос: ${userMessageRaw}`;

const aiRes = await fetch("https://fenst4r.life/api/ai_v5", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    profile: "Friendly",
    message: userMessageWithPrompt,  // Промт + вопрос пользователя
    uncensored: false
  }),
});

    if (!aiRes.ok) {
      console.error("Ошибка от нейросети:", aiRes.status);
      return respond("Извините, нейросеть сейчас недоступна.", true, body.version);
    }

    const data = await aiRes.json();
    const aiAnswerRaw = data.response;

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
