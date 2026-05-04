/* ============================================
   Local Mock Server — Express + In-Memory Store
   ============================================
   Run this locally to test your frontend before
   deploying to AWS. It mimics the API Gateway +
   Lambda + DynamoDB stack.
   ============================================ */

const express = require("express");
const cors = require("cors");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

// ─── API Key ──────────────────────────────────
// Use a fixed key from env var (for production),
// or generate a random one (for local dev)
const API_KEY = process.env.API_KEY || `tdl_${crypto.randomBytes(16).toString("hex")}`;

// ─── API Key Validation Middleware ────────────
// Only applies to /api/* routes, not static files
function requireApiKey(req, res, next) {
  const key = req.headers["x-api-key"];
  if (!key) {
    return res.status(401).json({
      error: "Unauthorized",
      message: "Missing API key. Include an 'x-api-key' header.",
    });
  }
  if (key !== API_KEY) {
    return res.status(403).json({
      error: "Forbidden",
      message: "Invalid API key.",
    });
  }
  next();
}

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static("."));

// Apply API key check to all /api routes
app.use("/api", requireApiKey); // Serve frontend files

// ─── In-Memory "Database" (mimics DynamoDB) ───
let todos = [
  {
    id: crypto.randomUUID(),
    title: "Learn about API Gateway",
    completed: true,
    createdAt: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: crypto.randomUUID(),
    title: "Write Lambda function",
    completed: false,
    createdAt: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: crypto.randomUUID(),
    title: "Set up DynamoDB table",
    completed: false,
    createdAt: new Date(Date.now() - 1800000).toISOString(),
  },
  {
    id: crypto.randomUUID(),
    title: "Deploy and test the full stack",
    completed: false,
    createdAt: new Date().toISOString(),
  },
];

// ─── Routes (mirror what Lambda will handle) ───

// GET /api/todos — List all todos
app.get("/api/todos", (req, res) => {
  console.log(`GET /api/todos → ${todos.length} items`);
  res.json(todos);
});

// GET /api/todos/:id — Get a single todo
app.get("/api/todos/:id", (req, res) => {
  const todo = todos.find((t) => t.id === req.params.id);
  if (!todo) return res.status(404).json({ error: "Todo not found" });
  res.json(todo);
});

// POST /api/todos — Create a new todo
app.post("/api/todos", (req, res) => {
  const { title } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: "Title is required" });
  }

  const todo = {
    id: crypto.randomUUID(),
    title: title.trim(),
    completed: false,
    createdAt: new Date().toISOString(),
  };

  todos.push(todo);
  console.log(`POST /api/todos → created "${todo.title}"`);
  res.status(201).json(todo);
});

// PUT /api/todos/:id — Update a todo
app.put("/api/todos/:id", (req, res) => {
  const idx = todos.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Todo not found" });

  const { title, completed } = req.body;

  if (title !== undefined) todos[idx].title = title.trim();
  if (completed !== undefined) todos[idx].completed = completed;

  console.log(`PUT /api/todos/${req.params.id} → updated`);
  res.json(todos[idx]);
});

// DELETE /api/todos/:id — Delete a todo
app.delete("/api/todos/:id", (req, res) => {
  const idx = todos.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Todo not found" });

  const removed = todos.splice(idx, 1)[0];
  console.log(`DELETE /api/todos/${req.params.id} → removed "${removed.title}"`);
  res.json({ message: "Deleted", id: req.params.id });
});

// ─── Start ────────────────────────────────────
app.listen(PORT, () => {
  console.log(`\n  ✦ Todo API Server running at http://localhost:${PORT}`);
  console.log(`  ✦ API endpoint: http://localhost:${PORT}/api/todos`);
  console.log(`  ✦ Open http://localhost:${PORT} in your browser`);
  console.log(``);
  console.log(`  🔑 Your API Key:`);
  console.log(`  ────────────────────────────────────────`);
  console.log(`  ${API_KEY}`);
  console.log(`  ────────────────────────────────────────`);
  console.log(`  Include this in every request header as:`);
  console.log(`  x-api-key: ${API_KEY}\n`);
});
