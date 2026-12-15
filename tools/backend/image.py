"""Decodifica localmente, limita pixels e grava somente a matriz de cores."""
import io
import sys
import warnings
from PIL import Image, ImageOps
warnings.simplefilter('error', Image.DecompressionBombWarning)
Image.MAX_IMAGE_PIXELS = 16000000
try:
    with Image.open(io.BytesIO(sys.stdin.buffer.read()), formats=['JPEG', 'PNG', 'WEBP']) as image:
        if getattr(image, 'n_frames', 1) != 1:
            raise ValueError()
        image.thumbnail((1600,1600),Image.Resampling.LANCZOS)
        frame = ImageOps.exif_transpose(image).convert('RGBA')
        frame.info.clear()
        frame.save(sys.stdout.buffer, format='WEBP', quality=82, method=4)
except Exception:
    sys.exit(1)
