// draw-create-api.js
const Jimp = require("jimp");

module.exports.handler = async function(event, context) {
  try {
    // Страница с полем рисования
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
  const url = '/api/draw/' + canvasWidth + '/' + canvasHeight + '/' + logicalWidth + '/' + logicalHeight + '/' + pixelStr;
  document.getElementById('url').innerText = url;
}

// Генерация из ручного текста
function generateURLFromManual(){
  const canvasWidth = prompt("Введите ширину холста в пикселях", "512");
  const canvasHeight = prompt("Введите высоту холста в пикселях", "512");
  const logicalWidth = prompt("Введите ширину логической сетки", "16");
  const logicalHeight = prompt("Введите высоту логической сетки", "16");
  const text = document.getElementById('manualInput').value.trim();
  if(!text) { alert("Введите данные!"); return; }
  const pixelStr = encodeURIComponent(text);
  const url = '/api/draw/' + canvasWidth + '/' + canvasHeight + '/' + logicalWidth + '/' + logicalHeight + '/' + pixelStr;
  document.getElementById('url').innerText = url;
}
</script>
</body>
</html>`;
    return { statusCode: 200, headers: { "Content-Type": "text/html" }, body: html };

  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
