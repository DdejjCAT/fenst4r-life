// draw-api.js
const Jimp = require("jimp");

module.exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean);

    // /api/draw/{canvasWidth}/{canvasHeight}/{logicalWidth}/{logicalHeight}/{pixels|preset=smile}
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
img { margin-top: 20px; border: 2px solid #00ff7e; max-width: 90%; }
</style>
</head>
<body>
<h1>DrawSt4r API</h1>
<p>Генератор пиксельных изображений через API.</p>
<h2>Формат URL:</h2>
<pre>/api/draw/{canvasWidth}/{canvasHeight}/{logicalWidth}/{logicalHeight}/{pixels|preset=имя}</pre>
<h2>Примеры:</h2>
<pre>
/api/draw/128/128/32/32/preset=smile
/api/draw/12024/1024/64/64/0,0,#ff0000;1,0,#00ff00;0,1,#0000ff
</pre>
<h2>Описание параметров:</h2>
<ul>
<li>canvasWidth / canvasHeight — размер холста в реальных пикселях</li>
<li>logicalWidth / logicalHeight — количество “логических пикселей” по ширине и высоте</li>
<li>pixels — координаты и цвет: x,y,#hex через ;</li>
<li>preset — готовый рисунок, например smile, heart</li>
</ul>
</body>
</html>`;
      return { statusCode: 200, headers: { "Content-Type": "text/html" }, body: html };
    }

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
          [10, 10, '#000000'],
          [20, 10, '#000000'],
          [70, 10, '#000000'],
          [80, 10, '#000000'],
          [20, 40, '#000000'],
          [30, 50, '#000000'],
          [40, 50, '#000000'],
          [50, 50, '#000000'],
          [60, 40, '#000000'],
          [70, 40, '#000000'],
          [20, 20, '#000000'],
          [70, 20, '#000000']
        ];
        smile.forEach(([x, y, color]) => {
          for (let dx = 0; dx < pixelWidth; dx++) {
            for (let dy = 0; dy < pixelHeight; dy++) {
              image.setPixelColor(Jimp.cssColorToHex(color), x*pixelWidth + dx, y*pixelHeight + dy);
            }
          }
        });
      }
      // можно добавить heart и другие пресеты
    } else {
      pixelsStr.split(';').forEach(spec => {
        const [xStr, yStr, colorHex] = spec.split(',');
        const x = parseInt(xStr);
        const y = parseInt(yStr);
        if (!isNaN(x) && !isNaN(y) && colorHex) {
          const cleanColor = colorHex.startsWith('#') ? colorHex : '#' + colorHex;
          for (let dx = 0; dx < pixelWidth; dx++) {
            for (let dy = 0; dy < pixelHeight; dy++) {
              image.setPixelColor(Jimp.cssColorToHex(cleanColor), x*pixelWidth + dx, y*pixelHeight + dy);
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

  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
