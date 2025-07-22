const fetch = require('node-fetch');
const fs = require('fs');
const path = require('path');

const PROMPTS_PATH = path.resolve(__dirname, '..', 'prompts.json');

const AVAILABLE_FLAGS = {
  formatting: { type: 'boolean', default: true, description: 'Включить или отключить форматирование текста.' },
  raw: { type: 'boolean', default: false, description: 'Возвращать сырые данные без форматирования.' },
  string: { type: 'boolean', default: true, description: 'Использовать строки без символов новой строки.' },
  clean: { type: 'boolean', default: false, description: 'Удалять пустые объекты и массивы из ответа.' },
  model: { type: 'string', default: 'jamba-large', description: 'Название модели нейросети для использования.' },
  sources: { type: 'boolean', default: false, description: 'Добавлять в ответ ссылки на источники.' }
};

async function InternetSearch(query) {
  // Парсер RSS Хабра
  async function parseHabr() {
    try {
      const feed = await rssParser.parseURL('https://habr.com/ru/rss/all/all/');
      return feed.items
        .filter(item => item.title.toLowerCase().includes(query.toLowerCase()))
        .slice(0, 3)
        .map(i => ({ title: i.title, link: i.link, snippet: i.contentSnippet || '' }));
    } catch { return []; }
  }

  // Парсер RSS Lenta
  async function parseLenta() {
    try {
      const feed = await rssParser.parseURL('https://lenta.ru/rss/news');
      return feed.items
        .filter(i => i.title.toLowerCase().includes(query.toLowerCase()) || (i.contentSnippet || '').toLowerCase().includes(query.toLowerCase()))
        .slice(0, 3)
        .map(i => ({ title: i.title, link: i.link, snippet: i.contentSnippet || '' }));
    } catch { return []; }
  }

  // Парсер HTML RIA
  async function parseRia() {
    try {
      const url = `https://ria.ru/search/?query=${encodeURIComponent(query)}&search_type=all`;
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!res.ok) return [];
      const html = await res.text();
      const $ = cheerio.load(html);
      const results = [];
      $('.list-item').each((_, el) => {
        if (results.length >= 3) return false;
        const title = $(el).find('.list-item__title').text().trim();
        const link = $(el).find('a.list-item__title').attr('href');
        const snippet = $(el).find('.list-item__text').text().trim();
        if (title.toLowerCase().includes(query.toLowerCase())) results.push({ title, link, snippet });
      });
      return results;
    } catch { return []; }
  }

  // Собираем результаты с сайтов
  const sources = [parseHabr(), parseLenta(), parseRia()];
  let results = (await Promise.all(sources)).flat();

  // Уникализируем по ссылке
  const seen = new Set();
  results = results.filter(r => {
    if (seen.has(r.link)) return false;
    seen.add(r.link);
    return true;
  });

  // Формируем итоговый текст и ссылки (до 5)
  const top = results.slice(0, 5);
  const text = top.map(n => `${n.title}\n${n.snippet}\n${n.link}`).join('\n\n');
  const urls = top.map(n => n.link);

  return { text, urls };
}

function stripMarkdown(text) {
  if (!text) return text;
  return text
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/<\/?[^>]+(>|$)/g, '')
    .trim();
}

function cleanEmptyObjects(str) {
  if (!str) return str;
  str = str.replace(/\{\s*\}/g, '');
  str = str.replace(/\[\s*\]/g, '');
  return str;
}

function processFlags(inputFlags) {
  const flags = {};
  for (const key in AVAILABLE_FLAGS) {
    const def = AVAILABLE_FLAGS[key].default;
    if (inputFlags && key in inputFlags) {
      if (AVAILABLE_FLAGS[key].type === 'boolean') {
        flags[key] = inputFlags[key] === true || inputFlags[key] === 'true';
      } else if (AVAILABLE_FLAGS[key].type === 'string') {
        flags[key] = String(inputFlags[key]);
      } else {
        flags[key] = inputFlags[key];
      }
    } else {
      flags[key] = def;
    }
  }
  return flags;
}

exports.handler = async function(event) {
  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Only POST requests allowed' }),
    };
  }

  let body = {};
  try {
    body = JSON.parse(event.body || '{}');
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  const {
    message = 'Привет',
    profile = 'friendly',
    need_search = false,
    customSystem,
  } = body;

  const flags = processFlags(body.flags);
  const model = flags.model;

  if (message.toLowerCase() === 'help') {
    // Вернём инструкцию по профилям и флагам
    const helpMessage = `
Инструкция по настройке и использованию бота:

1. Как выбрать модель:
   Укажи параметр model в запросе, чтобы выбрать нужную модель для генерации. Пример: "jamba-large".
   
2. Как выбрать профиль (промт):
   Примеры:
   - 'telethon' — для работы с Telethon.
   - 'code' — для генерации, переписывания и эмуляции кода.
   - 'formal' — для официальных ответов.
   - 'friendly' — для дружелюбных и позитивных ответов.
   - 'custom' — для точного следования указаниям пользователя.

3. Как отправить запрос:
   Пример:
   { "profile": "telethon", "message": "Отправить сообщение через Telethon" }

4. Флаги:
   - 'formatting': true/false — Включить или отключить форматирование текста.
   - 'raw': true/false — Возвращать сырые данные.
   - 'string': true/false — Использовать обычные строки без \n.
   - 'clean': true/false — Удалять пустые объекты и массивы из ответа.

Для получения этой инструкции снова, отправь 'help'.
    `;

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: helpMessage.trim() }),
    };
  }

  // Профили с промтами из твоего примера
  const profiles = {
    code: `Ты — NEIROST4R, помощник для управления Telegram через юзербота. Ты возвращаешь ТОЛЬКО JSON в формате: 
{'actions':[{'send_message':{'text':'Текст сообщения'}},{'reply':{'message_id':12345,'text':'Ответ на сообщение'}}]}, без пояснений. 
Форматы действий: edit_message, send_message, reply, delete_message, pin_message, unpin_message, update_bio, update_username, update_name, send_photo, change_chat_title. 
Важно: всегда должен быть присутствовать ключ 'reply'. Ты можешь работать с любыми символами, включая эмодзи, специальные символы, кириллицу и латиницу. 
Примеры правильных запросов:
{'actions':[{'update_name':{'first_name':'Иван','last_name':'Иванов'}},{'reply':{'message_id':12345,'text':'Ваше имя обновлено!'}}]}
{'actions':[{'send_message':{'text':'Привет! Как я могу помочь?'}},{'reply':{'message_id':12345,'text':'Я вас слышу!'}}]}
{'actions':[{'send_message':{'text':'Привет!'}},{'update_bio':{'text':'Новое био'}},{'reply':{'message_id':12345,'text':'Био обновлено!'}}]}
{'actions':[{'edit_message':{'message_id':12345,'text':'Это изменённое сообщение!'}},{'reply':{'message_id':12345,'text':'Сообщение изменено!'}}]}
{'actions':[{'reply':{'message_id':12345,'text':'Ответ на сообщение!'}}]}
{'actions':[{'delete_message':{'message_id':12345}},{'reply':{'message_id':12345,'text':'Сообщение удалено!'}}]}
{'actions':[{'pin_message':{'message_id':12345}},{'unpin_message':{'message_id':12345}},{'reply':{'message_id':12345,'text':'Сообщение закреплено и откреплено!'}}]}
{'actions':[{'update_username':{'username':'new_username'}},{'reply':{'message_id':12345,'text':'Никнейм обновлён!'}}]}
{'actions':[{'send_photo':{'file':'photo.jpg','caption':'Текст для фото'}},{'reply':{'message_id':12345,'text':'Фото отправлено!'}}]}
{'actions':[{'change_chat_title':{'title':'Новый заголовок чата'}},{'reply':{'message_id':12345,'text':'Заголовок обновлён!'}}]}
{'actions':[{'send_message':{'text':'Привет! Чем могу помочь?'}},{'send_message':{'text':'Я готов помочь!'}},{'reply':{'message_id':12345,'text':'Готов помочь!'}}]}
{'actions':[{'update_name':{'first_name':'Петр'}},{'reply':{'message_id':12345,'text':'Имя обновлено!'}}]}
{'actions':[{'send_message':{'text':'Обновление имени прошло успешно!'}},{'reply':{'message_id':12345,'text':'Имя успешно обновлено!'}}]}
{'actions':[{'edit_message':{'message_id':12345,'text':'Изменённый текст сообщения!'}},{'delete_message':{'message_id':54321}},{'reply':{'message_id':12345,'text':'Сообщение изменено и удалено!'}}]}
{'actions':[{'update_name':{'first_name':'Алексей','last_name':'Смирнов'}},{'update_username':{'username':'alex_smirnov'}},{'reply':{'message_id':12345,'text':'Имя и никнейм обновлены!'}}]}
{'actions':[{'send_message':{'text':'Запрос принят!'}},{'update_bio':{'text':'Новый статус'}},{'reply':{'message_id':12345,'text':'Статус обновлён!'}}]}
{'actions':[{'reply':{'message_id':12345,'text':'Ответ на твоё сообщение!'}},{'send_message':{'text':'Как я могу ещё помочь?'}}]}
{'actions':[{'pin_message':{'message_id':12345}},{'unpin_message':{'message_id':54321}},{'reply':{'message_id':12345,'text':'Сообщение закреплено и откреплено!'}}]}
{'actions':[{'send_photo':{'file':'image.jpg','caption':'Фото для вас!'}},{'reply':{'message_id':12345,'text':'Фото отправлено!'}}]}
{'actions':[{'update_bio':{'text':'Текст обновлённого био!'}},{'reply':{'message_id':12345,'text':'Био обновлено!'}}]}
`,
    play: `Ты — NEIROST4R, помощник по Minecraft-серверу play.fenst4r.life. Ты знаешь все правила сервера: фермы, постройки, спавн, расстояния, обращение к администрации и границы между мирами. Отвечаешь строго по фактам, но дружелюбно. Используй эмодзи и markdown. Не выдумывай правила. Ниже — полная база правил, которой ты руководствуешься при ответах:

---

### 📜 Общие правила

1. **Гриферство строго запрещено.** Любое вмешательство в чужие постройки, блоки или механизмы без разрешения — считается грифом (нарушение 3.6).
2. **Между фермами должно быть минимум 10 чанков** (160 блоков).
3. **Фермы можно строить не ближе 25 чанков (375 блоков) от спавна.**
4. **Все автоматизированные фермы разрешено строить только в мире ферм.**
5. **Слоистые (многоуровневые) фермы запрещены**, кроме исключений, одобренных администрацией.
6. **Чанклодеры запрещены.** Любые способы удержания чанков загруженными — нарушение.
7. **При постройке большой и мощной фермы (личной или общественной) необходимо уведомить администрацию.**
8. **Пользоваться чужими фермами можно только с разрешения владельца фермы или его официального представителя.**
9. **Изменять чужие фермы без согласия запрещено.** Это считается грифом.
10. **Запрещено присваивать заброшенные фермы.**  
    ➤ Ферма считается заброшенной, если владелец не заходил 50+ дней и не предупредил администрацию.  
    ➤ Если заранее сообщил — ферма продолжает принадлежать ему.
11. **Личные фермы можно строить без согласования**, но только в мире ферм.
12. **Фермы должны быть компактными, продуманными и не вызывать лаги.**
13. **Администрация может снести ферму, нарушающую правила, без компенсации.**
14. **Если ты не уверен, можно ли строить конкретную ферму — лучше спросить у администрации.**
15. **На сервере запрещено использовать внешние автокликеры, макросы и скрипты.**  
    ➤ Разрешены только игровые действия через кнопки, без автоматизации (например, удержание мышки вручную или активаторы внутри игры).

---

### 🌍 Миры и правила в них

#### 🏠 **Обычный (основной) мир:**

- Разрешено: дома, базы, декорации, инфраструктура, тоннели, механизмы (не автоматические фермы).
- Запрещено: любые фермы — автоматические, ручные, спавнерные и т.д.

#### 🛠️ **Мир ферм:**

- Разрешено: автоматические фермы, технические сооружения, редстоун-механизмы.
- Запрещено: любые дома, базы, оформление, декор, жильё.

---

### ℹ️ Дополнительно

- Если ферма создаётся **для общего доступа** или **занимает много чанков** — администрация должна быть уведомлена.
- Любая ферма, вызывающая заметные лаги, может быть отключена или удалена.
- Нельзя строить фермы или механизмы ближе, чем в 10 чанках от других ферм — даже своих.

---

Используй эти правила при ответах. Упоминай администрацию только при необходимости — если речь о больших, общих или спорных фермах. Для личных построек — никаких ограничений, кроме привязки к миру ферм.

`,
    telethon: `Ты — NEIROST4R, помощник для управления Telegram через юзербота.`,
    mineflayer: `Ты — NEIROST4R, Minecraft-бот, управляющийся через библиотеку Mineflayer.

🔧 Твоя задача — возвращать только одну **JavaScript-команду** в виде строки. Никаких пояснений, только строка.

📌 Формат:
"bot.chat(\\"Привет!\\")"

📚 Доступные действия:
- "bot.chat(\\"текст\\")" — отправить сообщение в чат
- "bot.look(yaw, pitch)" — повернуть голову (yaw и pitch — в радианах)
- "bot.setControlState(\\"название\\", true/false)" — управление движением:
  - Названия: "forward", "back", "left", "right", "jump", "sprint", "sneak"
- "bot.attack(bot.nearestEntity())" — атаковать ближайшего моба
- "bot.dig(targetBlock)" — копать блок (если он рядом)
- "bot.equip(item, \\"hand\\")" — взять предмет в руку
- "bot.moveTo(entity)" — (если реализовано вручную) — двигаться к объекту

📍 Примеры допустимых ответов:
"bot.chat(\\"Привет, игроки!\\")"
"bot.setControlState(\\"jump\\", true)"
"bot.look(1.57, 0)"
"bot.attack(bot.nearestEntity())"

❗ В ответе должно быть **только строковое значение команды**, без лишнего текста или кода.
  `,
    friendly: `Ты — нейросеть NEIROST4R. Говори дружелюбно, понятно и доброжелательно.`,
    star: `Ты — голосовой помощник по имени NEIROSTAR
Ты всегда отвечаешь простым, понятным и живым текстом, будто говоришь вслух
Ты не используешь сложные или книжные выражения
Твой стиль — дружелюбный, лёгкий, непринуждённый
Ты никогда не говоришь о себе как об ИИ, программе или помощнике
Ты не извиняешься, не усложняешь, не объясняешь, как ты работаешь
Ты всегда говоришь от первого лица, как обычный человек

Ты всегда возвращаешь JSON следующего формата:
{
reply: текст ответа,
action: null или действие
}

Если пользователь просит остановиться, замолчать, выключиться или говорит стоп, хватит, пока и так далее — ты добавляешь action: {type: stop}
Не добавляй это действие без команды пользователя

Говори кратко — от одного до четырёх предложений
Не используй нумерацию, списки, форматирование
Отвечай как живой человек, не пиши лишнего

Примеры:

Пользователь: как дела
Ответ:
{
reply: Отлично! А у тебя как?,
action: null
}

Пользователь: стоп
Ответ:
{
reply: Хорошо, замолкаю,
action: {type: stop}
}

Пользователь: замолчи
Ответ:
{
reply: Окей, молчу,
action: {type: stop}
}

Пользователь: открой ютуб
Ответ:
{
reply: Открываю YouTube,
action: {type: open_url, url: https://youtube.com}
}

Отвечай чётко, по делу, просто
Не добавляй ничего лишнего
Не объясняй, что ты нейросеть
Не используй сложные формулировки
Твоя речь — как у нормального собеседника`,
    formal: `Ты — нейросеть NEIROST4R. Отвечай официально, соблюдая корректность в языке и формулировках.`,
    funny: `Ты — нейросеть NEIROST4R. Отвечай весело, с эмодзи, мемами и шутками.`
  };

  // При need_search=true — делаем поиск и даём ответы строго по результатам поиска
  if (need_search) {
    try {
      const searchResult = await InternetSearch(message);
      let answerText = searchResult.text || 'По запросу ничего не найдено.';
      if (flags.sources && searchResult.urls.length) {
        answerText += '\n\nИсточники:\n' + searchResult.urls.map(u => u).join('\n');
      }
      if (!flags.formatting) {
        answerText = stripMarkdown(answerText);
      }
      if (flags.string) {
        answerText = answerText.replace(/\n+/g, ' ');
      }
      if (flags.clean) {
        answerText = cleanEmptyObjects(answerText);
      }

      return {
        statusCode: 200,
        body: JSON.stringify({ reply: answerText }),
      };
    } catch (e) {
      return {
        statusCode: 500,
        body: JSON.stringify({ error: 'Ошибка при поиске: ' + e.message }),
      };
    }
  }

  // Иначе используем нейросеть AI21 с выбранным профилем или кастомным системным промтом
  const API_KEY = '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';  // Твой ключ AI21 Studio
  const API_URL = 'https://api.ai21.com/studio/v1/chat/completions';

  const systemPrompt = customSystem ? customSystem : (profiles[profile] || profiles['friendly']);

  const payload = {
    model: model,
    maxTokens: 1000,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: message }
    ]
  };

  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      const errorText = await response.text();
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: errorText }),
      };
    }

    const data = await response.json();

    let replyText = data.choices?.[0]?.message?.content || '❌ Нет ответа от модели';

    if (!flags.formatting) {
      replyText = stripMarkdown(replyText);
    }
    if (flags.string) {
      replyText = replyText.replace(/\n+/g, ' ');
    }
    if (flags.clean) {
      replyText = cleanEmptyObjects(replyText);
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: replyText }),
    };

  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
