
import os
from datetime import datetime
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import create_engine, Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import declarative_base, sessionmaker, Session, relationship
from passlib.context import CryptContext

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./aetherbook.db")
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()
pwd = CryptContext(schemes=["bcrypt"], deprecated="auto")
app = FastAPI(title="AETHERBOOK API", version="1.0.0")


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(190), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="reader", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Novel(Base):
    __tablename__ = "novels"
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(180), nullable=False)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    author_name = Column(String(100), nullable=False)
    genre = Column(String(80), default="Fantasy")
    synopsis = Column(Text, nullable=False)
    cover = Column(String(500), default="")
    status = Column(String(20), default="pending", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    chapters = relationship("Chapter", back_populates="novel", cascade="all, delete-orphan")


class Chapter(Base):
    __tablename__ = "chapters"
    id = Column(Integer, primary_key=True, index=True)
    novel_id = Column(Integer, ForeignKey("novels.id"), nullable=False)
    title = Column(String(180), nullable=False)
    body = Column(Text, nullable=False)
    chapter_number = Column(Integer, default=1)
    novel = relationship("Novel", back_populates="chapters")


class Bookmark(Base):
    __tablename__ = "bookmarks"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    novel_id = Column(Integer, ForeignKey("novels.id"), nullable=False)


Base.metadata.create_all(bind=engine)


# EmailStr ki jagah str use kiya gaya hai
# taake admin@aetherbook.local accept ho sake.

class RegisterIn(BaseModel):
    name: str
    email: str
    password: str


class LoginIn(BaseModel):
    email: str
    password: str


class NovelIn(BaseModel):
    title: str
    genre: str = "Fantasy"
    synopsis: str
    cover: str = ""
    first_chapter_title: str
    first_chapter_body: str


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def public_user(user):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "role": user.role
    }


def current_user(token: Optional[str], db: Session):
    if not token:
        raise HTTPException(401, "Please sign in first.")

    try:
        user_id = int(token)
    except ValueError:
        raise HTTPException(401, "Invalid session.")

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(401, "Session not found.")

    return user


@app.on_event("startup")
def seed_admin():
    db = SessionLocal()

    email = os.getenv("ADMIN_EMAIL", "admin@aetherbook.local")
    password = os.getenv("ADMIN_PASSWORD", "ChangeThisAdminPassword123!")

    if not db.query(User).filter(User.email == email).first():
        db.add(User(
            name="AETHERBOOK Admin",
            email=email,
            password_hash=pwd.hash(password),
            role="admin"
        ))
        db.commit()

    if db.query(Novel).count() == 0:
        admin = db.query(User).filter(User.email == email).first()

        samples = [
            (
                "The Lanterns of Eldoria",
                "Fantasy",
                "When the ancient lanterns begin to fade, a young mapmaker discovers that every lost light hides a forgotten kingdom.",
                "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=900"
            ),
            (
                "A Cartographer of Stars",
                "Adventure",
                "An apprentice navigator charts a path through a sky that changes its constellations every night.",
                "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?w=900"
            ),
            (
                "The Glass Kingdom",
                "Mystery",
                "A quiet archivist finds a message inside a book that has not been written yet.",
                "https://images.unsplash.com/photo-1519682337058-a94d519337bc?w=900"
            )
        ]

        for title, genre, synopsis, cover in samples:
            db.add(Novel(
                title=title,
                author_id=admin.id,
                author_name="AETHERBOOK Editors",
                genre=genre,
                synopsis=synopsis,
                cover=cover,
                status="approved"
            ))

        db.commit()

    db.close()


@app.get("/")
@app.get("/library")
@app.get("/writers")
@app.get("/studio")
@app.get("/admin")
@app.get("/account")
@app.get("/novel/{novel_id}")
def page_routes(novel_id: Optional[int] = None):
    return FileResponse("static/index.html")


@app.get("/api/admin/overview")
def admin_overview(token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    if user.role != "admin":
        raise HTTPException(403, "Admin access required.")

    return {
        "users": db.query(User).count(),
        "writers": db.query(User).filter(User.role == "writer").count(),
        "published": db.query(Novel).filter(Novel.status == "approved").count(),
        "pending": db.query(Novel).filter(Novel.status == "pending").count(),
        "rejected": db.query(Novel).filter(Novel.status == "rejected").count()
    }


@app.get("/api/admin/all-novels")
def admin_all_novels(token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    if user.role != "admin":
        raise HTTPException(403, "Admin access required.")

    return [
        {
            "id": n.id,
            "title": n.title,
            "author": n.author_name,
            "genre": n.genre,
            "synopsis": n.synopsis,
            "status": n.status
        }
        for n in db.query(Novel).order_by(Novel.created_at.desc()).all()
    ]


@app.get("/api/writers")
def public_writers(db: Session = Depends(get_db)):
    rows = db.query(User).filter(User.role == "writer").all()
    result = []

    for u in rows:
        published = db.query(Novel).filter(
            Novel.author_id == u.id,
            Novel.status == "approved"
        ).count()

        if published:
            result.append({
                "id": u.id,
                "name": u.name,
                "published": published
            })

    return result


@app.post("/api/register")
def register(data: RegisterIn, db: Session = Depends(get_db)):
    email = data.email.strip().lower()

    if len(data.password) < 8:
        raise HTTPException(400, "Password must be at least 8 characters.")

    if not email or "@" not in email:
        raise HTTPException(400, "Please enter a valid email address.")

    if db.query(User).filter(User.email == email).first():
        raise HTTPException(409, "An account with this email already exists.")

    user = User(
        name=data.name.strip(),
        email=email,
        password_hash=pwd.hash(data.password),
        role="writer"
    )

    db.add(user)
    db.commit()
    db.refresh(user)

    return {"user": public_user(user), "token": str(user.id)}


@app.post("/api/login")
def login(data: LoginIn, db: Session = Depends(get_db)):
    email = data.email.strip().lower()

    user = db.query(User).filter(User.email == email).first()

    if not user or not pwd.verify(data.password, user.password_hash):
        raise HTTPException(401, "Email or password is incorrect.")

    return {"user": public_user(user), "token": str(user.id)}


@app.get("/api/me")
def me(token: Optional[str] = None, db: Session = Depends(get_db)):
    return public_user(current_user(token, db))


@app.get("/api/novels")
def novels(q: str = "", genre: str = "All", db: Session = Depends(get_db)):
    query = db.query(Novel).filter(Novel.status == "approved")

    if q:
        query = query.filter(Novel.title.ilike(f"%{q}%"))

    if genre != "All":
        query = query.filter(Novel.genre == genre)

    return [
        {
            "id": n.id,
            "title": n.title,
            "author": n.author_name,
            "genre": n.genre,
            "synopsis": n.synopsis,
            "cover": n.cover,
            "chapters": len(n.chapters)
        }
        for n in query.order_by(Novel.created_at.desc()).all()
    ]


@app.get("/api/novels/{novel_id}")
def novel_detail(novel_id: int, db: Session = Depends(get_db)):
    n = db.query(Novel).filter(
        Novel.id == novel_id,
        Novel.status == "approved"
    ).first()

    if not n:
        raise HTTPException(404, "Novel not found.")

    return {
        "id": n.id,
        "title": n.title,
        "author": n.author_name,
        "genre": n.genre,
        "synopsis": n.synopsis,
        "cover": n.cover,
        "chapters": [
            {
                "id": c.id,
                "title": c.title,
                "body": c.body,
                "number": c.chapter_number
            }
            for c in n.chapters
        ]
    }


@app.post("/api/novels")
def submit_novel(data: NovelIn, token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    if user.role not in ("writer", "admin"):
        raise HTTPException(403, "Writer access required.")

    n = Novel(
        title=data.title,
        author_id=user.id,
        author_name=user.name,
        genre=data.genre,
        synopsis=data.synopsis,
        cover=data.cover,
        status="pending"
    )

    n.chapters.append(Chapter(
        title=data.first_chapter_title,
        body=data.first_chapter_body,
        chapter_number=1
    ))

    db.add(n)
    db.commit()
    db.refresh(n)

    return {"message": "Submitted for admin review.", "id": n.id, "status": n.status}


@app.get("/api/my-novels")
def my_novels(token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    return [
        {
            "id": n.id,
            "title": n.title,
            "genre": n.genre,
            "status": n.status
        }
        for n in db.query(Novel).filter(
            Novel.author_id == user.id
        ).order_by(Novel.created_at.desc()).all()
    ]


@app.get("/api/admin/pending")
def pending(token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    if user.role != "admin":
        raise HTTPException(403, "Admin access required.")

    return [
        {
            "id": n.id,
            "title": n.title,
            "author": n.author_name,
            "genre": n.genre,
            "synopsis": n.synopsis
        }
        for n in db.query(Novel).filter(Novel.status == "pending").all()
    ]


@app.post("/api/admin/novels/{novel_id}/{decision}")
def decide(novel_id: int, decision: str, token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    if user.role != "admin":
        raise HTTPException(403, "Admin access required.")

    if decision not in ("approve", "reject"):
        raise HTTPException(400, "Unknown decision.")

    n = db.query(Novel).filter(Novel.id == novel_id).first()

    if not n:
        raise HTTPException(404, "Novel not found.")

    n.status = "approved" if decision == "approve" else "rejected"
    db.commit()

    return {"message": f"Novel {n.status}.", "status": n.status}


@app.post("/api/bookmarks/{novel_id}")
def bookmark(novel_id: int, token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    if not db.query(Novel).filter(
        Novel.id == novel_id,
        Novel.status == "approved"
    ).first():
        raise HTTPException(404, "Novel not found.")

    existing = db.query(Bookmark).filter(
        Bookmark.user_id == user.id,
        Bookmark.novel_id == novel_id
    ).first()

    if existing:
        db.delete(existing)
        message = "Removed from library."
    else:
        db.add(Bookmark(user_id=user.id, novel_id=novel_id))
        message = "Saved to your library."

    db.commit()
    return {"message": message}


@app.get("/api/bookmarks")
def get_bookmarks(token: Optional[str] = None, db: Session = Depends(get_db)):
    user = current_user(token, db)

    rows = db.query(Bookmark).filter(Bookmark.user_id == user.id).all()

    return [
        {
            "id": r.novel.id,
            "title": r.novel.title,
            "author": r.novel.author_name,
            "genre": r.novel.genre,
            "cover": r.novel.cover
        }
        for r in rows if r.novel
    ]


app.mount("/static", StaticFiles(directory="static"), name="static")
