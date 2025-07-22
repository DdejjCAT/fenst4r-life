const RSSParser = require('rss-parser');
const rssParser = new RSSParser();

const cheerio = require('cheerio');
const fetch = require('node-fetch'); // для Node.js <18

const AVAILABLE_FLAGS = {
  formatting: { type: 'boolean', default: true, description: 'Включить или отключить форматирование текста.' },
  raw: { type: 'boolean', default: false, description: 'Возвращать сырые данные без форматирования.' },
  string: { type: 'boolean', default: true, description: 'Использовать строки без символов новой строки.' },
  clean: { type: 'boolean', default: false, description: 'Удалять пустые объекты и массивы из ответа.' },
  model: { type: 'string', default: 'jamba-large', description: 'Название модели нейросети для использования.' },
  color: { type: 'string', default: 'false', description: 'Форматирование цвета: minecraft, python, windows, linux, false' }
};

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

// ANSI escape codes для терминалов (Linux, Windows, Python)
const ANSI_CODES = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  italic: '\x1b[3m',
  strikethrough: '\x1b[9m',

  colors: {
    black: '\x1b[30m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',

    brightBlack: '\x1b[90m',
    brightRed: '\x1b[91m',
    brightGreen: '\x1b[92m',
    brightYellow: '\x1b[93m',
    brightBlue: '\x1b[94m',
    brightMagenta: '\x1b[95m',
    brightCyan: '\x1b[96m',
    brightWhite: '\x1b[97m',
  }
};

// Карта цветов Minecraft с кодами &x
const minecraftColorsMap = {
  black: '&0',
  dark_blue: '&1',
  dark_green: '&2',
  dark_aqua: '&3',
  dark_red: '&4',
  dark_purple: '&5',
  gold: '&6',
  gray: '&7',
  dark_gray: '&8',
  blue: '&9',
  green: '&a',
  aqua: '&b',
  red: '&c',
  light_purple: '&d',
  yellow: '&e',
  white: '&f',
  gold_alt: '&g',
};

// Функция замены Markdown стилей на коды форматирования
function replaceMarkdownStyles(text, colorMap, styleMap, resetCode) {
  if (!text) return text;

  // Жирный -> bold
  text = text.replace(/\*\*(.*?)\*\*/g, (_, p1) => styleMap.bold + p1 + resetCode);
  // Курсив -> italic
  text = text.replace(/\*(.*?)\*/g, (_, p1) => styleMap.italic + p1 + resetCode);
  // Зачёркнутый -> strikethrough
  text = text.replace(/~~(.*?)~~/g, (_, p1) => styleMap.strikethrough + p1 + resetCode);
  // Убрать кодовые блоки
  text = text.replace(/```[\s\S]*?```/g, '');
  text = text.replace(/`([^`]+)`/g, '$1');
  // Ссылки оставить только текст
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

  return text;
}

// Форматирование для Minecraft (цвета и стили)
function markdownToMinecraftColors(text) {
  if (!text) return text;

  const styleMap = {
    bold: '&l',
    italic: '&o',
    strikethrough: '&m'
  };
  const resetCode = '&r';

  text = replaceMarkdownStyles(text, minecraftColorsMap, styleMap, resetCode);

  // Добавим белый цвет по умолчанию в начале и сброс в конце
  text = '&f' + text + resetCode;

  return text;
}

// Форматирование ANSI (Linux, Windows, Python)
function markdownToAnsi(text) {
  if (!text) return text;

  const styleMap = {
    bold: ANSI_CODES.bold,
    italic: ANSI_CODES.italic,
    strikethrough: ANSI_CODES.strikethrough
  };
  const resetCode = ANSI_CODES.reset;

  text = replaceMarkdownStyles(text, ANSI_CODES.colors, styleMap, resetCode);

  return text;
}

function markdownToWindows(text) {
  return markdownToAnsi(text);
}
function markdownToLinux(text) {
  return markdownToAnsi(text);
}
function markdownToPython(text) {
  return markdownToAnsi(text);
}

// Главная функция, выбирающая формат по флагу color
function formatTextByColorFlag(text, colorFlag) {
  if (!text) return text;

  switch (colorFlag.toLowerCase()) {
    case 'minecraft':
      return markdownToMinecraftColors(text);
    case 'windows':
      return markdownToWindows(text);
    case 'linux':
      return markdownToLinux(text);
    case 'python':
      return markdownToPython(text);
    case 'false':
    default:
      return text;
  }
}

// Парсеры новостей через RSS (Habr, Lenta, РИА)
async function parseHabr(query) {
  try {
    const feed = await rssParser.parseURL('https://habr.com/ru/rss/all/all/');
    return feed.items
      .filter(item => item.title.toLowerCase().includes(query.toLowerCase()))
      .slice(0, 3)
      .map(i => ({ title: i.title, link: i.link, snippet: i.contentSnippet || '' }));
  } catch {
    return [];
  }
}
async function parseLenta(query) {
  try {
    const feed = await rssParser.parseURL('https://lenta.ru/rss/news');
    return feed.items
      .filter(i => i.title.toLowerCase().includes(query.toLowerCase()) || (i.contentSnippet || '').toLowerCase().includes(query.toLowerCase()))
      .slice(0, 3)
      .map(i => ({ title: i.title, link: i.link, snippet: i.contentSnippet || '' }));
  } catch {
    return [];
  }
}
async function parseRia(query) {
  try {
    const feed = await rssParser.parseURL('https://ria.ru/export/rss2/archive/index.xml');
    return feed.items
      .filter(i => i.title.toLowerCase().includes(query.toLowerCase()) || (i.contentSnippet || '').toLowerCase().includes(query.toLowerCase()))
      .slice(0, 3)
      .map(i => ({ title: i.title, link: i.link, snippet: i.contentSnippet || '' }));
  } catch {
    return [];
  }
}

// Общий поиск по всем трём ресурсам
async function InternetSearch(query) {
  const [habr, lenta, ria] = await Promise.all([
    parseHabr(query),
    parseLenta(query),
    parseRia(query),
  ]);

  let allNews = [...habr, ...lenta, ...ria];

  const seen = new Set();
  allNews = allNews.filter(item => {
    if (seen.has(item.link)) return false;
    seen.add(item.link);
    return true;
  });

  const newsText = allNews.slice(0, 5)
    .map(n => `Заголовок: ${n.title}\nОписание: ${n.snippet}\nСсылка: ${n.link}`)
    .join('\n\n');

  return newsText;
}

// Утилиты форматирования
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

// Профили с systemPrompt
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
    flags: inputFlags,
  } = body;

  const flags = processFlags(inputFlags);

  if (message.toLowerCase() === 'ping') {
    return {
      statusCode: 200,
      body: JSON.stringify({ reply: 'pong' }),
    };
  }
  
  const currentDate = new Date().toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  }); // например: "22 июля 2025"
  
  const basePrompt = customSystem
    ? customSystem
    : (profiles[profile] || profiles['friendly']);
  
  const systemPrompt = `Сегодняшняя дата: ${currentDate}.
Отвечай строго по фактам из предоставленной информации.
${basePrompt}`;

  
  try {
    let searchResults = '';
    if (need_search) {
      searchResults = await InternetSearch(message);
    }

    const messages = [];

    messages.push({
      role: 'system',
      content: systemPrompt + '\nОтвечай строго на основе данных, которые ты получил от ассистента, игнорируй всё остальное.'
    });

    if (need_search && searchResults) {
      messages.push({
        role: 'assistant',
        content: `Вот актуальная информация, найденная по запросу "${message}":\n${searchResults}`
      });
      messages.push({
        role: 'user',
        content: `${message}\nНачни ответ с фразы "Вот это самая актуальная информация:"`
      });
    } else {
      messages.push({
        role: 'user',
        content: message
      });
    }


    const res = await fetch('https://api.ai21.com/studio/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: flags.model,
        maxTokens: 1000,
        messages,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error('AI API error: ' + text);
    }

    const data = await res.json();
    let answer = data.choices[0].message.content;

    if (!flags.raw) {
      if (flags.formatting) {
        // Оставляем Markdown
      } else {
        answer = stripMarkdown(answer);
      }

      if (flags.string) {
        answer = answer.replace(/\n+/g, ' ');
      }

      if (flags.clean) {
        answer = cleanEmptyObjects(answer);
      }
    }

    answer = formatTextByColorFlag(answer, flags.color);

    return {
      statusCode: 200,
      body: JSON.stringify({ reply: answer }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: error.message }),
    };
  }
};
