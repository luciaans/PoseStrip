import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import vercel from "../../vercel.json";

it("sends the same headers on Vercel as public/_headers, plus the signal server", () => {
  const file = readFileSync("public/_headers", "utf8").split("/_next/")[0].trim().split(/\r?\n/).slice(1).map((line) => line.trim());
  const sent = vercel.headers[0].headers.map(({ key, value }) => `${key}: ${value.replace(/ wss:\/\/[^ ;]+/, "")}`);
  expect(sent).toEqual(file);
  expect(vercel.headers[0].headers.find(({ key }) => key === "Content-Security-Policy")?.value).toMatch(/connect-src 'self' wss:/);
});
