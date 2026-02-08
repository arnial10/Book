from fastapi import FastAPI, Depends, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import requests
import re
import time

from db import Base, engine, SessionLocal
from models import Book
from schemas import BookCreate, BookOut, BookUpdate, SearchItem

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Book Tracker API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def pick_isbn(industry_identifiers: list[dict] | None) -> str | None:
    if not industry_identifiers:
        return None
    isbn13 = next((x.get("identifier") for x in industry_identifiers if x.get("type") == "ISBN_13"), None)
    if isbn13:
        return isbn13
    isbn10 = next((x.get("identifier") for x in industry_identifiers if x.get("type") == "ISBN_10"), None)
    return isbn10


def extract_year(published_date: str | None) -> str | None:
    if not published_date:
        return None
    m = re.match(r"^(\d{4})", published_date)
    return m.group(1) if m else None


@app.get("/health")
def health():
    return {"status": "ok"}


SEARCH_CACHE: dict[str, tuple[float, list[dict]]] = {}
CACHE_TTL_SECONDS = 60


@app.get("/api/search", response_model=list[SearchItem])
def search_books(
    q: str = Query(..., min_length=2),
    response: Response = None,
    db: Session = Depends(get_db),
):
    q_norm = q.strip().lower()

    # Cache hit
    now = time.time()
    cached = SEARCH_CACHE.get(q_norm)
    if cached and cached[0] > now:
        return cached[1]

    url = "https://www.googleapis.com/books/v1/volumes"
    headers = {"User-Agent": "BookTracker/1.0"}

    try:
        r = requests.get(url, params={"q": q_norm, "maxResults": 10}, headers=headers, timeout=20)

        
        if r.status_code == 429:
            retry_after = r.headers.get("Retry-After") or "20"
            if response is not None:
                response.headers["Retry-After"] = retry_after
            raise HTTPException(
                status_code=429,
                detail=f"Límite de peticiones a Google Books (429). Espera {retry_after}s y vuelve a intentarlo.",
            )

        r.raise_for_status()
        data = r.json()

    except HTTPException:
        raise
    except requests.Timeout:
        raise HTTPException(status_code=502, detail="Google Books no respondió a tiempo (timeout).")
    except requests.RequestException as e:
        raise HTTPException(status_code=502, detail=f"Error de red consultando Google Books: {str(e)}")
    except ValueError:
        raise HTTPException(status_code=502, detail="Respuesta inválida de Google Books (JSON no válido).")

    items = data.get("items", []) or []
    results: list[dict] = []

    for it in items:
        info = it.get("volumeInfo") or {}
        title = info.get("title")
        authors = info.get("authors") or []
        author = ", ".join(authors) if authors else None
        year = extract_year(info.get("publishedDate"))
        isbn = pick_isbn(info.get("industryIdentifiers"))

        results.append(
            {"isbn": isbn, "title": title, "author": author, "publication_year": year}
        )

    
    SEARCH_CACHE[q_norm] = (now + CACHE_TTL_SECONDS, results)

    return results


@app.post("/api/books", response_model=BookOut, status_code=201)
def create_book(payload: BookCreate, db: Session = Depends(get_db)):
    book = Book(
        isbn=(payload.isbn.strip() if payload.isbn else None),
        title=payload.title.strip(),
        author=payload.author.strip(),
        publication_year=payload.publication_year,
        status="Pending",
    )
    db.add(book)
    db.commit()
    db.refresh(book)
    return book


@app.get("/api/books", response_model=list[BookOut])
def list_books(db: Session = Depends(get_db)):
    return db.query(Book).order_by(Book.created_at.desc()).all()


@app.patch("/api/books/{book_id}", response_model=BookOut)
def update_book(book_id: int, payload: BookUpdate, db: Session = Depends(get_db)):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")

    book.status = payload.status
    db.commit()
    db.refresh(book)
    return book


@app.delete("/api/books/{book_id}", status_code=204)
def delete_book(book_id: int, db: Session = Depends(get_db)):
    book = db.query(Book).filter(Book.id == book_id).first()
    if not book:
        raise HTTPException(status_code=404, detail="Book not found")

    db.delete(book)
    db.commit()
    return
