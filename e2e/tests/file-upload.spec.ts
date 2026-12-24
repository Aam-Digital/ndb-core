import { argosScreenshot, expect, loadApp, test } from "#e2e/fixtures.js";
import { generateUsers } from "#src/app/core/user/demo-user-generator.service.js";
import { generateChild } from "#src/app/child-dev-project/children/demo-data-generators/demo-child-generator.service.js";

const CHILD_NAME = "<FILE UPLOAD CHILD>";

// Minimal valid 1x1 PNG (transparent pixel).
const TINY_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63000100000005000100" +
    "0d0a2db40000000049454e44ae426082",
  "hex",
);

test("Upload a photo to a Child entity via the photo field", async ({
  page,
}) => {
  const users = generateUsers();
  const child = generateChild({ name: CHILD_NAME });

  await loadApp(page, [...users, child]);

  const photoInput = page
    .locator("#entity-field__photo input[type='file']")
    .first();
  const photo = page.locator("#entity-field__photo img").first();

  await test.step("upload a photo and save", uploadPhoto);
  await test.step(
    "cancelling a newly chosen photo with the same file name keeps the stored one",
    cancelPhotoWithSameName,
  );

  async function uploadPhoto() {
    await openChild();

    // The Child details page renders in view mode. Enter edit mode so the
    // photo controls become enabled.
    await page.getByRole("button", { name: "Edit" }).click();

    // The photo edit component contains a hidden <input type="file"> —
    // Playwright can drive it directly with setInputFiles.
    await photoInput.setInputFiles({
      name: "tiny.png",
      mimeType: "image/png",
      buffer: TINY_PNG,
    });

    await argosScreenshot(page, "child-after-photo-upload");

    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: "Edit" })).toBeVisible();

    // After save, the photo container shows an <img> with a non-empty src.
    await expect(photo).toBeVisible();
    await expect(photo).toHaveAttribute("src", /.+/);
  }

  async function cancelPhotoWithSameName() {
    // a different image (3x2 instead of 1x1) under the same file name, as iOS names every photo "image.jpg"
    const otherPng = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = 3;
      canvas.height = 2;
      return canvas.toDataURL("image/png").split(",")[1];
    });

    await page.getByRole("button", { name: "Edit" }).click();
    await photoInput.setInputFiles({
      name: "tiny.png",
      mimeType: "image/png",
      buffer: Buffer.from(otherPng, "base64"),
    });
    await expect(photo).toHaveJSProperty("naturalWidth", 3);
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByRole("button", { name: "Edit" })).toBeVisible();

    // open the record again so that the photo is loaded from the stored file
    await openChild();
    await expect(photo).toHaveJSProperty("naturalWidth", 1);
  }

  async function openChild() {
    await page.getByRole("navigation").getByText("Children").click();
    await page.getByRole("cell", { name: CHILD_NAME }).click();
  }
});
