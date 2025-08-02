export async function handler(event) {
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

  try {
    const body = JSON.parse(event.body);
    const userMessageRaw = body.request?.original_utterance || "";
    const userMessage = userMessageRaw.trim().toLowerCase();

    // Команды для завершения диалога
    const exitWords = ["стоп", "выход", "пока", "закрыть", "закончить", "до свидания"];
    if (exitWords.includes(userMessage)) {
      return respond("До свидания! Если захотите, всегда можете вернуться.", true, body.version);
    }

    // Команды помощи
    if (userMessage === "помощь" || userMessage === "что ты умеешь?") {
      return respond(
        "Навык использует нейросеть NEIROST4R. Просто задайте вопрос или начните диалог. Скажите 'Привет' или 'Помощь', чтобы начать.",
        false,
        body.version
      );
    }

    // Приветствие
    if (userMessage === "" || userMessage === "привет") {
      return respond(
        "Привет! Это навык с NEIROST4R. Задай вопрос или скажи 'Помощь', чтобы узнать, что я умею.",
        false,
        body.version
      );
    }

    // Запрос к NEIROST4R API
    const aiRes = await fetch("https://fenst4r.life/api/ai_v2", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        profile: "Alice",
        message: userMessageRaw,
        model: "jamba-large",
      }),
    });

    if (!aiRes.ok) {
      console.error("Ошибка ответа от API нейросети:", aiRes.status, aiRes.statusText);
      return respond("Извините, сейчас нейросеть не отвечает.", true, body.version);
    }

    const data = await aiRes.json();
    const aiAnswer = data.reply;

    if (!aiAnswer) {
      console.error("Ответ нейросети не содержит поле reply");
      return respond("Извините, сейчас нейросеть не отвечает.", true, body.version);
    }

    return respond(aiAnswer, false, body.version);
  } catch (e) {
    console.error("Ошибка при обработке запроса:", e);
    return respond("Произошла ошибка при обращении к нейросети.", true, "1.0");
  }
}

function respond(text, endSession, version) {
  return {
    statusCode: 200,
    body: JSON.stringify({
      response: {
        text,
        end_session: endSession,
      },
      version: version || "1.0",
    }),
    headers: {
      "Content-Type": "application/json",
    },
  };
}
