import { expect, test } from "@playwright/test";

test("the Business page gives event organizers a direct email contact", async ({ page }) => {
  await page.goto("/business/");
  await expect(page.getByRole("link", { name: "posestrip@gmail.com" })).toHaveAttribute(
    "href", "mailto:posestrip@gmail.com?subject=PoseStrip%20for%20Business%20-%20Inquiry",
  );
  await expect(page.getByRole("link", { name: "Try demo event QR" })).toHaveCount(0);
});
