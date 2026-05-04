/* ============================================
   Todo App — Frontend Logic
   ============================================
   Connects to either a local Express mock server
   or an AWS API Gateway endpoint.
   Sends x-api-key header with every request.
   ============================================ */

// ─── Configuration ────────────────────────────
// Change this to your API Gateway URL after deploying to AWS
// e.g., "https://abc123.execute-api.us-east-1.amazonaws.com/prod"
// Uses relative path so it works on any domain (localhost, Render, etc.)
const API_BASE = "/api";

// ─── API Key Management ──────────────────────
// Stored in localStorage so you only enter it once
function getApiKey() {
  return localStorage.getItem("todo_api_key") || "";
}

function setApiKey(key) {
  localStorage.setItem("todo_api_key", key.trim());
}

function clearApiKey() {
  localStorage.removeItem("todo_api_key");
}

// Build standard headers for every request
function apiHeaders(extra = {}) {
  return {
    "Content-Type": "application/json",
    "x-api-key": getApiKey(),
    ...extra,
  };
}

// ─── State ────────────────────────────────────
let todos = [];
let currentFilter = "all";

// ─── DOM Elements ─────────────────────────────
const form = document.getElementById("add-form");
const input = document.getElementById("todo-input");
const listEl = document.getElementById("todo-list");
const emptyState = document.getElementById("empty-state");
const loadingEl = document.getElementById("loading");
const errorBanner = document.getElementById("error-banner");
const errorMessage = document.getElementById("error-message");
const errorClose = document.getElementById("error-close");
const btnClear = document.getElementById("btn-clear");
const connIndicator = document.getElementById("connection-indicator");
const connLabel = document.getElementById("conn-label");
const statTotal = document.getElementById("stat-total");
const statActive = document.getElementById("stat-active");
const statDone = document.getElementById("stat-done");
const filterBtns = document.querySelectorAll(".filter-btn");

// ─── Init ─────────────────────────────────────
document.addEventListener("DOMContentLoaded", init);

async function init() {
  bindEvents();
  renderKeyStatus();

  // If no key saved, prompt for it
  if (!getApiKey()) {
    promptForApiKey();
  } else {
    await fetchTodos();
  }
}

function bindEvents() {
  form.addEventListener("submit", handleAdd);
  btnClear.addEventListener("click", handleClearCompleted);
  errorClose.addEventListener("click", () => hideError());
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      currentFilter = btn.dataset.filter;
      filterBtns.forEach((b) => {
        b.classList.remove("active");
        b.setAttribute("aria-selected", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-selected", "true");
      renderTodos();
    });
  });

  // API key input listeners (for the settings panel in the HTML)
  const keyInput = document.getElementById("api-key-input");
  const keySaveBtn = document.getElementById("api-key-save");
  const keyClearBtn = document.getElementById("api-key-clear");

  if (keySaveBtn) {
    keySaveBtn.addEventListener("click", async () => {
      const key = keyInput?.value?.trim();
      if (!key) return;
      setApiKey(key);
      renderKeyStatus();
      hideError();
      await fetchTodos();
    });
  }

  if (keyClearBtn) {
    keyClearBtn.addEventListener("click", () => {
      clearApiKey();
      if (keyInput) keyInput.value = "";
      renderKeyStatus();
      setConnected(false);
      todos = [];
      renderTodos();
      updateStats();
    });
  }
}

function promptForApiKey() {
  const key = prompt(
    "🔑 Enter your API Key\n\n" +
      "The API key is printed in your server console when you run the server.\n" +
      "Format: tdl_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
  );
  if (key && key.trim()) {
    setApiKey(key);
    renderKeyStatus();
    fetchTodos();
  } else {
    showError("No API key provided. Enter your key in the settings below.");
  }
}

function renderKeyStatus() {
  const keyDisplay = document.getElementById("api-key-display");
  const keyInput = document.getElementById("api-key-input");
  const key = getApiKey();
  if (keyDisplay) {
    if (key) {
      // Mask all but last 8 chars
      const masked =
        "tdl_" + "•".repeat(Math.max(0, key.length - 12)) + key.slice(-8);
      keyDisplay.textContent = masked;
      keyDisplay.classList.add("has-key");
    } else {
      keyDisplay.textContent = "No key set";
      keyDisplay.classList.remove("has-key");
    }
  }
  if (keyInput) {
    keyInput.value = key;
  }
}

// ─── API Calls ────────────────────────────────

async function fetchTodos() {
  showLoading(true);
  hideError();
  try {
    const res = await fetch(`${API_BASE}/todos`, {
      headers: apiHeaders(),
    });
    if (res.status === 401 || res.status === 403) {
      const data = await res.json();
      throw new Error(data.message || "Invalid API key");
    }
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    todos = await res.json();
    todos.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    setConnected(true);
  } catch (err) {
    if (err.message.includes("API key")) {
      showError("🔑 " + err.message);
    } else {
      showError("Could not connect to API. Make sure the server is running.");
    }
    setConnected(false);
    todos = [];
  }
  showLoading(false);
  renderTodos();
  updateStats();
}

async function createTodo(title) {
  try {
    const res = await fetch(`${API_BASE}/todos`, {
      method: "POST",
      headers: apiHeaders(),
      body: JSON.stringify({ title }),
    });
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const newTodo = await res.json();
    todos.unshift(newTodo);
    renderTodos();
    updateStats();
    hideError();
  } catch (err) {
    showError("Failed to create todo. " + err.message);
  }
}

async function toggleTodo(id, completed) {
  try {
    const res = await fetch(`${API_BASE}/todos/${id}`, {
      method: "PUT",
      headers: apiHeaders(),
      body: JSON.stringify({ completed }),
    });
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    const updated = await res.json();
    const idx = todos.findIndex((t) => t.id === id);
    if (idx !== -1) todos[idx] = updated;
    renderTodos();
    updateStats();
  } catch (err) {
    showError("Failed to update todo. " + err.message);
  }
}

async function deleteTodo(id) {
  // Animate out first
  const itemEl = document.querySelector(`[data-id="${id}"]`);
  if (itemEl) {
    itemEl.classList.add("removing");
    await new Promise((r) => setTimeout(r, 300));
  }

  try {
    const res = await fetch(`${API_BASE}/todos/${id}`, {
      method: "DELETE",
      headers: apiHeaders(),
    });
    if (!res.ok) throw new Error(`Server responded ${res.status}`);
    todos = todos.filter((t) => t.id !== id);
    renderTodos();
    updateStats();
  } catch (err) {
    showError("Failed to delete todo. " + err.message);
    if (itemEl) itemEl.classList.remove("removing");
  }
}

async function clearCompleted() {
  const completed = todos.filter((t) => t.completed);
  for (const todo of completed) {
    try {
      await fetch(`${API_BASE}/todos/${todo.id}`, {
        method: "DELETE",
        headers: apiHeaders(),
      });
    } catch (_) {}
  }
  todos = todos.filter((t) => !t.completed);
  renderTodos();
  updateStats();
}

// ─── Event Handlers ───────────────────────────

function handleAdd(e) {
  e.preventDefault();
  const title = input.value.trim();
  if (!title) return;
  input.value = "";
  createTodo(title);
}

function handleClearCompleted() {
  const count = todos.filter((t) => t.completed).length;
  if (count === 0) return;
  clearCompleted();
}

// ─── Rendering ────────────────────────────────

function renderTodos() {
  const filtered = todos.filter((t) => {
    if (currentFilter === "active") return !t.completed;
    if (currentFilter === "completed") return t.completed;
    return true;
  });

  listEl.innerHTML = "";

  if (filtered.length === 0) {
    emptyState.classList.add("visible");
  } else {
    emptyState.classList.remove("visible");
    filtered.forEach((todo, i) => {
      const li = createTodoElement(todo, i);
      listEl.appendChild(li);
    });
  }
}

function createTodoElement(todo, index) {
  const li = document.createElement("li");
  li.className = `todo-item${todo.completed ? " completed" : ""}`;
  li.dataset.id = todo.id;
  li.style.animationDelay = `${index * 0.04}s`;

  const timeStr = formatDate(todo.createdAt);

  li.innerHTML = `
    <label class="todo-checkbox">
      <input type="checkbox" ${todo.completed ? "checked" : ""} aria-label="Toggle ${todo.title}" />
      <span class="checkmark"></span>
    </label>
    <span class="todo-text">${escapeHtml(todo.title)}</span>
    <span class="todo-date">${timeStr}</span>
    <button class="btn-delete" title="Delete todo" aria-label="Delete ${todo.title}">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <line x1="18" y1="6" x2="6" y2="18"></line>
        <line x1="6" y1="6" x2="18" y2="18"></line>
      </svg>
    </button>
  `;

  // Checkbox toggle
  const checkbox = li.querySelector('input[type="checkbox"]');
  checkbox.addEventListener("change", () => {
    toggleTodo(todo.id, checkbox.checked);
  });

  // Delete
  const btnDel = li.querySelector(".btn-delete");
  btnDel.addEventListener("click", () => deleteTodo(todo.id));

  return li;
}

// ─── Stats ────────────────────────────────────

function updateStats() {
  const total = todos.length;
  const done = todos.filter((t) => t.completed).length;
  const active = total - done;

  animateStat(statTotal, total);
  animateStat(statActive, active);
  animateStat(statDone, done);
}

function animateStat(el, value) {
  if (el.textContent !== String(value)) {
    el.textContent = value;
    el.classList.remove("bump");
    // Trigger reflow
    void el.offsetWidth;
    el.classList.add("bump");
  }
}

// ─── UI Helpers ───────────────────────────────

function showLoading(show) {
  loadingEl.classList.toggle("visible", show);
  if (show) {
    listEl.innerHTML = "";
    emptyState.classList.remove("visible");
  }
}

function showError(msg) {
  errorMessage.textContent = msg;
  errorBanner.hidden = false;
}

function hideError() {
  errorBanner.hidden = true;
}

function setConnected(connected) {
  connIndicator.classList.toggle("error", !connected);
  connLabel.textContent = connected ? "Connected" : "Disconnected";
}

function formatDate(isoStr) {
  const d = new Date(isoStr);
  const now = new Date();
  const diff = now - d;

  if (diff < 60000) return "just now";
  if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
