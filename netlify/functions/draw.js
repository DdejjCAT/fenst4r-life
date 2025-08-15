const Jimp = require("jimp");

exports.handler = async function(event, context) {
  try {
    const pathParts = event.path.split('/').filter(Boolean); 
    // ["api","draw",...]

    // Если нет параметров — показать инструкцию
    if (pathParts.length < 3) {
      const html = `
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>DrawSt4r API</title>
<style>
  body { font-family: Arial, sans-serif; background: #1e1e1e; color: #f0f0f0; padding: 2rem; text-align: center; }
  h1 { color: #00ff7e; }
  code { background: #2e2e2e; padding: 2px 6px; border-radius: 4px; }
  pre { background: #2e2e2e; padding: 1rem; border-radius: 6px; overflow-x: auto; }
  input { padding: 5px; width: 80px; margin: 0 5px; }
  button { padding: 6px 12px; margin-top: 10px; cursor: pointer; border: none; background: #00ff7e; color: #111; border-radius: 4px; }
  img { margin-top: 20px; border: 2px solid #00ff7e; }
</style>
</head>
<body>

<h1>DrawSt4r API</h1>
<p>Генератор пиксельных изображений через API.</p>

<h2>Формат URL:</h2>
<pre>/api/draw/{imageSize}/{pixelSize}/{pixels|preset=smile}</pre>

<h2>Пример запроса для улыбки:</h2>
<pre>/api/draw/1000/100/preset=smile</pre>

<h2>Попробуйте сами:</h2>
<label>Размер изображения: <input type="number" id="imageSize" value="500"></label>
<label>Размер пикселя: <input type="number" id="pixelSize" value="50"></label>
<br>
<button onclick="drawSmile()">Показать улыбку</button>

<div>
  <img id="resultImage" src="" alt="Здесь появится картинка">
</div>

<script>
function drawSmile() {
  const imageSize = document.getElementById('imageSize').value;
  const pixelSize = document.getElementById('pixelSize').value;
  const url = `/api/draw/${imageSize}/${pixelSize}/preset=smile`;
  document.getElementById('resultImage').src = url;
}
</script>

<h2>Prompt для нейросети:</h2>
<pre>
Создай URL для изображения 16x16 или больше:
fenst4r.life/api/draw/{imageSize}/{pixelSize}/x,y,color;...
Где каждый пиксель задаётся координатами x,y и шестнадцатеричным цветом.
Для готовой улыбки используйте preset=smile
</pre>

</body>
</html>

      `;
      return {
        statusCode: 200,
        headers: { "Content-Type": "text/html" },
        body: html
      };
    }

    const imageSize = parseInt(pathParts[2]);
    const pixelSize = parseInt(pathParts[3]);
    const pixelsStr = decodeURIComponent(pathParts.slice(4).join('/'));

    const image = new Jimp(imageSize, imageSize, 0xffffffff);

    if (pixelsStr === "preset=smile") {
      // маленькая 10x10 улыбка
      const smile = [
        [0,0,0],[1,0,0],[8,0,0],[9,0,0],
        [2,4,0],[3,5,0],[4,5,0],[5,5,0],[6,4,0],[7,4,0],
        [2,2,0],[7,2,0] // глаза
      ];

      smile.forEach(([x,y,color]) => {
        for (let dx=0; dx<pixelSize; dx++)
          for (let dy=0; dy<pixelSize; dy++)
            image.setPixelColor(Jimp.cssColorToHex('#000000'), x*pixelSize+dx, y*pixelSize+dy);
      });
    } else {
      // обычные пиксели из URL
      pixelsStr.split(';').forEach(spec => {
        const [x, y, colorHex] = spec.split(',');
        if (x !== undefined && y !== undefined && colorHex) {
          for (let dx=0; dx<pixelSize; dx++)
            for (let dy=0; dy<pixelSize; dy++)
              image.setPixelColor(Jimp.cssColorToHex('#' + colorHex), x*pixelSize+dx, y*pixelSize+dy);
        }
      });
    }

    const buffer = await image.getBufferAsync(Jimp.MIME_PNG);
    return { statusCode: 200, headers: { "Content-Type": "image/png" }, body: buffer.toString('base64'), isBase64Encoded: true };

  } catch (err) {
    console.error(err);
    return { statusCode: 500, body: "Internal Server Error" };
  }
};
