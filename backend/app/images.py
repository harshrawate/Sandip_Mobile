import io
import uuid
from pathlib import Path

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from app.config import settings

MAX_BYTES = 5 * 1024 * 1024
MAX_WIDTH = 1200
MAX_PIXELS = 40_000_000


def save_image(upload: UploadFile, dest_dir: Path) -> str:
    """Validate, resize and store an image as WebP; return the file name relative to dest_dir.

    Raises ValueError for non-images or files over 5 MB. Nothing is written on failure.
    """
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ValueError("Image too large (max 5 MB)")
    try:
        with Image.open(io.BytesIO(data)) as probe:
            too_big = probe.width * probe.height > MAX_PIXELS
            if not too_big:
                probe.verify()
        if too_big:
            raise ValueError("Image dimensions too large")
        img = Image.open(io.BytesIO(data))
        img.load()
        img = ImageOps.exif_transpose(img)
    except (UnidentifiedImageError, OSError, SyntaxError, Image.DecompressionBombError):
        raise ValueError("File is not a valid image") from None
    if img.width > MAX_WIDTH:
        img = img.resize((MAX_WIDTH, round(img.height * MAX_WIDTH / img.width)), Image.LANCZOS)
    if img.mode not in ("RGB", "RGBA"):
        img = img.convert("RGBA" if "transparency" in img.info or img.mode in ("LA", "P") else "RGB")
    dest_dir = Path(dest_dir)
    dest_dir.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.webp"
    img.save(dest_dir / name, "WEBP", quality=85)
    return name


def store_upload(upload: UploadFile) -> str:
    """save_image into the configured upload dir; invalid images become HTTP 422."""
    try:
        return save_image(upload, Path(settings.upload_dir))
    except ValueError as e:
        raise HTTPException(422, str(e)) from None


def remove_upload(name: str | None) -> None:
    """Delete a stored upload; silently ignores missing files and empty names."""
    if name:
        (Path(settings.upload_dir) / name).unlink(missing_ok=True)


def commit_or_discard(db: Session, new_file: str) -> None:
    """Commit; on failure roll back and delete the just-stored file so none is orphaned."""
    try:
        db.commit()
    except Exception:
        db.rollback()
        remove_upload(new_file)
        raise
