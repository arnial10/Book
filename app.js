const API_BASE = "http://127.0.0.1:8000";

const searchInput = document.getElementById("searchInput");
const searchBtn = document.getElementById("searchBtn");
const resultsList = document.getElementById("resultsList");
const searchStatus = document.getElementById("searchStatus");

const bookForm = document.getElementById("bookForm");
const isbnEl = document.getElementById("isbn");
const titleEl = document.getElementById("title");
const authorEl = document.getElementById("author");
const yearEl = document.getElementById("year");

const formError = document.getElementById("formError");
const formOk = document.getElementById("formOk");
const clearBtn = document.getElementById("clearBtn");

const refreshBtn = document.getElementById("refreshBtn");
const listStatus = document.getElementById("listStatus");
const booksTbody = document.getElementById("booksTbody");


let lastSearchAt = 0;
const SEARCH_COOLDOWN_MS = 1200;
let currentSearchController = null;


function showError(msg) {
  formOk.hidden = true;
  formError.textContent = msg;
  formError.hidden = false;
}

function showOk(msg) {
  formError.hidden = true;
  formOk.textContent = msg;
  formOk.hidden = false;
  setTimeout(() => {
    formOk.hidden = true;
  }, 2200);
}

function clearMessages() {
  formError.hidden = true;
  formOk.hidden = true;
}

function sanitizeText(s) {
  return (s ?? "").toString().trim();
}

function parseYearOrNull(v) {
  const raw = sanitizeText(v);
  if (!raw) return null;
  if (!/^\d+$/.test(raw)) return NaN;
  return Number(raw);
}

function validateForm() {
  const title = sanitizeText(titleEl.value);
  const author = sanitizeText(authorEl.value);
  const yearVal = parseYearOrNull(yearEl.value);

  if (!title) return { ok: false, message: "El campo 'Título' es obligatorio." };
  if (!author) return { ok: false, message: "El campo 'Autor' es obligatorio." };

  if (Number.isNaN(yearVal)) {
    return { ok: false, message: "El 'Año de publicación' debe ser un número válido." };
  }

  if (typeof yearVal === "number" && yearVal !== null) {
    if (!Number.isInteger(yearVal)) {
      return { ok: false, message: "El 'Año de publicación' debe ser un número entero." };
    }
    if (yearVal > 2026) {
      return { ok: false, message: "El 'Año de publicación' no puede ser mayor que 2026." };
    }
    if (yearVal < 0) {
      return { ok: false, message: "El 'Año de publicación' no puede ser negativo." };
    }
  }

  return { ok: true };
}

async function httpJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });

  const text = await res.text();
  let data = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
   
  }

  if (!res.ok) {
    const msg =
      data && (data.detail || data.message)
        ? data.detail || data.message
        : `HTTP ${res.status}`;
    throw new Error(msg);
  }

  return data;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}


function renderSearchResults(items) {
  resultsList.innerHTML = "";

  if (!items || items.length === 0) {
    searchStatus.textContent = "Sin resultados.";
    return;
  }

  searchStatus.textContent = `Resultados: ${items.length}. Haz clic en uno para autocompletar el formulario.`;

  for (const item of items) {
    const li = document.createElement("li");

    const title = sanitizeText(item.title) || "(Sin título)";
    const author = sanitizeText(item.author) || "(Sin autor)";
    const year = sanitizeText(item.publication_year);
    const isbn = sanitizeText(item.isbn);

    li.innerHTML = `
      <div><b>${escapeHtml(title)}</b> <span class="badge">${
        isbn ? `ISBN: ${escapeHtml(isbn)}` : "sin ISBN"
      }</span></div>
      <div class="meta">${escapeHtml(author)}${year ? ` · ${escapeHtml(year)}` : ""}</div>
    `;

    li.addEventListener("click", () => {
      isbnEl.value = isbn;
      titleEl.value = title === "(Sin título)" ? "" : title;
      authorEl.value = author === "(Sin autor)" ? "" : author;

      if (year && /^\d{4}/.test(year)) yearEl.value = year.slice(0, 4);
      else yearEl.value = "";

      clearMessages();

      if (!titleEl.value.trim()) titleEl.focus();
      else if (!authorEl.value.trim()) authorEl.focus();
      else yearEl.focus();
    });

    resultsList.appendChild(li);
  }
}

async function doSearch() {
  const q = sanitizeText(searchInput.value);

  resultsList.innerHTML = "";
  searchStatus.textContent = "";

  if (q.length < 2) {
    searchStatus.textContent = "Escribe al menos 2 caracteres para buscar.";
    return;
  }

 
  const now = Date.now();
  if (now - lastSearchAt < SEARCH_COOLDOWN_MS) {
    searchStatus.textContent = "Espera un momento antes de volver a buscar.";
    return;
  }
  lastSearchAt = now;


  if (currentSearchController) currentSearchController.abort();
  currentSearchController = new AbortController();

  searchBtn.disabled = true;
  searchStatus.textContent = "Buscando...";

  const fetchSearch = async () => {
    return fetch(`${API_BASE}/api/search?q=${encodeURIComponent(q)}`, {
      method: "GET",
      signal: currentSearchController.signal,
    });
  };

  try {
    let res = await fetchSearch();

    
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("Retry-After") || "20");
      searchStatus.textContent = `Google Books ha limitado peticiones. Reintentando en ${retryAfter}s...`;
      await new Promise((r) => setTimeout(r, retryAfter * 1000));
      res = await fetchSearch();
    }

    if (!res.ok) {
      const text = await res.text();
      let detail = "";
      try {
        const j = text ? JSON.parse(text) : null;
        detail = j?.detail || "";
      } catch {
        detail = text || "";
      }
      throw new Error(detail || `HTTP ${res.status}`);
    }

    const data = await res.json();
    renderSearchResults(Array.isArray(data) ? data : []);
  } catch (err) {
    if (err.name === "AbortError") return;
    searchStatus.textContent = `Error en búsqueda: ${err.message}`;
  } finally {
    searchBtn.disabled = false;
  }
}

searchBtn.addEventListener("click", doSearch);
searchInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    doSearch();
  }
});


async function loadBooks() {
  listStatus.textContent = "Cargando libros...";
  booksTbody.innerHTML = "";

  try {
    const data = await httpJson(`${API_BASE}/api/books`, { method: "GET" });
    const items = Array.isArray(data) ? data : data?.items || [];
    renderBooks(items);
    listStatus.textContent = items.length ? "" : "Aún no hay libros guardados.";
  } catch (err) {
    listStatus.textContent = `Error cargando libros: ${err.message}`;
  }
}

function renderBooks(items) {
  booksTbody.innerHTML = "";

  for (const b of items) {
    const tr = document.createElement("tr");

    const title = sanitizeText(b.title);
    const author = sanitizeText(b.author);
    const isbn = sanitizeText(b.isbn);
    const year = (b.publication_year ?? "").toString();
    const status = sanitizeText(b.status) || "Pending";

    tr.innerHTML = `
      <td>${escapeHtml(title)}</td>
      <td>${escapeHtml(author)}</td>
      <td>${escapeHtml(isbn || "-")}</td>
      <td>${escapeHtml(year || "-")}</td>
      <td><span class="badge">${escapeHtml(status)}</span></td>
      <td class="right">
        <div class="actions-inline">
          <button class="secondary" data-action="read">Marcar Read</button>
          <button class="secondary" data-action="delete">Eliminar</button>
        </div>
      </td>
    `;

    const readBtn = tr.querySelector('[data-action="read"]');
    const delBtn = tr.querySelector('[data-action="delete"]');

    const id = b.id ?? b._id;
    readBtn.disabled = status.toLowerCase() === "read";

    readBtn.addEventListener("click", async () => {
      try {
        readBtn.disabled = true;
        await httpJson(`${API_BASE}/api/books/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify({ status: "Read" }),
        });
        await loadBooks();
      } catch (err) {
        listStatus.textContent = `Error actualizando: ${err.message}`;
        readBtn.disabled = false;
      }
    });

    delBtn.addEventListener("click", async () => {
      const ok = confirm("¿Eliminar este libro?");
      if (!ok) return;

      try {
        delBtn.disabled = true;
        await httpJson(`${API_BASE}/api/books/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        await loadBooks();
      } catch (err) {
        listStatus.textContent = `Error eliminando: ${err.message}`;
        delBtn.disabled = false;
      }
    });

    booksTbody.appendChild(tr);
  }
}

refreshBtn.addEventListener("click", loadBooks);


bookForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearMessages();

  const validation = validateForm();
  if (!validation.ok) {
    showError(validation.message);
    return;
  }

  const payload = {
    isbn: sanitizeText(isbnEl.value) || null,
    title: sanitizeText(titleEl.value),
    author: sanitizeText(authorEl.value),
    publication_year: (() => {
      const y = parseYearOrNull(yearEl.value);
      if (y === null) return null;
      if (Number.isNaN(y)) return yearEl.value;
      return y;
    })(),
  };

  const saveBtn = document.getElementById("saveBtn");
  saveBtn.disabled = true;

  try {
    await httpJson(`${API_BASE}/api/books`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    showOk("Libro guardado correctamente (Pending).");
    clearForm();
    await loadBooks();
  } catch (err) {
    showError(`No se pudo guardar: ${err.message}`);
  } finally {
    saveBtn.disabled = false;
  }
});

function clearForm() {
  isbnEl.value = "";
  titleEl.value = "";
  authorEl.value = "";
  yearEl.value = "";
}

clearBtn.addEventListener("click", () => {
  clearMessages();
  clearForm();
});


loadBooks();
