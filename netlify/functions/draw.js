// draw-api-full.js
const Jimp = require("jimp");

module.exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean);

    // Если путь /api/draw/ без параметров — показываем инструкцию
    if (pathParts.length < 6) {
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
<pre>/api/draw/{canvasWidth}/{canvasHeight}/{logicalWidth}/{logicalHeight}/{pixels|preset=имя}</pre>

<h2>Примеры:</h2>
<pre>
/api/draw/512/512/16/16/4%2C4%2C%23ff4d6d%3B8%2C4%2C%23ff4d6d%3B5%2C5%2C%23ff4d6d%3B6%2C5%2C%23ff4d6d%3B7%2C5%2C%23ff4d6d%3B8%2C5%2C%23ff4d6d
/api/draw/128/128/32/32/preset=smile
</pre>

<h2>Создать своё изображение:</h2>
<p><a href="/api/draw/create" target="_blank">Перейти к инструменту рисования</a></p>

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

    // Разбор параметров
    const canvasWidth = parseInt(pathParts[2]);
    const canvasHeight = parseInt(pathParts[3]);
    const logicalWidth = parseInt(pathParts[4]);
    const logicalHeight = parseInt(pathParts[5]);
    const pixelsStr = decodeURIComponent(pathParts.slice(6).join('/'));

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

    // Возвращаем PNG
    const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
    return {
      statusCode: 200,
      headers: { "Content-Type": "image/png" },
      body: buffer.toString('base64'),
      isBase64Encoded: true
    };

  } catch(err){
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
