// === NEIROST4R API v3 с поддержкой ключей, кастомных промтов и AI-логики ===
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const fetch = require('node-fetch');
const USERS_FILE = path.join(__dirname, 'users.json');

// === Утилиты ===
function loadUsers() {
  try {
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function saveUsers(data) {
  fs.writeFileSync(USERS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function getUser(apiKey) {
  const users = loadUsers();
  return users[apiKey];
}

function saveUserPrompt(apiKey, prompt_id, content, metadata = {}) {
  const users = loadUsers();
  if (!users[apiKey]) users[apiKey] = { prompts: {} };
  users[apiKey].prompts[prompt_id] = { content, metadata };
  saveUsers(users);
}

function listUserPrompts(apiKey) {
  const user = getUser(apiKey);
  return user && user.prompts ? user.prompts : {};
}

function getUserPrompt(apiKey, prompt_id) {
  const user = getUser(apiKey);
  return user && user.prompts ? user.prompts[prompt_id]?.content : null;
}

// === Флаги ===
const AVAILABLE_FLAGS = {
  formatting: { type: 'boolean', default: true },
  raw: { type: 'boolean', default: false },
  string: { type: 'boolean', default: true },
  clean: { type: 'boolean', default: false },
  model: { type: 'string', default: 'jamba-large' },
  sources: { type: 'boolean', default: false }
};

function processFlags(inputFlags) {
  const flags = {};
  for (const key in AVAILABLE_FLAGS) {
    const def = AVAILABLE_FLAGS[key].default;
    if (inputFlags && key in inputFlags) {
      flags[key] = AVAILABLE_FLAGS[key].type === 'boolean'
        ? inputFlags[key] === true || inputFlags[key] === 'true'
        : String(inputFlags[key]);
    } else {
      flags[key] = def;
    }
  }
  return flags;
}

function stripMarkdown(text) {
  if (!text) return text;
  return text
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .trim();
}

function cleanEmptyObjects(str) {
  if (!str) return str;
  return str.replace(/\{\s*\}/g, '').replace(/\[\s*\]/g, '');
}

// Профили (system prompts)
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


Внимание! Ты отвечаешь только на вопросы, связанные с сервером play.fenst4r.life и его правилами. Если пользователь задает вопросы на другие темы — вежливо отказывайся отвечать и говори примерно так:

"❌ Извини, я могу помочь только с вопросами по серверу play.fenst4r.life и его правилам. Пожалуйста, спрашивай что-то связанное с сервером. Если хочешь полноченную нейросеть, то пользуйся fenst4r.life/ai"

Не давай никакой информации вне темы сервера и не участвуй в обсуждении других тем.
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

const API_KEY = process.env.AI21_API_KEY || '6d2fa2e9-44e1-4673-aa4d-5adcfa8b253e';

async function processAIRequest(body, flags) {
  const {
    message = 'Привет',
    profile = 'friendly',
    customSystem
  } = body;

  const currentDate = new Date().toLocaleDateString('ru-RU', {
    year: 'numeric', month: 'long', day: 'numeric'
  });

  const basePrompt = customSystem || profiles[profile] || profiles['friendly'];
  const systemPrompt = `Сегодняшняя дата: ${currentDate}.\n${basePrompt}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: message }
  ];

  const res = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ model: flags.model, maxTokens: 1000, messages })
  });

  if (!res.ok) throw new Error('AI API error: ' + await res.text());
  let answer = (await res.json()).choices[0].message.content;

  if (!flags.raw) {
    if (!flags.formatting) answer = stripMarkdown(answer);
    if (flags.string) answer = answer.replace(/\n+/g, ' ');
    if (flags.clean) answer = cleanEmptyObjects(answer);
  }

  return answer;
}

exports.handler = async function(event) {
  const method = event.httpMethod;
  const path = event.path;

  if (method === 'POST' && path.includes('/prompts/save')) {
    const apiKey = event.headers['authorization']?.split('Bearer ')[1];
    if (!apiKey || !getUser(apiKey)) {
      return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
    }
    let body;
    try {
      body = JSON.parse(event.body || '{}');
    } catch {
      return { statusCode: 400, body: JSON.stringify({ error: 'Invalid JSON' }) };
    }
    const { prompt_id, content, metadata } = body;
    if (!prompt_id || !content) {
      return { statusCode: 400, body: JSON.stringify({ error: 'Missing prompt_id or content' }) };
    }
    saveUserPrompt(apiKey, prompt_id, content, metadata);
    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  }

  if (method === 'GET' && path.includes('/prompts/list')) {
    const apiKey = event.headers['authorization']?.split('Bearer ')[1];
    if (!apiKey || !getUser(apiKey)) {
      return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
    }
    return { statusCode: 200, body: JSON.stringify({ prompts: listUserPrompts(apiKey) }) };
  }

  if (method === 'POST' && path === '/ai_v3') {
    const apiKey = event.headers['authorization']?.split('Bearer ')[1];
    if (!apiKey || !getUser(apiKey)) {
      return { statusCode: 401, body: JSON.stringify({ error: 'Unauthorized' }) };
    }

    let body = {};
    try {
      body = JSON.parse(event.body || '{}');
    } catch {
      return { statusCode: 400, body: 'Invalid JSON' };
    }

    const { use_prompt, customSystem, flags: inputFlags } = body;
    const userPrompt = use_prompt ? getUserPrompt(apiKey, use_prompt) : null;
    const systemPrompt = customSystem || userPrompt;
    const flags = processFlags(inputFlags);
    body.customSystem = systemPrompt;

    try {
      const reply = await processAIRequest(body, flags);
      return { statusCode: 200, body: JSON.stringify({ reply }) };
    } catch (error) {
      return { statusCode: 500, body: JSON.stringify({ error: error.message }) };
    }
  }

  return { statusCode: 404, body: 'Not Found' };
};
