import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { expect, test } from "vitest";
import { createApp } from "./app.ts";

test("answers a request", async () => {
  const app = createApp().listen(0);
  try {
    await once(app, "listening");
    const { port } = app.address() as AddressInfo;
    const response = await fetch(`http://localhost:${port}`);
    expect(await response.json()).toEqual({ status: "ok" });
  } finally {
    app.close();
  }
});
