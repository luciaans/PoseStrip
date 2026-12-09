import { expect, test, type Page } from "@playwright/test";

// These need a build with NEXT_PUBLIC_SIGNAL_URL=http://127.0.0.1:8787 (see playwright.config.ts).
async function host(page: Page) {
  await page.goto("/booth/?frame=after-hours");
  await expect(page.getByRole("button", { name: "Start over" })).toBeVisible();
  const open = page.getByRole("button", { name: /Shared session|Sharing/ });
  test.skip(!(await open.count()), "Built without a signal server URL");
  await open.click();
  await page.getByRole("button", { name: "Start a session" }).click();
  const code = (await page.locator("output").first().textContent())!.trim();
  await expect(page.getByText("Ready. Share the code or the link.")).toBeVisible();
  return code;
}

async function ask(guest: Page, code: string, name: string) {
  await guest.goto(`/booth/?room=${code}`);
  await guest.getByLabel("Your name").fill(name);
  await guest.getByRole("button", { name: "Ask to join" }).click();
  await expect(guest.getByRole("heading", { name: "Waiting for the host" })).toBeVisible();
}

test("a guest joins with a link and their photo lands in the host's strip", async ({ browser, page }) => {
  const code = await host(page);
  const guest = await (await browser.newContext()).newPage();
  await ask(guest, code, "Ana");
  await expect(page.getByText("Ana wants to join")).toBeVisible();
  await page.getByRole("button", { name: "Allow" }).click();
  await expect(guest.getByRole("heading", { name: "Your camera" })).toBeVisible();
  await expect(guest.getByText(/^0 \/ 4$/)).toBeVisible();

  await guest.getByRole("button", { name: "Open camera" }).click();
  await expect(guest.getByRole("button", { name: "Take photo" })).toBeEnabled();
  await guest.getByRole("button", { name: "Take photo" }).click();
  await expect(guest.getByText("Photo added to the strip.")).toBeVisible({ timeout: 15_000 });
  await expect(guest.getByText(/^1 \/ 4$/)).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Photo 1, filled" })).toBeVisible();
  await expect(page.getByText("1 / 4")).toBeVisible();
  expect(page.url()).not.toContain("room=");

  // Stopping the session tells the guest.
  await page.getByRole("button", { name: /Sharing/ }).click();
  await page.getByRole("button", { name: "Stop session" }).click();
  await expect(guest.getByText("The host ended the session.")).toBeVisible();
});

test("the host can decline a guest, and a wrong code is refused", async ({ browser, page }) => {
  const code = await host(page);
  const guest = await (await browser.newContext()).newPage();
  await ask(guest, code, "Eve");
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(guest.getByText("The host declined your request.")).toBeVisible();

  const lost = await (await browser.newContext()).newPage();
  await ask(lost, code === "ABCD2345" ? "ZZZZ2222" : "ABCD2345", "Eve").catch(() => {});
  await expect(lost.getByText("No session with that code. Check the code and try again.")).toBeVisible();
});
