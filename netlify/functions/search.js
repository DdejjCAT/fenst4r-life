const puppeteer = require('puppeteer');
const fetch = require('node-fetch');

const sources = [
  {
    name: 'Google News',
    url: q => `https://www.google.com/search?q=${encodeURIComponent(q)}&tbm=nws`,
    selector: 'body'
  },
  {
    name: 'Yandex News',
    url: q => `https://news.yandex.ru/yandsearch?text=${encodeURIComponent(q)}`,
    selector: 'body'
  },
  {
    name: 'Bing News',
    url: q => `https://www.bing.com/news/search?q=${encodeURIComponent(q)}`,
    selector: 'body'
  }
];

async function searchAndAnalyze(query) {
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  await page.setUserAgent('Mozilla/5.0');

  let combinedText = '';

  for (const source of sources) {
    try {
      console.log(`🔍 ${source.name}...`);
      await page.goto(source.url(query), { waitUntil: 'networkidle2', timeout: 20000 });
      await page.waitForSelector(source.selector, { timeout: 10000 });

      const text = await page.$eval(source.selector, el => el.innerText);
      combinedText += `### ${source.name}:\n${text.slice(0, 4000)}\n\n`; // max ~4000 символов на источник
    } catch (err) {
      combinedText += `### ${source.name}:\nОшибка загрузки: ${err.message}\n\n`;
    }
  }

  await browser.close();

  const response = await fetch('https://fenst4r.life/api/ai_v3', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      profile: 'friendly',
      message: `Проанализируй свежие новости по теме: "${query}" и сделай краткий вывод:\n\n${combinedText}`,
      need_search: false,
      flags: {
        formatting: true,
        string: true,
        clean: false,
        raw: false,
        sources: true,
        model: "jamba-large"
      }
    })
  });

  const data = await response.json();
  console.log('\n📬 Ответ нейросети:\n');
  console.log(data.reply || 'Нет ответа');
}

// Пример использования:
const query = process.argv.slice(2).join(' ');
if (!query) return console.log('Укажи запрос: node searchWithBrowser.js "что искать"');
searchAndAnalyze(query);
