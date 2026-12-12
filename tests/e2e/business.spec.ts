import { expect, test } from "@playwright/test";

test("the Business page gives event organizers a direct email contact", async ({ page }) => {
  await page.goto("/business/");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { name: "Instant browser access" })).toBeVisible();
  await expect(main).not.toContainText(/\bQR\b/i);
  await expect(main.getByRole("link", { name: "business@posestrip.web.id" })).toHaveAttribute(
    "href", "mailto:business@posestrip.web.id?subject=PoseStrip%20for%20Business%20-%20Inquiry",
  );
  await expect(page.locator('meta[name="description"]')).not.toHaveAttribute("content", /\bQR\b/i);
});

test("Business is in the mobile navbar and Instagram is in the footer", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 });
  await page.goto("/");
  const navbar = page.getByRole("navigation", { name: "Main navigation" });
  await expect(navbar.getByRole("link")).toHaveText(["Frames", "Business", "Open booth"]);
  await expect(page.getByRole("banner").getByRole("button")).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("banner").getByRole("link", { name: "Open booth" })).toBeInViewport({ ratio: 1 });
  await navbar.getByRole("link", { name: "Business" }).click();
  await expect(page).toHaveURL(/\/business\/$/);
  await expect(navbar.getByRole("link", { name: "Business" })).toHaveAttribute("aria-current", "page");

  const footer = page.getByRole("navigation", { name: "Footer" });
  await expect(footer.getByRole("link")).toHaveText(["Instagram", "Privacy", "Terms"]);
  const instagram = footer.getByRole("link", { name: "Instagram" });
  await expect(instagram).toHaveAttribute("href", "https://www.instagram.com/posestrip/");
  await expect(instagram).toHaveAttribute("target", "_blank");
});
