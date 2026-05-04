/* ============================================
   AWS Lambda Handler — Todo API
   ============================================
   Deploy this to AWS Lambda and connect it to
   API Gateway as a proxy integration.

   DynamoDB Table: "Todos"
   Partition Key:  "id" (String)
   ============================================ */

import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import {
  DynamoDBDocumentClient,
  ScanCommand,
  GetCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
} from "@aws-sdk/lib-dynamodb";
import { randomUUID } from "crypto";

// ─── DynamoDB Setup ───────────────────────────
const client = new DynamoDBClient({});
const dynamo = DynamoDBDocumentClient.from(client);
const TABLE_NAME = "Todos";

// ─── CORS Headers ─────────────────────────────
const headers = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-api-key",
};

// ─── API Key (set via Lambda environment variable) ───
const EXPECTED_API_KEY = process.env.API_KEY;

// ─── Main Handler ─────────────────────────────
export const handler = async (event) => {
  console.log("Event:", JSON.stringify(event));

  const method = event.httpMethod || event.requestContext?.http?.method;
  const path = event.path || event.rawPath || "";
  const pathParts = path.split("/").filter(Boolean);

  // Handle CORS preflight
  if (method === "OPTIONS") {
    return { statusCode: 200, headers, body: "" };
  }

  // ─── Validate API Key ─────────────────────────
  const clientKey =
    event.headers?.["x-api-key"] || event.headers?.["X-Api-Key"];

  if (!clientKey) {
    return response(401, {
      error: "Unauthorized",
      message: "Missing API key. Include an 'x-api-key' header.",
    });
  }

  if (EXPECTED_API_KEY && clientKey !== EXPECTED_API_KEY) {
    return response(403, {
      error: "Forbidden",
      message: "Invalid API key.",
    });
  }

  try {
    // Route: GET /todos
    if (method === "GET" && pathParts.length <= 2 && !pathParts[pathParts.length - 1]?.match(/^[a-f0-9-]{36}$/)) {
      return await getAllTodos();
    }

    // Route: GET /todos/:id
    if (method === "GET" && pathParts.length >= 2) {
      const id = pathParts[pathParts.length - 1];
      return await getTodo(id);
    }

    // Route: POST /todos
    if (method === "POST") {
      const body = JSON.parse(event.body || "{}");
      return await createTodo(body);
    }

    // Route: PUT /todos/:id
    if (method === "PUT" && pathParts.length >= 2) {
      const id = pathParts[pathParts.length - 1];
      const body = JSON.parse(event.body || "{}");
      return await updateTodo(id, body);
    }

    // Route: DELETE /todos/:id
    if (method === "DELETE" && pathParts.length >= 2) {
      const id = pathParts[pathParts.length - 1];
      return await deleteTodo(id);
    }

    return response(404, { error: "Not found" });
  } catch (err) {
    console.error("Error:", err);
    return response(500, { error: "Internal server error" });
  }
};

// ─── CRUD Operations ─────────────────────────

async function getAllTodos() {
  const result = await dynamo.send(new ScanCommand({ TableName: TABLE_NAME }));
  return response(200, result.Items || []);
}

async function getTodo(id) {
  const result = await dynamo.send(
    new GetCommand({ TableName: TABLE_NAME, Key: { id } })
  );
  if (!result.Item) return response(404, { error: "Todo not found" });
  return response(200, result.Item);
}

async function createTodo(body) {
  if (!body.title || !body.title.trim()) {
    return response(400, { error: "Title is required" });
  }

  const todo = {
    id: randomUUID(),
    title: body.title.trim(),
    completed: false,
    createdAt: new Date().toISOString(),
  };

  await dynamo.send(new PutCommand({ TableName: TABLE_NAME, Item: todo }));
  return response(201, todo);
}

async function updateTodo(id, body) {
  // Build update expression dynamically
  const expressions = [];
  const names = {};
  const values = {};

  if (body.title !== undefined) {
    expressions.push("#t = :t");
    names["#t"] = "title";
    values[":t"] = body.title.trim();
  }

  if (body.completed !== undefined) {
    expressions.push("#c = :c");
    names["#c"] = "completed";
    values[":c"] = body.completed;
  }

  if (expressions.length === 0) {
    return response(400, { error: "Nothing to update" });
  }

  const result = await dynamo.send(
    new UpdateCommand({
      TableName: TABLE_NAME,
      Key: { id },
      UpdateExpression: `SET ${expressions.join(", ")}`,
      ExpressionAttributeNames: names,
      ExpressionAttributeValues: values,
      ReturnValues: "ALL_NEW",
    })
  );

  return response(200, result.Attributes);
}

async function deleteTodo(id) {
  await dynamo.send(
    new DeleteCommand({ TableName: TABLE_NAME, Key: { id } })
  );
  return response(200, { message: "Deleted", id });
}

// ─── Response Helper ──────────────────────────

function response(statusCode, body) {
  return {
    statusCode,
    headers,
    body: JSON.stringify(body),
  };
}
