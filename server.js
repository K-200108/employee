"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const port = Number(process.env.PORT || 3000);
const projectNames = {
  atlas: "Project Atlas",
  evergreen: "Evergreen Initiative",
  horizon: "Horizon Platform",
  other: "Other / Not assigned"
};
const indexPath = path.join(__dirname, "index.html");

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > 8192) {
      throw new HttpError(413, "Request body is too large.");
    }
    chunks.push(chunk);
  }

  let data;
  try {
    data = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new HttpError(400, "Request body must be a JSON object.");
  }
  return data;
}

async function handleRequest(request, response) {
  const pathname = new URL(request.url, "http://localhost").pathname;

  if (request.method === "POST" && pathname === "/api/employee-login") {
    const contentType = request.headers["content-type"] || "";
    if (!contentType.toLowerCase().startsWith("application/json")) {
      throw new HttpError(415, "Content-Type must be application/json.");
    }

    const data = await readJson(request);
    const name = typeof data.name === "string" ? data.name.trim() : "";
    const employeeId = typeof data.employeeId === "string" ? data.employeeId.trim() : "";
    const project = typeof data.project === "string" ? data.project : "";

    if (!name || name.length > 100) {
      throw new HttpError(400, "Enter a name of 1 to 100 characters.");
    }
    if (!employeeId || employeeId.length > 64) {
      throw new HttpError(400, "Enter an employee ID of 1 to 64 characters.");
    }
    if (!Object.prototype.hasOwnProperty.call(projectNames, project)) {
      throw new HttpError(400, "Select a valid project.");
    }

    sendJson(response, 200, {
      message: `Welcome, ${name}. Your details are ready.`,
      employee: { name, project: projectNames[project] }
    });
    return;
  }

  if (request.method === "GET" && (pathname === "/" || pathname === "/index.html")) {
    const html = await fs.promises.readFile(indexPath);
    response.writeHead(200, {
      "Content-Type": "text/html; charset=utf-8",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(html);
    return;
  }

  sendJson(response, 404, { error: "Not found." });
}

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const server = http.createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (response.headersSent) {
      response.destroy(error);
      return;
    }

    if (error instanceof HttpError) {
      sendJson(response, error.statusCode, { error: error.message });
      return;
    }

    console.error("Request failed:", error);
    sendJson(response, 500, { error: "Internal server error." });
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`Employee portal running at http://127.0.0.1:${port}`);
});
