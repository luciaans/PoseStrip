import { expect, test } from "@playwright/test";

const origin = "https://posestrip.web.id";

test("static export includes canonical, verification, crawler and share metadata", async ({ request, page }) => {
  await page.goto("/");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/`);
  await expect(page.locator('head meta[name="google-site-verification"]')).toHaveAttribute("content", /\S+/);
  await page.goto("/frames/");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/frames/`);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `${origin}/frames/`);
  const sticker = page.locator('img[src^="/frames/sticker-previews/"]').first();
  await sticker.scrollIntoViewIfNeeded();
  await expect.poll(() => sticker.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await expect(page.locator('img.sample-sticker[src$=".png"]')).toHaveCount(0);
  await page.goto("/booth/?frame=wrapped-with-love");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `${origin}/booth/`);
  const robots = await request.get("/robots.txt");
  expect(robots.ok()).toBe(true);
  expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
  const sitemap = await request.get("/sitemap.xml");
  expect(sitemap.ok()).toBe(true);
  expect(await sitemap.text()).toContain(`<loc>${origin}/frames/</loc>`);
  expect(await sitemap.text()).not.toContain("/demo-qr/");
});

test("GA4 records public page views and skips preview hosts", async ({ page, baseURL }) => {
  let scriptRequests = 0;
  await page.route("https://www.googletagmanager.com/gtag/js?**", (route) => {
    scriptRequests++;
    return route.fulfill({ contentType: "text/javascript", body: "" });
  });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Browse frames" })).toBeVisible();
  expect(scriptRequests).toBe(0);
  await page.route(`${origin}/**`, async (route) => {
    const url = new URL(route.request().url());
    await route.fulfill({ response: await route.fetch({ url: `${baseURL}${url.pathname}${url.search}` }) });
  });
  await page.goto(`${origin}/?utm_source=example&private=skip`);
  const views = () => page.evaluate(() => {
    const queue = (window as Window & { dataLayer?: unknown[][] }).dataLayer ?? [];
    return queue.filter(([command, name]) => command === "event" && name === "page_view").map((entry) => entry[2]);
  });
  await expect.poll(views).toEqual([expect.objectContaining({ page_location: `${origin}/?utm_source=example` })]);
  await page.getByRole("link", { name: "Browse frames" }).click();
  await expect.poll(views).toEqual([
    expect.objectContaining({ page_location: `${origin}/?utm_source=example` }),
    expect.objectContaining({ page_location: `${origin}/frames/`, page_referrer: `${origin}/?utm_source=example` }),
  ]);
  expect(scriptRequests).toBe(1);
});
