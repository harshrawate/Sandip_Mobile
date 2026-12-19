import io
from pathlib import Path

import pytest
from fastapi import UploadFile
from PIL import Image

from app.images import MAX_BYTES, save_image


def _png(width, height=10):
    buf = io.BytesIO()
    Image.new("RGB", (width, height), "red").save(buf, "PNG")
    buf.seek(0)
    return buf


def test_non_image_upload_rejected_and_no_file_left(tmp_path):
    up = UploadFile(file=io.BytesIO(b"not an image at all"), filename="evil.png")
    with pytest.raises(ValueError):
        save_image(up, tmp_path)
    assert list(tmp_path.iterdir()) == []


def test_oversize_upload_rejected(tmp_path):
    up = UploadFile(file=io.BytesIO(b"\x00" * (MAX_BYTES + 1)), filename="big.png")
    with pytest.raises(ValueError):
        save_image(up, tmp_path)
    assert list(tmp_path.iterdir()) == []


def test_image_resized_to_1200_wide(tmp_path):
    name = save_image(UploadFile(file=_png(2400, 1000), filename="a.png"), tmp_path)
    assert name.endswith(".webp")
    with Image.open(Path(tmp_path) / name) as img:
        assert img.format == "WEBP"
        assert img.width == 1200
        assert img.height == 500


def test_small_image_not_upscaled(tmp_path):
    name = save_image(UploadFile(file=_png(300), filename="a.png"), tmp_path)
    with Image.open(tmp_path / name) as img:
        assert img.width == 300


def test_oversized_pixel_dimensions_rejected(tmp_path):
    buf = io.BytesIO()
    Image.new("1", (7000, 7000)).save(buf, "PNG")
    buf.seek(0)
    with pytest.raises(ValueError):
        save_image(UploadFile(file=buf, filename="bomb.png"), tmp_path)
    assert list(tmp_path.iterdir()) == []


def test_exif_orientation_applied(tmp_path):
    img = Image.new("RGB", (100, 40), "red")
    exif = Image.Exif()
    exif[0x0112] = 6
    buf = io.BytesIO()
    img.save(buf, "JPEG", exif=exif)
    buf.seek(0)
    name = save_image(UploadFile(file=buf, filename="p.jpg"), tmp_path)
    with Image.open(tmp_path / name) as out:
        assert (out.width, out.height) == (40, 100)
