import { createServer } from "node:http";

export const createApp = () =>
  createServer((_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ status: "ok" }));
  });
