from typing import Optional, Literal
from pydantic import BaseModel, Field, field_validator

MAX_YEAR = 2026


class BookCreate(BaseModel):
    isbn: Optional[str] = Field(default=None, max_length=32)
    title: str
    author: str
    publication_year: Optional[int] = None

    @field_validator("title")
    @classmethod
    def title_required(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("El título es obligatorio")
        return v.strip()

    @field_validator("author")
    @classmethod
    def author_required(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("El autor es obligatorio")
        return v.strip()

    @field_validator("publication_year")
    @classmethod
    def valid_year(cls, v: Optional[int]) -> Optional[int]:
        if v is None:
            return None
        if not isinstance(v, int):
            raise ValueError("El año de publicación debe ser un número válido")
        if v > MAX_YEAR:
            raise ValueError(f"El año de publicación no puede ser mayor que {MAX_YEAR}")
        if v < 0:
            raise ValueError("El año de publicación no puede ser negativo")
        return v


class BookUpdate(BaseModel):
    status: Literal["Read"]  


class BookOut(BaseModel):
    id: int
    isbn: Optional[str]
    title: str
    author: str
    publication_year: Optional[int]
    status: str

    class Config:
        from_attributes = True


class SearchItem(BaseModel):
    isbn: Optional[str] = None
    title: Optional[str] = None
    author: Optional[str] = None
    publication_year: Optional[str] = None
