# 📚 Book Tracker

Book Tracker es una aplicación full-stack que permite buscar libros usando la API de Google Books, registrar libros en una base de datos y gestionar su estado de lectura.

El proyecto demuestra la integración entre:
- Frontend en HTML, CSS y JavaScript
- Backend en Python con FastAPI
- Persistencia real con SQLite
- Consumo de una API externa (Google Books)

---

## 🧱 Arquitectura

- **Frontend**:  
  HTML5 + CSS3 + JavaScript (Vanilla JS)

- **Backend**:  
  Python + FastAPI

- **Base de datos**:  
  SQLite (mediante SQLAlchemy)

- **API externa**:  
  Google Books API

El frontend se comunica con el backend vía HTTP (REST).  
El backend actúa como proxy para Google Books y como gestor de datos locales.

---

## ⚙️ Requisitos

- Python **3.11** o superior
- Node.js **NO requerido**
- Git
- Navegador web moderno

---

## 🚀 Instalación y ejecución

### 1️⃣ Clonar el repositorio

```bash

