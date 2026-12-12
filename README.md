# Bájalo

Interfaz web en español para guardar contenido propio o autorizado de YouTube, TikTok, Instagram y Facebook. El navegador consulta las resoluciones al pegar la URL. La descarga usa la selección y empieza automáticamente tras recibir el archivo completo.

## Desarrollo local

Usa Python 3.12 en Linux x86-64. Desde la raíz del proyecto ejecuta

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn api.index:app --host 127.0.0.1 --port 3000
```

Abre http://127.0.0.1:3000. Ejecuta las pruebas con `python -m unittest discover -s tests -v`.

## Procesamiento híbrido

- Para los enlaces, el servidor consulta la plataforma con yt-dlp y descarga las pistas. CORS y la verificación de YouTube siguen condicionando el acceso al origen. El navegador convierte el audio y combina las pistas con FFmpeg.wasm dentro de un Web Worker. El motor se carga bajo demanda desde el mismo sitio (unos 31 MiB sin comprimir).
- Los archivos seleccionados en el dispositivo permanecen en memoria local. Si la conversión falla, el navegador informa del error y nunca envía el archivo a Vercel. MP4 conserva la resolución y el códec de video si el contenedor lo admite.
- El cliente solicita conversión local hasta 48 MiB de entrada en pantallas táctiles o equipos con 4 GiB o menos de memoria informada, y 96 MiB en los demás. En un enlace, el servidor convierte automáticamente las entradas mayores. Si falla el motor local, se reintenta el enlace una vez en el servidor. Cancelar detiene el navegador, aunque una solicitud ya recibida por Vercel puede seguir en curso.
- El parámetro opcional `client_limit` indica el máximo en bytes. Su valor predeterminado 0 pide el resultado convertido. Para conversión local, la respuesta binaria contiene las pistas concatenadas en orden de entrada. `X-Track-Sizes` indica sus tamaños separados por comas y `X-File-Size` indica el total. El cliente verifica los tamaños antes de procesar.
- La distribución de @ffmpeg/core 0.12.10 se incluye sin cambios en public/ffmpeg. Consulta NOTICE.txt y LICENSE.txt en esa carpeta.

Para verificar el cliente, instala Playwright para Node.js, Chromium, FFmpeg y ffprobe. Con el servidor activo ejecuta `node tests/browser.cjs`. Puedes indicar otra URL como primer argumento y un Chromium existente con la variable CHROMIUM_PATH. Las pruebas usan contenido generado, simulan la respuesta con pistas separadas y verifican la conversión, la privacidad de archivos locales, la cancelación y el respaldo.

## Producción

Importa el repositorio en Vercel con el preset FastAPI y la raíz por defecto. El sitio usa archivos estáticos, FastAPI, yt-dlp y FFmpeg, sin servicios de conversión externos. La tipografía Manrope se sirve localmente bajo la licencia incluida en public/font-license.txt.

El endpoint POST /api/index acepta JSON con url, action (info, mp4 o mp3) y quality opcional. El valor 0 selecciona automáticamente. Los valores positivos indican el lado corto reportado por el origen. Los códigos -1 y -2 identifican HD y SD cuando la plataforma omite las dimensiones. Las resoluciones reales pueden diferir de las etiquetas. MP4 conserva la pista de video sin reescalarla. MP3 convierte la mejor pista de audio disponible a 320 kb/s sin mejorar la fuente.

## Límites operativos

- Las plataformas pueden exigir inicio de sesión, restringir regiones o bloquear IP de servidores. En pruebas, YouTube pidió verificación humana desde Vercel. Para usar la conexión del usuario en la extracción, es necesario ejecutar también el servidor Python en su equipo.
- No se admiten enlaces privados, directos en curso, listas ni contenido protegido con DRM. Los sitios cambian con frecuencia. Mantén actualizadas y prueba las dependencias de extracción y conversión.
- El límite configurado es 210 MiB por pista y por suma de tamaños conocidos. La función tiene un máximo de 300 segundos. Hay una conversión simultánea por proceso. El navegador necesita memoria para el archivo y puede pedir confirmación al guardar.
- El tráfico y cómputo consumen la cuota del equipo de Vercel. Antes de difundir el sitio a gran escala, configura límites de uso en el proyecto según tu presupuesto.
