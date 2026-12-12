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

## Producción

Importa el repositorio en Vercel con el preset FastAPI y la raíz por defecto. El sitio usa archivos estáticos, FastAPI, yt-dlp y FFmpeg, sin servicios de conversión externos. La tipografía Manrope se sirve localmente bajo la licencia incluida en public/font-license.txt.

El endpoint POST /api/index acepta JSON con url, action (info, mp4 o mp3) y quality opcional. El valor 0 selecciona automáticamente. Los valores positivos indican el lado corto reportado por el origen. Los códigos -1 y -2 identifican HD y SD cuando la plataforma omite las dimensiones. Las resoluciones reales pueden diferir de las etiquetas. MP4 conserva la pista de video sin reescalarla. MP3 convierte la mejor pista de audio disponible a 320 kb/s sin mejorar la fuente.

## Límites operativos

- Las plataformas pueden exigir inicio de sesión, restringir regiones o bloquear IP de servidores. En pruebas, YouTube pidió verificación humana desde Vercel. La versión local permite procesar desde la conexión del usuario si la plataforma lo permite.
- No se admiten enlaces privados, directos en curso, listas ni contenido protegido con DRM. Los sitios cambian con frecuencia. Mantén actualizadas y prueba las dependencias de extracción y conversión.
- El límite configurado es 210 MiB por pista y por suma de tamaños conocidos. La función tiene un máximo de 300 segundos. Hay una conversión simultánea por proceso. El navegador necesita memoria para el archivo y puede pedir confirmación al guardar.
- El tráfico y cómputo consumen la cuota del equipo de Vercel. Antes de difundir el sitio a gran escala, configura límites de uso en el proyecto según tu presupuesto.
