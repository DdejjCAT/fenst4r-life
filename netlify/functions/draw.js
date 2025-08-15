// draw-full-api.js
const Jimp = require("jimp");

module.exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean);

    // Если путь только /api/draw/ — показываем HTML-инструкцию и интерфейс
    if (pathParts.length === 1) {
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
<pre>https://fenst4r.life/api/draw/{canvasWidth}/{canvasHeight}/{logicalWidth}/{logicalHeight}/{pixels|preset=имя}</pre>

<h2>Примеры:</h2>
<pre>
https://fenst4r.life/api/draw/512/512/16/16/4%2C4%2C%23ff4d6d%3B8%2C4%2C%23ff4d6d%3B5%2C5%2C%23ff4d6d%3B6%2C5%2C%23ff4d6d%3B7%2C5%2C%23ff4d6d%3B8%2C5%2C%23ff4d6d
https://fenst4r.life/api/draw/128/128/32/32/preset=smile
</pre>

<h2>Создать своё изображение:</h2>
<p><a href="https://fenst4r.life/api/draw/create" target="_blank">Перейти к инструменту рисования</a></p>

<h2>Описание параметров:</h2>
<ul>
<li>canvasWidth / canvasHeight — размер холста в реальных пикселях</li>
<li>logicalWidth / logicalHeight — количество “логических пикселей”</li>
<li>pixels — координаты и цвет: x,y,#hex через ; (закодировать через encodeURIComponent)</li>
<li>preset — готовый рисунок, например smile или heart</li>
</ul>
</body>
</html>`;
      return { statusCode: 200, headers: { "Content-Type": "text/html" }, body: html };
    }

    // Если путь /api/draw/create — выдаём интерфейс рисования
    if (pathParts[1] === "create") {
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
  const url = 'https://fenst4r.life/api/draw/' + canvasWidth + '/' + canvasHeight + '/' + logicalWidth + '/' + logicalHeight + '/' + pixelStr;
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
  const url = 'https://fenst4r.life/api/draw/' + canvasWidth + '/' + canvasHeight + '/' + logicalWidth + '/' + logicalHeight + '/' + pixelStr;
  document.getElementById('url').innerText = url;
  document.getElementById('preview').src = url;
}
</script>
</body>
</html>`;
      return { statusCode: 200, headers: { "Content-Type": "text/html" }, body: html };
    }

    // Если путь /api/draw/.../{pixels|preset} — отдаём PNG
    if (pathParts.length >= 6) {
      const canvasWidth = parseInt(pathParts[1]);
      const canvasHeight = parseInt(pathParts[2]);
      const logicalWidth = parseInt(pathParts[3]);
      const logicalHeight = parseInt(pathParts[4]);
      const pixelsStr = decodeURIComponent(pathParts.slice(5).join('/'));

      const image = new Jimp(canvasWidth, canvasHeight, 0xffffffff);
      const pixelWidth = Math.floor(canvasWidth / logicalWidth);
      const pixelHeight = Math.floor(canvasHeight / logicalHeight);

      if (pixelsStr.startsWith("preset=")) {
        const presetName = pixelsStr.split('=')[1];
        if (presetName === "smile") {
          const smile = [
            [10,10,'#000000'],[20,10,'#000000'],[70,10,'#000000'],[80,10,'#000000'],
            [20,40,'#000000'],[30,50,'#000000'],[40,50,'#000000'],[50,50,'#000000'],
            [60,40,'#000000'],[70,40,'#000000'],[20,20,'#000000'],[70,20,'#000000']
          ];
          smile.forEach(([x,y,color])=>{
            for(let dx=0;dx<pixelWidth;dx++){
              for(let dy=0;dy<pixelHeight;dy++){
                image.setPixelColor(Jimp.cssColorToHex(color), x*pixelWidth+dx, y*pixelHeight+dy);
              }
            }
          });
        }
        if (presetName === "heart") {
          const heart = [
            [2,0,'#ff4d6d'],[3,0,'#ff4d6d'],[5,0,'#ff4d6d'],[6,0,'#ff4d6d'],
            [1,1,'#ff4d6d'],[2,1,'#ff4d6d'],[3,1,'#ff4d6d'],[4,1,'#ff4d6d'],[5,1,'#ff4d6d'],[6,1,'#ff4d6d'],[7,1,'#ff4d6d'],
            [0,2,'#ff4d6d'],[1,2,'#ff4d6d'],[2,2,'#ff4d6d'],[3,2,'#ff4d6d'],[4,2,'#ff4d6d'],[5,2,'#ff4d6d'],[6,2,'#ff4d6d'],[7,2,'#ff4d6d'],[8,2,'#ff4d6d'],
            [1,3,'#ff4d6d'],[2,3,'#ff4d6d'],[3,3,'#ff4d6d'],[4,3,'#ff4d6d'],[5,3,'#ff4d6d'],[6,3,'#ff4d6d'],[7,3,'#ff4d6d'],
            [2,4,'#ff4d6d'],[3,4,'#ff4d6d'],[4,4,'#ff4d6d'],[5,4,'#ff4d6d'],[6,4,'#ff4d6d'],
            [3,5,'#ff4d6d'],[4,5,'#ff4d6d'],[5,5,'#ff4d6d']
          ];
          heart.forEach(([x,y,color])=>{
            for(let dx=0;dx<pixelWidth;dx++){
              for(let dy=0;dy<pixelHeight;dy++){
                image.setPixelColor(Jimp.cssColorToHex(color), x*pixelWidth+dx, y*pixelHeight+dy);
              }
            }
          });
        }
      } else {
        pixelsStr.split(';').forEach(spec=>{
          const [xStr,yStr,colorHex] = spec.split(',');
          const x = parseInt(xStr);
          const y = parseInt(yStr);
          if(!isNaN(x) && !isNaN(y) && colorHex){
            const cleanColor = colorHex.startsWith('#') ? colorHex : '#' + colorHex;
            for(let dx=0;dx<pixelWidth;dx++){
              for(let dy=0;dy<pixelHeight;dy++){
                image.setPixelColor(Jimp.cssColorToHex(cleanColor), x*pixelWidth+dx, y*pixelHeight+dy);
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

    return { statusCode: 404, body: "Not Found" };
  } catch(err){
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
