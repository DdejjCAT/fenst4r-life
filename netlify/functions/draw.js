const Jimp = require("jimp");

module.exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean);

    // --- /api/draw/ → инструкция ---
    if (pathParts.length === 2 && pathParts[0] === "api" && pathParts[1] === "draw") {
      const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>DrawSt4r API</title>
<style>
body { font-family: Arial, sans-serif; background: #1e1e1e; color: #f0f0f0; padding: 2rem; text-align: center; }
h1 { color: #00ff7e; }
pre { background: #2e2e2e; padding: 1rem; border-radius: 6px; overflow-x: auto; }
button { padding: 6px 12px; margin-top: 10px; cursor: pointer; border: none; background: #00ff7e; color: #111; border-radius: 4px; }
a { color: #00ff7e; text-decoration: none; }
</style>
</head>
<body>
<h1>DrawSt4r API</h1>
<p>Генератор пиксельных изображений через URL.</p>

<h2>Формат URL:</h2>
<p>В URL ОБЯЗАТЕЛЬНО нужно заменять любые # на %23!!!</p>
<pre>https://fenst4r.life/api/draw/{canvasWidth}/{canvasHeight}/{logicalWidth}/{logicalHeight}/{pixels}?bg=transparent|white|%23hex</pre>

<h2>Примеры:</h2>
<pre>
https://fenst4r.life/api/draw/512/512/16/16/2%2C2%2C%23ff4d6d;10%2C2%2C%23ff4d6d?bg=transparent
https://fenst4r.life/api/draw/512/512/16/16/1%2C1%2C%23000000;6%2C1%2C%23000000?bg=white
</pre>

<h2>Фон изображения:</h2>
<p>Чтобы задать цвет фона или сделать его прозрачным, добавьте к URL параметр <code>?bg=цвет</code>.</p>
<p>Примеры:</p>
<pre>
bg=transparent   → прозрачный фон
bg=white         → белый фон
bg=black         → черный фон
bg=#ff4d6d       → любой hex-цвет (# заменяется на %23 в URL)
</pre>
<p>Пример полного URL с фоном:</p>
<pre>
https://fenst4r.life/api/draw/512/512/16/16/2%2C2%2C%23ff4d6d;10%2C2%2C%23ff4d6d?bg=transparent
https://fenst4r.life/api/draw/512/512/16/16/1%2C1%2C%23000000;6%2C1%2C%23000000?bg=white
https://fenst4r.life/api/draw/512/512/16/16/4%2C4%2C%23ffcc00;8%2C4%2C%2300ff7e?bg=%23ff4d6d
</pre>


<h2>Промт:</h2>
<pre>Ты можешь делать пиксель арты и изображать что нибудь через DrawSt4r Формат URL: https://fenst4r.life/api/draw/{canvasWidth}/{canvasHeight}/{logicalWidth}/{logicalHeight}/{pixels}?bg={transparent (если прозрачный)} ИЛИ {white (белый)} ИЛИ {%23(hex)}. Параметры: canvasWidth, canvasHeight — размер холста; logicalWidth, logicalHeight — логическая сетка; pixels — набор пикселей в формате x,y,%23hex, разделённых ;. bg — цвет фона (transparent = прозрачный, white = белый, #hex = любой цвет). Нейронка должна генерировать корректный набор пикселей и возвращать готовый URL. Любые # нужно обязательно заменять на %23. Ни в коем случае не сокращай ссылку.</pre>

<h2>Создать своё изображение:</h2>
<p>Для удобного создания пиксельных изображений с визуальной сеткой перейдите по ссылке: 
<a href="https://fenst4r.life/api/draw/create" target="_blank">https://fenst4r.life/api/draw/create</a></p>
</body>
</html>`;
      return { statusCode: 200, headers: { "Content-Type": "text/html" }, body: html };
    }

    // --- /api/draw/create → интерфейс рисования ---
    if (pathParts.length === 3 && pathParts[0] === "api" && pathParts[1] === "draw" && pathParts[2] === "create") {
      const html = `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>DrawSt4r - Создание изображения</title>
<style>
body { font-family: Arial, sans-serif; background: #1e1e1e; color: #f0f0f0; padding: 2rem; text-align: center; }
h1 { color: #00ff7e; }
.grid { display: grid; margin: 20px auto; border: 2px solid #00ff7e; }
.cell { width: 20px; height: 20px; border: 1px solid #333; cursor: pointer; }
button { margin-top: 10px; padding: 6px 12px; background: #00ff7e; color: #111; border: none; border-radius: 4px; cursor: pointer; }
input { width: 50px; margin: 0 5px; }
#url { margin-top: 20px; word-break: break-all; color: #00ff7e; }
textarea { width: 80%; height: 60px; margin-top: 10px; background: #2e2e2e; color: #00ff7e; border: none; border-radius: 4px; padding: 5px; font-family: monospace; }
#preview { margin-top: 20px; border: 2px solid #00ff7e; max-width: 512px; max-height: 512px; }
</style>
</head>
<body>
<h1>DrawSt4r - Создание изображения</h1>

<div>
<label>Ширина логической сетки: <input type="number" id="w" value="16"></label>
<label>Высота логической сетки: <input type="number" id="h" value="16"></label>
<button onclick="createGrid()">Создать сетку</button>
</div>

<div style="margin-top:10px;">
  <label>Цвет кисти: <input type="color" id="colorPicker" value="#ff4d6d"></label>
  <label>Цвет фона: 
    <select id="bgSelect" onchange="bgInput.value=this.value">
      <option value="#ffffff">Белый</option>
      <option value="#000000">Чёрный</option>
      <option value="transparent">Прозрачный</option>
      <option value="#ffcc00">Жёлтый</option>
      <option value="#00ff7e">Зелёный</option>
      <option value="#ff4d6d">Красный</option>
    </select>
    <input type="text" id="bgInput" value="#ffffff" placeholder="#hex или transparent" style="width:120px; margin-left:5px;">
  </label>
  <button onclick="generateURL()">Сгенерировать URL</button>
</div>

<div id="gridContainer"></div>

<h3>Сгенерированный URL:</h3>
<div id="url"></div>

<h3>Предпросмотр:</h3>
<img id="preview" src="">

<h3>Или вставьте строку пикселей вручную:</h3>
<textarea id="manualInput" placeholder="x,y,#hex;x,y,#hex"></textarea>
<button onclick="generateURLFromManual()">Генерировать URL из текста</button>

<script>
let grid = [];
let mouseDown = false;

function createGrid() {
  const w = parseInt(document.getElementById('w').value);
  const h = parseInt(document.getElementById('h').value);
  const container = document.getElementById('gridContainer');
  container.innerHTML = '';
  container.style.gridTemplateColumns = 'repeat(' + w + ', 20px)';
  container.style.gridTemplateRows = 'repeat(' + h + ', 20px)';
  container.className = 'grid';
  grid = [];

  for(let y=0;y<h;y++){
    const row = [];
    for(let x=0;x<w;x++){
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.x = x;
      cell.dataset.y = y;
      cell.style.backgroundColor = '#ffffff';

      cell.onmousedown = function(e){
        mouseDown = true;
        paintCell(this);
      };
      cell.onmouseover = function(e){
        if(mouseDown) paintCell(this);
      };
      container.appendChild(cell);
      row.push('#ffffff');
    }
    grid.push(row);
  }
  document.body.onmouseup = () => mouseDown = false;
}

function paintCell(cell){
  const color = document.getElementById('colorPicker').value;
  const x = parseInt(cell.dataset.x);
  const y = parseInt(cell.dataset.y);
  cell.style.backgroundColor = color;
  grid[y][x] = color;
}

function generateURL(){
  const canvasWidth = prompt("Введите ширину холста в пикселях", "512");
  const canvasHeight = prompt("Введите высоту холста в пикселях", "512");
  const logicalWidth = grid[0].length;
  const logicalHeight = grid.length;
  const pixels = [];
  for(let y=0;y<logicalHeight;y++){
    for(let x=0;x<logicalWidth;x++){
      const color = grid[y][x];
      if(color && color !== '#ffffff') {
        pixels.push(x + ',' + y + ',' + color);
      }
    }
  }
  const pixelStr = encodeURIComponent(pixels.join(';'));
  const bg = encodeURIComponent(document.getElementById('bgInput').value || 'transparent');
  const url = 'https://fenst4r.life/api/draw/' + canvasWidth + '/' + canvasHeight + '/' + logicalWidth + '/' + logicalHeight + '/' + pixelStr + '?bg=' + bg;
  document.getElementById('url').innerText = url;
  document.getElementById('preview').src = url;
}

function generateURLFromManual(){
  const canvasWidth = prompt("Введите ширину холста в пикселях", "512");
  const canvasHeight = prompt("Введите высоту холста в пикселях", "512");
  const logicalWidth = prompt("Введите ширину логической сетки", "16");
  const logicalHeight = prompt("Введите высоту логической сетки", "16");
  const text = document.getElementById('manualInput').value.trim();
  if(!text) { alert("Введите данные!"); return; }
  const pixelStr = encodeURIComponent(text);
  const bg = encodeURIComponent(document.getElementById('bgInput').value || 'transparent');
  const url = 'https://fenst4r.life/api/draw/' + canvasWidth + '/' + canvasHeight + '/' + logicalWidth + '/' + logicalHeight + '/' + pixelStr + '?bg=' + bg;
  document.getElementById('url').innerText = url;
  document.getElementById('preview').src = url;
}
</script>

</body>
</html>`;
      return { statusCode: 200, headers: { "Content-Type": "text/html" }, body: html };
    }

  // --- PNG генератор с фоном и ограничением пикселей ---
  if (pathParts.length >= 6 && pathParts[0] === "api" && pathParts[1] === "draw") {  
    const canvasWidth = parseInt(pathParts[2]);
    const canvasHeight = parseInt(pathParts[3]);
    const logicalWidth = parseInt(pathParts[4]);
    const logicalHeight = parseInt(pathParts[5]);
    const pixelsStr = pathParts.length > 6 ? decodeURIComponent(pathParts.slice(6).join('/')) : '';
  
    // Получаем bg-параметр из query string
    const url = new URL(event.rawUrl || '', 'http://example.com');
    const bgParam = url.searchParams.get('bg');
    let bgColor;
    if (!bgParam || bgParam.toLowerCase() === 'white') bgColor = 0xffffffff;
    else if (bgParam.toLowerCase() === 'transparent') bgColor = 0x00000000;
    else {
      try { bgColor = Jimp.cssColorToHex(bgParam); } catch { bgColor = 0xffffffff; }
    }
  
    const image = new Jimp(canvasWidth, canvasHeight, bgColor);
    const pixelWidth = Math.floor(canvasWidth / logicalWidth);
    const pixelHeight = Math.floor(canvasHeight / logicalHeight);
  
    if (pixelsStr) {
      pixelsStr.split(';').forEach(spec => {
        let [xStr, yStr, colorHex] = spec.split(',');
        let x = parseInt(xStr);
        let y = parseInt(yStr);
        if (isNaN(x) || isNaN(y) || !colorHex) return;
        x = Math.max(0, Math.min(x, logicalWidth - 1));
        y = Math.max(0, Math.min(y, logicalHeight - 1));
  
        const cleanColor = colorHex.startsWith('#') ? colorHex : '#' + colorHex;
        const hexColor = Jimp.cssColorToHex(cleanColor);
  
        const startX = x * pixelWidth;
        const startY = y * pixelHeight;
        for (let dx = 0; dx < pixelWidth; dx++) {
          for (let dy = 0; dy < pixelHeight; dy++) {
            const px = startX + dx;
            const py = startY + dy;
            if (px < canvasWidth && py < canvasHeight) {
              image.setPixelColor(hexColor, px, py);
            }
          }
        }
      });
    }
  
    const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
    return {
      statusCode: 200,
      headers: { "Content-Type": "image/png" },
      body: buffer.toString('base64'),
      isBase64Encoded: true
    };
  }

    const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
    return {
      statusCode: 200,
      headers: { "Content-Type": "image/png" },
      body: buffer.toString('base64'),
      isBase64Encoded: true
    };
  }

  return { statusCode: 404, body: "Not Found" };

  } catch(err){
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
