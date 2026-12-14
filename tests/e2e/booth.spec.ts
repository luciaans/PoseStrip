import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

async function choose(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

const frameTrigger = (page: Page) => page.getByRole("button", { name: /^Choose your frame/ });

async function chooseFrame(page: Page, name: string) {
  await frameTrigger(page).click();
  // The dialog opens on the current collection, and searching covers all of them.
  await page.getByRole("searchbox", { name: "Search frames" }).fill(name);
  await page.getByRole("dialog").getByRole("button", { name: new RegExp(`^${name} `) }).click();
}

async function syntheticPhoto(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 200;
    canvas.height = 100;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#ff0000";
    ctx.fillRect(0, 0, 100, 100);
    ctx.fillStyle = "#0000ff";
    ctx.fillRect(100, 0, 100, 100);
    return canvas.toDataURL().split(",")[1];
  });
  return { name: "synthetic.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}

test("landing and directory work at 320px and reach the selected frame", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 820 });
  const response = await page.goto("/");
  expect(response?.headers()["permissions-policy"]).toBe("camera=(self), microphone=(self), geolocation=()");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("link", { name: "Start photo booth" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.getByRole("link", { name: "Browse frames" }).click();
  await page.getByRole("link", { name: /Instant Classic/ }).click();
  await expect(frameTrigger(page)).toHaveAttribute("data-value", "instant-classic");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await page.reload();
  await expect(frameTrigger(page)).toHaveAttribute("data-value", "instant-classic");
});

const eventFrames = [
  { id: "meowy-christmas", name: "Meowy Christmas", asset: "meowy-christmas-v1", width: 1000, height: 2500, rows: [450, 1135, 1820] },
  { id: "midnight-meows", name: "Midnight Meows", asset: "midnight-meows-v1", width: 1000, height: 3000, rows: [566, 1278, 1990] },
  ...([
    ["2027-midnight", "2027 Midnight"],
    ["christmas", "Christmas"],
  ] as const).map(([id, name]) => ({ id, name, asset: `${id}-v1`, width: 1000, height: 2500, rows: [431, 1118, 1806] })),
  ...([
    ["wrapped-with-love", "Wrapped with Love"],
    ["merry-christmas", "Merry Christmas"],
    ["winter-village", "Winter Village"],
    ["dear-2027", "Dear 2027"],
    ["christmas-gingham", "Christmas Gingham"],
    ["christmas-red", "Christmas Red"],
    ["christmas-ribbon", "Christmas Ribbon"],
    ["new-year-lights", "New Year Lights"],
  ] as const).map(([id, name]) => ({ id, name, asset: `${id}-v1`, width: 1080, height: 2700, rows: [574, 1343, 2112] })),
];

test("Events follow Dev Editions and their previews fit the catalog in both themes", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Merry Christmas & New Year 2027", exact: true })).toHaveCount(0);
  await page.goto("/frames/");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "PoseStrip Originals",
    "PoseStrip Special Editions",
    "Music",
    "Movies",
    "F1 Editions",
    "Cat Editions",
    "Merry Christmas & New Year 2027",
  ]);
  const events = page.getByRole("region", { name: "Merry Christmas & New Year 2027" });
  const cards = events.getByRole("link");
  await expect(cards).toHaveCount(eventFrames.length);
  for (const [index, frame] of eventFrames.entries()) {
    await expect(cards.nth(index)).toContainText(frame.name);
    await expect(cards.nth(index)).toHaveAttribute("href", `/booth/?frame=${frame.id}`);
    const preview = cards.nth(index).locator(`img[src="/frames/events/webp/${frame.asset}.webp"]`);
    await preview.scrollIntoViewIfNeeded();
    await expect.poll(() => preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]))
      .toEqual([480, Math.round(frame.height * 480 / frame.width)]);
  }
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
      await expect(cards.first()).toBeVisible();
    }
  }
  await cards.first().focus();
  await expect(cards.first()).toBeFocused();
  await expect(cards.first()).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expect(frameTrigger(page)).toHaveAttribute("data-value", eventFrames[0].id);
});

for (const frame of eventFrames) {
  test(`${frame.name} fits all photo slots and preserves the artwork in export`, async ({ page }) => {
    await page.goto("/frames/");
    await page.locator(`a[href="/booth/?frame=${frame.id}"]`).click();
    await expect(frameTrigger(page)).toHaveAttribute("data-value", frame.id);
    const photo = await syntheticPhoto(page);
    await page.locator('input[type="file"][multiple]').setInputFiles(frame.rows.map((_, index) => ({ ...photo, name: `slot-${index}.png` })));
    const preview = page.getByRole("img", { name: `${frame.name} strip with ${frame.rows.length} of ${frame.rows.length} photos filled` });
    await expect.poll(() => preview.evaluate((canvas: HTMLCanvasElement) => [canvas.width, canvas.height]))
      .toEqual([Math.round(frame.width * 480 / frame.height), 480]);

    for (const mode of ["png", "jpg", "story"] as const) {
      await choose(page, "Format", mode === "jpg" ? "JPEG" : "PNG");
      if (mode === "story") {
        await choose(page, "Size", "IG Story 9:16");
        await page.getByRole("button", { name: "Done", exact: true }).click();
      }
      await page.getByRole("button", { name: "Create photo strip" }).click();
      const download = page.waitForEvent("download");
      await page.getByRole("link", { name: "Download photo strip" }).click();
      const file = await download;
      expect(file.suggestedFilename()).toBe(`posestrip-${frame.id}${mode === "story" ? "-story" : ""}.${mode === "jpg" ? "jpg" : "png"}`);
      const bytes = await readFile((await file.path())!);
      const result = await page.evaluate(async ({ base64, asset, width, height, rows, mode }) => {
        const type = mode === "jpg" ? "jpeg" : "png";
        const bitmap = await createImageBitmap(await (await fetch(`data:image/${type};base64,${base64}`)).blob());
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        const pixel = (x: number, y: number) => [...ctx.getImageData(x, y, 1, 1).data];
        const scale = mode === "story" ? Math.min(860 / width, 1520 / height) : 1;
        const slots = rows.map((y) => [Math.round(width / 3), Math.round((width * 2) / 3)].map((x) => pixel((x - width / 2) * scale + canvas.width / 2, (y - height / 2) * scale + canvas.height / 2)));
        const probes = [[40, 60], [30, 1200], [width - 40, height - 200]] as const;
        const artwork = probes.map(([x, y]) => pixel(x, y));
        const original = await createImageBitmap(await (await fetch(`/frames/events/${asset}.png`)).blob());
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(original, 0, 0);
        original.close();
        return { size: [canvas.width, canvas.height], slots, artwork, original: probes.map(([x, y]) => pixel(x, y)) };
      }, { base64: bytes.toString("base64"), asset: frame.asset, width: frame.width, height: frame.height, rows: frame.rows, mode });
      expect(result.size).toEqual([mode === "story" ? 1080 : frame.width, mode === "story" ? 1920 : frame.height]);
      for (const [left, right] of result.slots) {
        expect(left[0]).toBeGreaterThan(245);
        expect(left[2]).toBeLessThan(10);
        expect(right[0]).toBeLessThan(10);
        expect(right[2]).toBeGreaterThan(245);
      }
      if (mode === "png") expect(result.artwork).toEqual(result.original);
    }
  });
}

test("uploads remain local and PNG export matches geometry, mirror and color", async ({ page }) => {
  const writes: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    if (["http:", "https:"].includes(url.protocol)
      && (url.origin !== "http://127.0.0.1:4173" || !["GET", "HEAD"].includes(req.method()) || req.postData())) {
      writes.push(`${req.method()} ${url.pathname}`);
    }
  });
  await page.goto("/booth/?frame=instant-classic");
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await expect(page.getByText("1 photo added.")).toBeVisible();
  await page.getByRole("button", { name: "Edit photo 1" }).click();
  await page.getByRole("checkbox", { name: "Mirror photo" }).check();
  await page.getByRole("slider", { name: "Zoom" }).fill("2");
  const box = (await page.getByRole("img", { name: /Edited photo preview/ }).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2);
  await page.mouse.up();
  // Mirrored photo: dragging right must lower the stored horizontal offset.
  expect(Number(await page.getByLabel("Move horizontally").inputValue())).toBeLessThan(0);
  await page.getByLabel("Move horizontally").fill("0");
  await page.getByRole("slider", { name: "Zoom" }).fill("1");
  await page.getByRole("button", { name: "Close editor" }).click();
  await page.getByRole("button", { name: "Create photo strip" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download photo strip" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("posestrip-instant-classic.png");
  const buffer = await readFile((await file.path())!);
  expect(buffer.readUInt32BE(16)).toBe(1400);
  expect(buffer.readUInt32BE(20)).toBe(1650);
  const pixels = await page.evaluate(async (base64) => {
    const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(image, 0, 0);
    image.close();
    return [[0, 0], [250, 400], [1100, 400]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]);
  }, buffer.toString("base64"));
  expect(pixels).toEqual([[251, 240, 223, 255], [0, 0, 255, 255], [255, 0, 0, 255]]);
  expect(writes).toEqual([]);
});

test("recovers from denied camera and corrupt input without losing the selected frame", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("permission", "NotAllowedError"));
  });
  await page.goto("/booth/?frame=instant-classic");
  await page.getByRole("button", { name: "Open camera" }).click();
  await expect(page.getByText(/Camera access was blocked/)).toBeVisible();
  await page.locator('input[type="file"][multiple]').setInputFiles({ name: "broken.png", mimeType: "image/png", buffer: Buffer.from("broken") });
  await expect(page.getByText(/Choose a valid JPG or PNG/)).toBeVisible();
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await choose(page, "Format", "JPEG");
  await page.getByRole("checkbox", { name: "Smaller file" }).check();
  await page.getByRole("button", { name: "Create photo strip" }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download photo strip" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("posestrip-instant-classic.jpg");
  const bytes = await readFile((await file.path())!);
  expect(bytes.readUInt16BE()).toBe(0xffd8);
  await page.getByRole("button", { name: "Start over" }).click();
  await expect(page.getByRole("button", { name: "Photo 1, empty" })).toBeVisible();
  await expect(frameTrigger(page)).toHaveAttribute("data-value", "instant-classic");
});

test("retries camera selection when devices lack facing-mode metadata", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  await page.addInitScript(() => {
    const devices = navigator.mediaDevices;
    const getUserMedia = devices.getUserMedia.bind(devices);
    const requests: MediaStreamConstraints[] = [];
    Object.assign(window, { cameraRequests: requests });
    devices.enumerateDevices = async () => [{ kind: "videoinput" }, { kind: "videoinput" }] as MediaDeviceInfo[];
    devices.getUserMedia = async (constraints = {}) => {
      requests.push(constraints);
      const mode = typeof constraints.video === "object" ? constraints.video.facingMode : undefined;
      if (typeof mode === "object" && "exact" in mode) throw Object.assign(new Error("No matching camera"), { name: "OverconstrainedError" }); // as Firefox does
      return getUserMedia(constraints);
    };
  });
  await page.goto("/booth/?frame=instant-classic");
  await page.getByRole("button", { name: "Open camera" }).click();
  await expect(page.getByRole("button", { name: "Take photo" })).toBeEnabled();
  const requests = await page.evaluate(() => (window as Window & { cameraRequests?: MediaStreamConstraints[] }).cameraRequests);
  expect(requests).toEqual([
    expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: { exact: "user" } }) }),
    expect.objectContaining({ audio: false, video: expect.objectContaining({ facingMode: { ideal: "user" } }) }),
  ]);
});

test("changing export options revokes old strips and Sepia preserves white margins", async ({ page }) => {
  await page.goto("/booth/?frame=instant-classic");
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await page.getByRole("button", { name: "Edit photo 1" }).click();
  await choose(page, "Crop", "Fit photo");
  await choose(page, "Filter", "Sepia");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const create = page.getByRole("button", { name: "Create photo strip" });
  const download = page.getByRole("link", { name: "Download photo strip" });
  await create.click();
  const pngUrl = await download.getAttribute("href");
  const pixels = await page.evaluate(async (url) => {
    const bitmap = await createImageBitmap(await (await fetch(url!)).blob());
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [[700, 300], [350, 700]].map(([x, y]) => [...ctx.getImageData(x, y, 1, 1).data]);
  }, pngUrl);
  expect(pixels).toEqual([[255, 255, 255, 255], [100, 89, 69, 255]]);

  await choose(page, "Format", "JPEG");
  await expect(download).toHaveCount(0);
  expect(await page.evaluate((url) => fetch(url!).then(() => false, () => true), pngUrl)).toBe(true);
  await create.click();
  await expect(download).toHaveAttribute("download", "posestrip-instant-classic.jpg");
  const jpegUrl = await download.getAttribute("href");

  await page.getByRole("checkbox", { name: "Smaller file" }).check();
  await expect(download).toHaveCount(0);
  expect(await page.evaluate((url) => fetch(url!).then(() => false, () => true), jpegUrl)).toBe(true);
  await create.click();
  const smallerJpeg = await page.evaluate(async (url) => {
    const blob = await (await fetch(url!)).blob();
    const bitmap = await createImageBitmap(blob);
    const result = { type: blob.type, width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return result;
  }, await download.getAttribute("href"));
  expect(smallerJpeg).toEqual({ type: "image/jpeg", width: 933, height: 1100 });
});

test("camera countdown, cancel, capture, and navigation stop tracks without requesting audio", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const probes = { tracks: [] as MediaStreamTrack[], audio: [] as unknown[] };
    Object.assign(window, { probes });
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      probes.audio.push(constraints?.audio);
      const stream = await original(constraints);
      probes.tracks.push(...stream.getTracks());
      return stream;
    };
  });
  await page.goto("/booth/?frame=instant-classic");
  await page.getByRole("button", { name: "Open camera" }).click();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByRole("status", { name: "3 seconds to photo" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel countdown" }).click();
  await expect(page.getByRole("button", { name: "Photo 1, empty" })).toBeVisible();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByText("Photo 1 captured.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Photo 1, filled" })).toBeVisible();
  await page.getByRole("button", { name: "Open camera" }).click();
  await expect(page.getByRole("button", { name: "Retake photo" })).toBeEnabled();
  await page.getByRole("link", { name: "Frames", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Photo booth frames" })).toBeVisible();
  const stopped = await page.evaluate(() => {
    const { probes } = window as Window & { probes?: { tracks: MediaStreamTrack[]; audio: unknown[] } };
    return probes && { states: probes.tracks.map((track) => track.readyState), audio: probes.audio };
  });
  expect(stopped).toEqual({ states: ["ended", "ended"], audio: [false, false] });
});

test("cancelling before a pending camera grant stops the late stream", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  await page.addInitScript(() => {
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    const probe = { ready: false, tracks: [] as MediaStreamTrack[], release: () => {} };
    Object.assign(window, { probe });
    navigator.mediaDevices.getUserMedia = (constraints) => new Promise((resolve, reject) => {
      probe.release = () => { void original(constraints).then((stream) => {
        probe.tracks = stream.getTracks();
        resolve(stream);
      }, reject); };
      probe.ready = true;
    });
  });
  await page.goto("/booth/");
  await page.getByRole("button", { name: "Open camera" }).click();
  await page.waitForFunction(() => (window as Window & { probe?: { ready: boolean } }).probe?.ready);
  await page.getByRole("button", { name: "Close camera" }).click();
  await page.evaluate(() => (window as Window & { probe?: { release: () => void } }).probe?.release());
  await page.waitForFunction(() => (window as Window & { probe?: { tracks: MediaStreamTrack[] } }).probe?.tracks[0]?.readyState === "ended");
  await expect(page.getByRole("button", { name: "Open camera" })).toBeEnabled();
});

test("demo QR resolves to the themed booth and an unknown slug gives a public path", async ({ page }) => {
  await page.goto("/demo-qr/");
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  await page.getByRole("link", { name: "Open demo booth" }).click();
  await expect(page.getByRole("heading", { name: "PoseStrip Demo Event" })).toBeVisible();
  await frameTrigger(page).click();
  await expect(page.getByRole("dialog").locator("[data-frame]")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(page.getByText("Share optional event statistics")).toHaveCount(0);
  await page.goto("/booth/?slug=missing");
  await expect(page.getByRole("heading", { name: "Event booth unavailable" })).toBeVisible();
  await page.getByRole("link", { name: "Open public booth" }).click();
  await expect(page.getByRole("heading", { name: "Photo booth", exact: true })).toBeVisible();
});

test("clears exported object URLs across 20 local resets and back/forward cache navigation", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/booth/?frame=instant-classic");
  const photo = await syntheticPhoto(page);
  for (let i = 0; i < 20; i++) {
    await page.locator('input[type="file"][multiple]').setInputFiles(photo);
    await page.getByRole("button", { name: "Create photo strip" }).click();
    const url = await page.getByRole("link", { name: "Download photo strip" }).getAttribute("href");
    if (i === 19) await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: true })));
    else await page.getByRole("button", { name: "Start over" }).click();
    await expect(page.getByRole("button", { name: "Photo 1, empty" })).toBeVisible();
    expect(await page.evaluate((url) => fetch(url!).then(() => false, () => true), url)).toBe(true);
  }
});

test("normalizes a rotated JPEG exactly once and preserves other slots during replacement", async ({ page }) => {
  await page.goto("/booth/?frame=cherry-pop");
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 60;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#ff0000";
    context.fillRect(0, 0, 60, 60);
    context.fillStyle = "#0000ff";
    context.fillRect(60, 0, 60, 60);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const original = Buffer.from(base64, "base64");
  // EXIF orientation 6 rotates the two horizontal color bands into vertical order.
  const exif = Buffer.from("ffe100224578696600004d4d002a00000008000101120003000000010006000000000000", "hex");
  const photo = { name: "orientation-6.jpg", mimeType: "image/jpeg", buffer: Buffer.concat([original.subarray(0, 2), exif, original.subarray(2)]) };
  const input = page.locator('input[type="file"][multiple]');
  await input.setInputFiles([photo, photo, photo]);
  await expect(page.getByText("3 photos added.")).toBeVisible();
  await page.getByRole("button", { name: "Photo 2, filled" }).click();
  await input.setInputFiles(await syntheticPhoto(page));
  await expect(page.getByRole("button", { name: "Photo 1, filled" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Photo 3, filled" })).toBeVisible();
  await page.getByRole("button", { name: "Create photo strip" }).click();
  const link = page.getByRole("link", { name: "Download photo strip" });
  await expect(link).toBeVisible();
  const colors = await page.evaluate(async (url) => {
    const bitmap = await createImageBitmap(await (await fetch(url!)).blob());
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    return [[500, 250], [500, 715], [250, 1200], [760, 1200], [500, 1750], [500, 2180]]
      .map(([x, y]) => { const [r, , b] = context.getImageData(x, y, 1, 1).data; return r > b ? "red" : "blue"; });
  }, await link.getAttribute("href"));
  expect(colors).toEqual(["red", "blue", "red", "blue", "red", "blue"]);
});

test("switching frames keeps photos, including ones a smaller layout hides", async ({ page }) => {
  await page.goto("/booth/?frame=after-hours");
  const photo = await syntheticPhoto(page);
  await page.locator('input[type="file"][multiple]').setInputFiles(photo);
  await expect(page.getByText("1 photo added.")).toBeVisible();
  await page.locator('input[type="file"][multiple]').setInputFiles(photo);
  await expect(page.getByRole("button", { name: "Photo 2, filled" })).toBeVisible();
  await chooseFrame(page, "Instant Classic");
  await expect(page.getByRole("button", { name: "Photo 1, filled" })).toBeVisible();
  await expect(page.getByText("1 more photo is kept.")).toBeVisible();
  await page.getByRole("button", { name: "Create photo strip" }).click();
  await expect(page.getByRole("link", { name: "Download photo strip" })).toBeVisible();
  await chooseFrame(page, "Cherry Pop");
  await expect(page.getByRole("link", { name: "Download photo strip" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Photo 2, filled" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Photo 3, empty" })).toBeVisible();
});

test("mouse wheel and two-finger pinch zoom the editor preview", async ({ page, context }) => {
  await page.goto("/booth/?frame=instant-classic");
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await page.getByRole("button", { name: "Edit photo 1" }).click();
  const zoom = page.getByRole("slider", { name: "Zoom" });
  const preview = page.getByRole("img", { name: /Edited photo preview/ });
  await preview.hover();
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => Number(await zoom.inputValue())).toBeGreaterThan(1.2);
  await zoom.fill("1");

  const box = (await preview.boundingBox())!;
  const y = box.y + box.height / 2;
  const middle = box.x + box.width / 2;
  const fingers = (spread: number) => [{ x: middle - spread, y, id: 1 }, { x: middle + spread, y, id: 2 }];
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(20) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(40) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => Number(await zoom.inputValue())).toBeGreaterThan(1.5);
});

test("the editor closes with X and an outside click after capturing and uploading", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  await page.goto("/booth/?frame=cherry-pop");
  await page.getByRole("button", { name: "Open camera" }).click();
  await page.getByRole("button", { name: "Timer off" }).click();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByText("Photo 1 captured.")).toBeVisible();
  const file = await syntheticPhoto(page);
  await page.locator('input[type="file"][multiple]').setInputFiles([file, file]);
  await expect(page.getByText("2 photos added.")).toBeVisible();

  const edit = page.getByRole("button", { name: "Edit photo 2" });
  const editor = page.getByRole("dialog", { name: "Edit photo 2" });
  await edit.click();
  await editor.getByRole("checkbox", { name: "Mirror photo" }).check();
  await editor.getByRole("button", { name: "Close editor" }).click();
  await expect(editor).toBeHidden();

  await edit.click();
  await expect(editor.getByRole("checkbox", { name: "Mirror photo" })).toBeChecked();
  await page.mouse.click(10, 100);
  await expect(editor).toBeHidden();
  await expect(page.getByRole("button", { name: "Create photo strip" })).toBeEnabled();
});

test("full screen strip stays open when Escape or an outside click closes the editor", async ({ page }) => {
  await page.goto("/booth/?frame=after-hours");
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await page.getByRole("button", { name: "Zoom: view strip full screen" }).click();
  const full = page.getByRole("dialog", { name: "Full screen strip" });
  const strip = full.getByRole("img", { name: /strip with/ });
  const before = (await strip.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.wheel(0, -600);
  await expect.poll(async () => (await strip.boundingBox())!.height).toBeGreaterThan(before.height * 1.5);
  const zoomed = (await strip.boundingBox())!.y;
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2 + 120, { steps: 6 });
  await page.mouse.up();
  expect((await strip.boundingBox())!.y).toBeGreaterThan(zoomed);
  const editor = page.getByRole("dialog", { name: "Edit photo 1" });
  // A drag that starts on a photo must not open the editor.
  await expect(editor.getByRole("checkbox", { name: "Mirror photo" })).toHaveCount(0);
  await full.getByRole("button", { name: "Edit photo 1" }).click();
  await editor.getByRole("checkbox", { name: "Mirror photo" }).check();
  // The page behind a popup must not scroll.
  expect(await page.evaluate(() => getComputedStyle(document.body).overflowY)).toBe("hidden");
  await page.keyboard.press("Escape");
  await expect(editor.getByRole("checkbox", { name: "Mirror photo" })).toHaveCount(0);
  await expect(full).toBeVisible();
  await full.getByRole("button", { name: "Edit photo 1" }).click();
  await expect(editor.getByRole("checkbox", { name: "Mirror photo" })).toBeChecked();
  await page.mouse.click(10, 100);
  await expect(editor).toBeHidden();
  await expect(full).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(full).toHaveCount(0);
  // Closing the popups must give scrolling back.
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(0);
});

test("share hands the finished strip to the system share sheet", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async (data) => { Object.assign(window, { shared: data?.files?.map((file) => file.name) }); };
  });
  await page.goto("/booth/?frame=instant-classic");
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await page.getByRole("button", { name: "Create photo strip" }).click();
  await page.getByRole("button", { name: "Share to Instagram & more" }).click();
  await expect.poll(() => page.evaluate(() => (window as Window & { shared?: string[] }).shared)).toEqual(["posestrip-instant-classic.png"]);
});

test("IG Story export is 9:16 with a selectable background", async ({ page }) => {
  await page.goto("/booth/?frame=instant-classic");
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await choose(page, "Size", "IG Story 9:16");
  await expect(page.getByRole("img", { name: "Instagram Story preview" })).toBeVisible();
  await page.getByRole("button", { name: "Custom" }).click();
  await page.getByRole("button", { name: "Use color #111113" }).click();
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Create photo strip" }).click();
  const link = page.getByRole("link", { name: "Download photo strip" });
  await expect(link).toHaveAttribute("download", "posestrip-instant-classic-story.png");
  const result = await page.evaluate(async (url) => {
    const bitmap = await createImageBitmap(await (await fetch(url!)).blob());
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    ctx.drawImage(bitmap, 0, 0);
    return { width: bitmap.width, height: bitmap.height, corner: [...ctx.getImageData(0, 0, 1, 1).data] };
  }, await link.getAttribute("href"));
  expect(result).toEqual({ width: 1080, height: 1920, corner: [17, 17, 19, 255] });
});

test("IG Story accepts a custom color and a custom background image", async ({ page }) => {
  await page.goto("/booth/?frame=instant-classic");
  const photo = await syntheticPhoto(page);
  await page.locator('input[type="file"][multiple]').setInputFiles(photo);
  await choose(page, "Size", "IG Story 9:16");
  await page.getByRole("button", { name: "Custom" }).click();
  await page.getByLabel("Hex color").fill("#00ff00");
  const preview = page.getByRole("img", { name: "Instagram Story preview" });
  const corner = () => preview.evaluate((canvas: HTMLCanvasElement) => [...canvas.getContext("2d")!.getImageData(2, 2, 1, 1).data].join());
  await expect.poll(corner).toBe("0,255,0,255");
  // A gradient runs from color 1 in the top left to color 2 in the bottom right.
  await page.getByRole("button", { name: "Gradient", exact: true }).click();
  await page.getByRole("button", { name: "Color 2" }).click();
  await page.getByLabel("Hex color").fill("#0000ff");
  const far = () => preview.evaluate((canvas: HTMLCanvasElement) => [...canvas.getContext("2d")!.getImageData(canvas.width - 3, canvas.height - 3, 1, 1).data]);
  await expect.poll(async () => (await far())[2]).toBeGreaterThan(240);
  expect((await corner()).split(",").map(Number)[1]).toBeGreaterThan(240);
  await page.getByRole("button", { name: "Solid" }).click();
  await expect.poll(corner).toBe("0,255,0,255");
  await page.getByLabel("Background image file").setInputFiles(photo);
  await expect.poll(corner).not.toBe("0,255,0,255");
  // Drag and scroll on the preview move and zoom the uploaded background.
  const box = (await preview.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + 20);
  await page.mouse.wheel(0, -300);
  const zoom = page.getByRole("slider", { name: "Zoom" });
  await expect.poll(async () => Number(await zoom.inputValue())).toBeGreaterThan(1.2);
  const pixels = () => preview.evaluate((canvas: HTMLCanvasElement) => canvas.toDataURL());
  const beforeDrag = await pixels();
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 60, box.y + 20, { steps: 5 });
  await page.mouse.up();
  await expect.poll(pixels).not.toBe(beforeDrag);
  await page.getByRole("button", { name: "Remove image" }).click();
  await expect.poll(corner).toBe("0,255,0,255");
});

test("the timer can be changed and drives the countdown", async ({ page, context }) => {
  await context.grantPermissions(["camera"]);
  await page.goto("/booth/?frame=after-hours");
  await page.getByRole("button", { name: "Timer 5 seconds" }).click();
  await expect(page.getByRole("button", { name: "Timer 5 seconds" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Open camera" }).click();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByRole("status", { name: "5 seconds to photo" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel countdown" }).click();
  await page.getByRole("button", { name: "Timer off" }).click();
  await page.getByRole("button", { name: "Take photo" }).click();
  await expect(page.getByText("Photo 1 captured.")).toBeVisible({ timeout: 2000 });
});

test("the photo editor can be dragged and resized", async ({ page }) => {
  await page.goto("/booth/");
  await page.locator('input[type="file"][multiple]').setInputFiles(await syntheticPhoto(page));
  await page.getByRole("button", { name: "Edit photo 1" }).click();
  const panel = page.getByRole("dialog", { name: "Edit photo 1" });
  const preview = panel.getByRole("img", { name: /Edited photo preview/ });
  const drag = async (target: typeof panel, dx: number, dy: number) => {
    const box = (await target.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy, { steps: 5 });
    await page.mouse.up();
  };
  await expect(preview).toBeVisible();
  await page.waitForTimeout(300);
  const before = (await panel.boundingBox())!;
  await drag(panel.getByRole("heading", { name: "Edit photo 1" }), -200, -60);
  const moved = (await panel.boundingBox())!;
  expect(moved.x).toBeCloseTo(before.x - 200, 0);
  const small = (await preview.boundingBox())!.width;
  await drag(panel.getByRole("button", { name: "Resize editor" }), -160, 0);
  expect((await panel.boundingBox())!.width).toBeCloseTo(moved.width + 160, 0);
  expect((await preview.boundingBox())!.width).toBeGreaterThan(small + 100);
});

test("the frame dialog is searchable by keyboard and fills the screen on a phone", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (message) => { if (/Content Security Policy/i.test(message.text())) problems.push(message.text()); });
  await page.setViewportSize({ width: 390, height: 740 });
  await page.goto("/booth/?frame=instant-classic");
  const trigger = frameTrigger(page);
  await trigger.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Choose your frame" });
  await expect.poll(() => dialog.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 740 }); // after the zoom-in
  const search = page.getByRole("searchbox", { name: "Search frames" });
  await expect(search).toBeFocused();
  await search.fill("no such frame");
  await expect(page.getByText("No frame matches that search.")).toBeVisible();
  const cards = dialog.locator("[data-frame]");
  await search.fill("cherry");
  await expect(cards).toHaveCount(1);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveAttribute("data-value", "cherry-pop");
  await expect(trigger).toBeFocused();
  await trigger.click();
  // Opens on the collection of the current frame, with that frame in view.
  const collections = dialog.getByRole("group", { name: "Collections" });
  await expect(collections.getByRole("button", { name: "Originals" })).toHaveAttribute("aria-pressed", "true");
  const current = dialog.getByRole("button", { name: /^Cherry Pop / });
  await expect(current).toHaveAttribute("aria-current", "true");
  await expect(current).toBeInViewport();
  await collections.getByRole("button", { name: "F1" }).focus();
  await page.keyboard.press("Enter");
  const tops = () => cards.evaluateAll((items) => items.slice(0, 4).map((item) => (item as HTMLElement).offsetTop));
  await expect.poll(async () => { const [a, b, c] = await tops(); return a === b && c > a; }).toBe(true);
  // Arrow keys follow the two columns.
  await cards.nth(0).focus();
  for (const [key, index] of [["ArrowRight", 1], ["ArrowDown", 3], ["ArrowLeft", 2], ["ArrowUp", 0]] as const) {
    await page.keyboard.press(key);
    await expect(cards.nth(index)).toBeFocused();
  }
  await dialog.getByRole("button", { name: "Close frame list" }).click();
  await expect(dialog).toBeHidden();
  expect(problems).toEqual([]);
});

test("on a desktop the frame dialog has four columns and the page scrolls with a select open", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/booth/?frame=instant-classic");
  await frameTrigger(page).click();
  const cards = page.getByRole("dialog").locator("[data-frame]");
  await page.getByRole("dialog").getByRole("button", { name: "All", exact: true }).click();
  await expect.poll(() => cards.evaluateAll((items) => new Set(items.slice(0, 4).map((item) => (item as HTMLElement).offsetTop)).size)).toBe(1);
  await cards.first().hover();
  await page.mouse.wheel(0, 600);
  await expect.poll(() => cards.first().evaluate((card) => card.closest(".overflow-y-auto")!.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("combobox", { name: "Size", exact: true }).click();
  await expect(page.getByRole("listbox")).toBeVisible();
  const before = await page.evaluate(() => window.scrollY);
  await page.mouse.move(100, 300);
  await page.mouse.wheel(0, 200);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before);
  await expect(page.getByRole("listbox")).toBeVisible();
});

test("a tap opens the frame dialog without focusing the search box", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto("/booth/?frame=instant-classic");
  await frameTrigger(page).tap();
  const dialog = page.getByRole("dialog", { name: "Choose your frame" });
  await expect(dialog).toBeFocused(); // a focused search box would raise the keyboard
  await dialog.getByRole("button", { name: /^Night Market / }).tap();
  await expect(frameTrigger(page)).toHaveAttribute("data-value", "night-market");
  await context.close();
});
