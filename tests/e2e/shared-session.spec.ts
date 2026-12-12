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

test("duo photo: both screens receive the same side-by-side picture", async ({ browser, page }) => {
  const code = await host(page);
  const guest = await (await browser.newContext()).newPage();
  await ask(guest, code, "Ana");
  await page.getByRole("button", { name: "Allow" }).click();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Open duo camera" }).click();
  await guest.getByRole("button", { name: "Open duo camera" }).click();
  const take = guest.getByRole("button", { name: "Take duo photo" });
  await expect(take).toBeEnabled({ timeout: 20_000 });

  // The guest receives the host's composite as video.
  await expect.poll(() => guest.getByLabel("Duo photo preview").evaluate((video: HTMLVideoElement) => video.videoWidth)).toBeGreaterThan(0);

  // Each side hears the other: the remote audio element advances only when sound arrives.
  for (const side of [page, guest]) await expect.poll(() => side.getByTestId("duo-voice").evaluate((audio: HTMLAudioElement) => audio.currentTime), { timeout: 15_000 }).toBeGreaterThan(0);
  await guest.getByRole("button", { name: "Mute" }).click();
  await expect(guest.getByRole("button", { name: "Unmute" })).toHaveAttribute("aria-pressed", "true");

  await take.click();
  await expect(page.locator(".countdown")).toBeVisible();
  await expect(guest.locator(".countdown")).toBeVisible();
  const read = async (side: Page) => {
    const image = side.getByAltText("Your duo photo");
    await expect(image).toBeVisible({ timeout: 15_000 });
    return image.evaluate(async (element: HTMLImageElement) => {
      const bytes = await (await fetch(element.src)).arrayBuffer();
      return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))).join(",");
    });
  };
  expect(await read(guest)).toBe(await read(page));
  // The fake camera is colourful, so a black photo means a camera feeding the canvas is not playing.
  expect(await page.getByAltText("Your duo photo").evaluate((image: HTMLImageElement) => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 8;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0, 8, 8);
    return ctx.getImageData(0, 0, 8, 8).data.some((value, index) => index % 4 !== 3 && value > 16);
  })).toBe(true);
  await expect(guest.getByRole("link", { name: "Download duo photo" })).toBeVisible();
  // The picture also lands in the host's strip, and the guest sees the new count.
  await expect(page.getByRole("button", { name: "Photo 1, filled" })).toBeVisible();
  await expect(guest.getByText(/^1 \/ 4$/)).toBeVisible();
});
