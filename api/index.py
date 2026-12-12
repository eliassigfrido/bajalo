import re
import subprocess
import tempfile
import threading
import time
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit, quote, urljoin
from urllib.request import HTTPRedirectHandler, build_opener
from urllib.error import HTTPError

import imageio_ffmpeg
import nodejs_wheel
import yt_dlp
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from starlette.background import BackgroundTask

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
NODE = Path(nodejs_wheel.__file__).parent / 'bin/node'
LIMIT = 210 * 1024**2
slots = threading.BoundedSemaphore(1)
HOSTS = {
    'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
    'www.tiktok.com', 'tiktok.com', 'vm.tiktok.com', 'vt.tiktok.com', 'm.tiktok.com',
    'instagram.com', 'www.instagram.com', 'm.instagram.com',
    'facebook.com', 'www.facebook.com', 'm.facebook.com', 'fb.watch', 'www.fb.watch',
}
EXTRACTORS = ['Youtube', 'TikTok', 'vm.tiktok', 'Instagram', 'Facebook', 'facebook:reel',
              'InstagramIOS']


class Job(BaseModel):
    url: str = Field(max_length=2048)
    action: Literal['info', 'mp3', 'mp4']
    client_limit: int = Field(default=0, ge=0, le=96 * 1024**2)
    quality: int = Field(default=0, ge=-2, le=20000)


class Silent:
    def debug(self, *args): pass
    warning = error = debug


def validate(url):
    try:
        parts = urlsplit(url)
        if (parts.scheme in ('https', 'http') and parts.netloc.lower() in HOSTS
                and parts.path.strip('/') and not re.search(r'[\s\\]', url)):
            return 'https' + url[url.index(':'):]
    except ValueError:
        pass
    raise HTTPException(400, 'Pega un enlace de YouTube, TikTok, Instagram o Facebook.')


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def resolve_share(url):
    # Resolve only platform short links, checking each redirect before following it.
    for _ in range(4):
        parts = urlsplit(url)
        if not (parts.hostname in ('fb.watch', 'www.fb.watch') or
                (parts.hostname.endswith('.facebook.com') or parts.hostname == 'facebook.com')
                and parts.path.startswith('/share/')):
            return url
        try:
            with build_opener(NoRedirect).open(url, timeout=8):
                break
        except HTTPError as error:
            if error.code not in (301, 302, 303, 307, 308) or not error.headers.get('Location'):
                break
            url = validate(urljoin(url, error.headers['Location']))
    raise HTTPException(422, 'Copia el enlace directo del video de Facebook.')


def formats(info):
    if info.get('is_live') or info.get('_type') in ('playlist', 'multi_video'):
        raise HTTPException(400, 'Elige un solo video que no esté en directo.')
    videos, audio = {}, None
    # yt-dlp orders formats from lowest to highest preference.
    for f in info.get('formats') or [info]:
        if f.get('has_drm') or f.get('protocol') not in ('https', 'http', 'm3u8_native', 'http_dash_segments'):
            continue
        if f.get('vcodec') != 'none':
            height = f.get('height') or 0
            key = min(height, f.get('width') or height)
            if not key:
                key = {'hd': -1, 'sd': -2}.get(f.get('format_id'), 0)
            videos[key] = f
        if f.get('acodec') != 'none':
            def score(track):
                return (track.get('vcodec') == 'none', track.get('language_preference') or 0,
                        track.get('abr') or track.get('tbr') or 0)
            if not audio or score(f) >= score(audio):
                audio = f
    if not videos and not audio:
        raise HTTPException(422, 'No hay pistas disponibles para este enlace.')
    return videos, audio


def qualities(videos):
    keys = sorted((n for n in videos if n), reverse=True)
    if -1 in keys and keys[0] < 720:
        keys.remove(-1)
        keys.insert(0, -1)
    return keys or list(videos)


def convert(files, output, audio_only, separate, copy_aac=False):
    cmd = [imageio_ffmpeg.get_ffmpeg_exe(), '-nostdin', '-loglevel', 'error']
    for source in files:
        cmd += ['-protocol_whitelist', 'file', '-i', str(source)]
    if audio_only:
        cmd += ['-map', '0:a:0', '-c:a', 'libmp3lame', '-b:a', '320k']
    else:
        cmd += ['-map', '0:v:0', '-map', '1:a:0' if separate else '0:a:0?',
                '-c:v', 'copy']
        cmd += ['-c:a', 'copy'] if copy_aac else ['-c:a', 'aac', '-b:a', '320k']
    subprocess.run(cmd + ['-map_metadata', '-1', str(output)], check=True,
                   stderr=subprocess.DEVNULL, timeout=100)


def chunks(paths):
    for path in paths:
        with path.open('rb') as stream:
            while block := stream.read(256 * 1024):
                yield block


def media_response(files, headers, tmp, mime):
    headers['Cache-Control'] = 'private, no-store'
    headers['X-File-Size'] = str(sum(p.stat().st_size for p in files))
    return StreamingResponse(chunks(files), headers=headers, media_type=mime,
                             background=BackgroundTask(cleanup, tmp))


def client_response(job, files, tmp, name, codec):
    # One streamed response keeps both inputs tied to the same extraction.
    sizes = [path.stat().st_size for path in files]
    if not job.client_limit or sum(sizes) > job.client_limit:
        return None
    return media_response(files, {
        'Content-Disposition': disposition(name, job.action),
        'X-Track-Sizes': ','.join(map(str, sizes)),
        'X-Audio-Codec': 'aac' if codec.startswith(('aac', 'mp4a')) else 'other',
        'X-Content-Type-Options': 'nosniff',
    }, tmp, 'application/octet-stream')


def disposition(name, ext):
    return "attachment; filename*=UTF-8''" + quote(name + '.' + ext)


@app.post('/api/index')
def process(job: Job, request: Request):
    url = validate(job.url)
    if request.headers.get('sec-fetch-site') == 'cross-site':
        raise HTTPException(403, 'Abre la página para descargar.')
    tmp = None
    started = time.monotonic()

    def progress(event):
        if event.get('downloaded_bytes', 0) > LIMIT or time.monotonic() - started > 165:
            raise HTTPException(413, 'El archivo es demasiado grande. Prueba una calidad menor.')

    try:
        url = resolve_share(url)
        opts = dict(quiet=True, logger=Silent(), noplaylist=True, cachedir=False,
                    socket_timeout=12, retries=1, extractor_retries=1, fragment_retries=1,
                    max_filesize=LIMIT, progress_hooks=[progress], fixup='never',
                    allowed_extractors=EXTRACTORS, js_runtimes={'node': {'path': str(NODE)}})
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
            videos, audio = formats(info)
            title = (info.get('title') or 'Bájalo')[:100]
            if job.action == 'info':
                return {'title': title, 'qualities': qualities(videos), 'audio': bool(audio)}
            audio_only = job.action == 'mp3'
            track = audio if audio_only else videos.get(job.quality or next(iter(qualities(videos)), 0))
            if not track:
                raise HTTPException(422, 'Esa pista no está disponible. Elige otra opción.')
            separate = bool(not audio_only and audio and
                            (track.get('acodec') == 'none' or audio.get('vcodec') == 'none'))
            tracks = [track, audio] if separate else [track]
            if sum(t.get('filesize') or 0 for t in tracks) > LIMIT:
                raise HTTPException(413, 'El archivo supera los 210 MB. Elige una calidad menor.')
            if not slots.acquire(blocking=False):
                raise HTTPException(429, 'Hay otra descarga en curso. Inténtalo en unos segundos.')
            try:
                tmp = tempfile.TemporaryDirectory()
            except OSError:
                slots.release()
                raise
            files = []
            for i, t in enumerate(tracks):
                path = Path(tmp.name) / f'track{i}'
                if not ydl.dl(str(path), dict(t, id=info['id'], title=title, extractor=info['extractor']))[0] or not path.is_file():
                    raise HTTPException(422, 'No se pudo descargar la pista. Prueba otra calidad.')
                files.append(path)
            output = Path(tmp.name) / ('result.' + job.action)
            # Some progressive streams omit codec metadata and may be muted.
            codec = tracks[-1].get('acodec') or ''
            name = re.sub(r'[^\w .()-]', '', title).strip(' .') or 'Bajalo'
            response = client_response(job, files, tmp, name, codec)
            if response is not None:
                tmp = None
                return response
            muted = codec == 'none'
            if not codec:
                probe = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-loglevel', 'error',
                                        '-protocol_whitelist', 'file', '-i', str(files[-1]),
                                        '-map', '0:a:0', '-frames:a', '1', '-f', 'null', '-'],
                                       capture_output=True, timeout=15)
                muted = probe.returncode != 0
            if muted and audio_only:
                raise HTTPException(422, 'La plataforma entregó este video sin pista de audio.')
            if separate and muted:
                files.pop()
                separate = False
            convert(files, output, audio_only, separate, codec.startswith(('aac', 'mp4a')))
            headers = {'Content-Disposition': disposition(name, job.action), 'X-Muted': str(int(muted))}
            response = media_response([output], headers, tmp, 'audio/mpeg' if audio_only else 'video/mp4')
            tmp = None
            return response
    except HTTPException:
        raise
    except yt_dlp.utils.DownloadError as error:
        reason = str(error).lower()
        if 'not a bot' in reason or 'confirm you' in reason or 'unusual traffic' in reason:
            raise HTTPException(422, 'La plataforma exige verificación humana desde este servidor. Elige otra plataforma.')
        if 'sign in' in reason or 'login' in reason:
            raise HTTPException(422, 'La plataforma exige iniciar sesión. Solo se admiten videos de acceso público.')
        if 'no suitable extractor' in reason:
            raise HTTPException(422, 'Copia el enlace directo del video, no el del perfil o la colección.')
        if 'requested format' in reason or 'no video formats' in reason:
            raise HTTPException(422, 'La plataforma no ofreció pistas descargables para este video.')
        raise HTTPException(422, 'La plataforma no permitió acceder al video. Comprueba que el enlace sea público o prueba otro.')
    except subprocess.CalledProcessError as error:
        print('Conversion failed', error.returncode, [f.stat().st_size for f in files])
        raise HTTPException(422, 'FFmpeg no pudo leer las pistas. Prueba otra resolución.')
    except Exception as error:
        print('processing error', type(error).__name__)
        raise HTTPException(502, 'No se pudo procesar el archivo. Inténtalo de nuevo o elige otro formato.')
    finally:
        if tmp:
            cleanup(tmp)


def cleanup(tmp):
    try:
        tmp.cleanup()
    finally:
        slots.release()

# Serve the same frontend when running locally with uvicorn.
if (Path(__file__).resolve().parents[1] / 'public/index.html').exists():
    from fastapi.staticfiles import StaticFiles
    app.mount('/', StaticFiles(directory=Path(__file__).resolve().parents[1] / 'public', html=True))
