import subprocess
import tempfile
import unittest
from pathlib import Path
from api.index import validate, formats, convert, HTTPException, imageio_ffmpeg


class Tests(unittest.TestCase):
    def test_links(self):
        for host in ('youtube.com', 'youtu.be', 'm.facebook.com', 'instagram.com', 'vm.tiktok.com'):
            self.assertEqual(validate(f'http://{host}/123'), f'https://{host}/123')
        for url in ('file:///etc/hosts', 'https://youtube.com.invalid/x', 'https://youtube.com@invalid/x',
                    'https://localhost/x', 'https://youtube.com:123/x', 'https://youtube.com/'):
            with self.assertRaises(HTTPException):
                validate(url)

    def test_quality(self):
        base = dict(protocol='https', height=1920, width=1080, acodec='none')
        audio = dict(protocol='https', vcodec='none', acodec='aac')
        choices, selected = formats({'formats': [base, dict(base, width=720), audio,
                                                dict(base, has_drm=True, width=480)]})
        self.assertEqual(sorted(choices), [720, 1080])
        self.assertEqual(selected, audio)

    def test_conversion(self):
        with tempfile.TemporaryDirectory() as folder:
            src = Path(folder) / 'source.mp4'
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
            subprocess.run([ffmpeg, '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=size=320x180',
                            '-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '1', str(src)], check=True)
            for ext, codec in [('mp3', 'mp3'), ('mp4', 'h264')]:
                output = src.with_name('result.' + ext)
                convert([src], output, ext == 'mp3', False)
                result = subprocess.run([ffmpeg, '-i', str(output), '-f', 'null', '-'],
                                        check=True, capture_output=True, text=True)
                self.assertIn(codec, result.stderr)

    def test_audio_preference(self):
        video = dict(protocol='https', format_id='hd', language_preference=1)
        audio = dict(protocol='https', vcodec='none', acodec='mp4a', language_preference=-1)
        _, selected = formats({'formats': [audio, video]})
        self.assertEqual(selected, audio)
