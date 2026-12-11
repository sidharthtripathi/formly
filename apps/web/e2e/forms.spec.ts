import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const password = "test-password-formly";

async function signIn(page: Page, callback?: string) {
  const email = `formly-${randomUUID()}@example.test`;
  const signup = await page.request.post("/api/auth/signup", { data: { email, password } });
  expect(signup.status()).toBe(201);
  const { data: user } = await signup.json();
  await page.goto(callback ? `/login?callbackUrl=${encodeURIComponent(callback)}` : "/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in with Email" }).click();
  await expect(page).toHaveURL((url) => url.pathname === (callback ?? "/"));
  return user as { id: string };
}

test("builds, publishes, submits and exports a conditional form", async ({ page, browser, baseURL }) => {
  await page.goto("/signup");
  await page.getByLabel("Name", { exact: true }).fill("Formly Test");
  await page.getByLabel("Email", { exact: true }).fill(`formly-${randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel("Confirm Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create Account" }).click();
  await expect(page).toHaveURL((url) => url.pathname === "/");
  const workspaces = await page.request.get("/api/workspaces");
  expect(workspaces.status()).toBe(200);
  expect((await workspaces.json()).data).toEqual([expect.objectContaining({ role: "OWNER" })]);

  await page.getByRole("button", { name: "New form", exact: true }).click();
  await page.getByRole("button", { name: "Blank form" }).click();
  await expect(page).toHaveURL(/\/builder\/(?!new)[a-z0-9]+$/);
  const formId = page.url().split("/").at(-1)!;
  const title = `RSVP ${randomUUID().slice(0, 8)}`;
  const slug = title.toLowerCase().replace(" ", "-");
  await expect(page.getByRole("complementary", { name: "Field settings" })).toHaveCount(0);

  await page.getByRole("textbox", { name: "Form title" }).fill(title);
  await page.getByRole("button", { name: "Add Field" }).click();
  await page.getByRole("button", { name: "Yes/No", exact: true }).click();
  await page.getByLabel("Label", { exact: true }).fill("Are you attending?");
  await page.getByLabel("Required", { exact: true }).check();

  await page.getByRole("button", { name: "Add Page", exact: true }).click();
  await page.getByRole("button", { name: "Add Field" }).click();
  await page.getByRole("button", { name: "Short Text", exact: true }).click();
  await page.getByLabel("Label", { exact: true }).fill("Dietary needs");
  await page.getByLabel("Required", { exact: true }).check();
  await page.getByRole("button", { name: "Add Rule" }).click();
  await page.getByRole("button", { name: "Add Condition" }).click();
  await page.getByLabel("Condition value").fill("true");

  await expect.poll(async () => {
    const response = await page.request.get(`/api/forms/${formId}`);
    const { data } = await response.json();
    return data?.schema?.fields[1]?.conditions?.[0]?.value;
  }).toBe("true");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Form title" })).toHaveValue(title);
  await page.getByRole("button", { name: "Page 2", exact: true }).click();
  await expect(page.getByText("Dietary needs", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /Anyone with the link \(Anonymous\)/ }).check();
  await dialog.getByLabel("Public URL").fill(slug);
  const publishResponse = page.waitForResponse((response) => response.url().endsWith("/publish") && response.request().method() === "POST");
  await dialog.getByRole("button", { name: "Publish", exact: true }).click();
  const publishedResult = await publishResponse;
  expect(publishedResult.status(), await publishedResult.text()).toBe(200);
  await expect(dialog.getByRole("link", { name: "Open published form" })).toHaveAttribute("href", `${baseURL}/f/${slug}`);
  await dialog.getByRole("button", { name: "Close", exact: true }).first().click();

  const respondent = await browser.newPage({ baseURL });
  await respondent.goto(`/f/${slug}`);
  await expect(respondent.getByRole("heading", { name: title })).toBeVisible();
  await respondent.getByText("No", { exact: true }).click();
  await expect(respondent.getByRole("radio", { name: "No", exact: true })).toBeChecked();
  await respondent.getByRole("button", { name: "Next", exact: true }).click();
  await expect(respondent.getByText("Dietary needs", { exact: true })).toHaveCount(0);
  await respondent.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(respondent.getByText("Thank you for your response!", { exact: true })).toBeVisible();

  const published = await respondent.request.get(`/api/forms/public/${slug}`);
  const { data } = await published.json();
  const attending = data.schema.fields[0].id;
  const badAnswer = await respondent.request.post(`/api/forms/${formId}/responses`, {
    data: { answers: { [attending]: { invalid: true } } },
  });
  expect(badAnswer.status()).toBe(400);
  const repeat = await respondent.request.post(`/api/forms/${formId}/responses`, {
    data: { answers: { [attending]: false } },
  });
  expect(repeat.status()).toBe(409);
  await respondent.close();

  await page.goto(`/forms/${formId}/responses`);
  await expect(page.getByRole("cell", { name: "false", exact: true })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  expect(await readFile((await (await download).path())!, "utf8")).toContain("Are you attending?,Dietary needs");
});

test("opens field settings, preview and publishing without overflow on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await page.getByRole("button", { name: "New form", exact: true }).click();
  await page.getByRole("button", { name: /Generate with AI/ }).click();
  await expect(page.getByText("AI generation requires Formly Pro.")).toBeVisible();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Use a template" }).click();
  await page.getByRole("button", { name: "Event Registration" }).click();

  await expect(page.getByRole("textbox", { name: "Form title" })).toHaveValue("Event Registration");
  const fitsViewport = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await fitsViewport()).toBe(true);
  await page.getByRole("button", { name: /Attendee name/ }).click();
  const settings = page.getByRole("dialog", { name: "Field settings" });
  await expect(settings.getByLabel("Label", { exact: true })).toHaveValue("Attendee name");
  await settings.getByRole("button", { name: "Close field settings" }).click();
  await expect(settings).toHaveCount(0);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Event Registration" });
  await expect(preview.getByRole("textbox", { name: "Attendee name" })).toBeVisible();
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Publish Form" })).toBeVisible();
  expect(await fitsViewport()).toBe(true);
});

test("protected forms return respondents to the form after sign-in", async ({ page, browser, baseURL }) => {
  await signIn(page);
  const slug = `members-${randomUUID()}`;
  const created = await page.request.post("/api/forms", { data: {
    title: "Members only",
    schema: { title: "Members only", pages: [{ id: "p", index: 0 }], fields: [
      { id: "message", type: "short_text", label: "Message", required: true, order: 0, pageIndex: 0 },
    ] },
  } });
  expect(created.status()).toBe(201);
  const { data: form } = await created.json();
  const publish = await page.request.post(`/api/forms/${form.id}/publish`, {
    data: { slug, accessMode: "AUTHENTICATED", allowMultiple: false },
  });
  expect(publish.status()).toBe(200);
  const respondent = await browser.newPage({ baseURL });
  await respondent.goto(`/f/${slug}`);
  await expect(respondent).toHaveURL(/\/login\?callbackUrl=/);
  const submit = () => respondent.request.post(`/api/forms/${form.id}/responses`, {
    data: { answers: { message: "Hello" } },
  });
  expect((await submit()).status()).toBe(401);
  expect((await respondent.request.get(`/api/forms/public/${slug}`)).status()).toBe(401);
  await signIn(respondent, `/f/${slug}`);
  await expect(respondent.getByRole("heading", { name: "Members only" })).toBeVisible();
  const responses = await Promise.all([submit(), submit()]);
  expect(responses.map((response) => response.status()).sort()).toEqual([201, 409]);
  await respondent.close();
});

test("AI creates a valid draft and preserves field IDs during an edit", async ({ page }) => {
  test.skip(process.env.FORMLY_TEST_MANAGED_SERVER !== "1", "Run with the isolated provider fixture.");
  const user = await signIn(page);
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    await prisma.user.update({ where: { id: user.id }, data: { plan: "PRO" } });
  } finally {
    await prisma.$disconnect();
  }
  await page.reload();
  await page.getByRole("button", { name: "New form", exact: true }).click();
  await page.getByRole("button", { name: "Generate with AI" }).click();
  await page.getByLabel("Describe your form").fill("FORM_TEST_GENERATE");
  await page.getByRole("button", { name: "Generate form", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Form title" })).toHaveValue("AI event form");
  const formId = page.url().split("/").at(-1)!;
  let fields: Array<{ id: string; label: string }> = [];
  await expect.poll(async () => {
    const response = await page.request.get(`/api/forms/${formId}`);
    const { data } = await response.json();
    fields = data?.schema?.fields ?? [];
    return fields.length;
  }).toBe(2);
  const saved = await (await page.request.get(`/api/forms/${formId}`)).json();
  const edit = await page.request.post("/api/ai/modify", { data: {
    prompt: "FORM_TEST_EDIT",
    currentSchema: saved.data.schema,
    selectedFieldIds: [fields[0].id],
  } });
  const result = await edit.json();
  expect(edit.status(), JSON.stringify(result)).toBe(200);
  expect(result.data.fields.map(({ id }: { id: string }) => id)).toEqual(fields.map(({ id }) => id));
  expect(result.data.fields[0].label).toBe("Email for updates");
  expect(result.data.fields[1].label).toBe("Notes");
  const invalid = await page.request.post("/api/ai/generate", { data: { prompt: "FORM_TEST_INVALID" } });
  expect(invalid.status()).toBe(502);
});

test("only form collaborators can download a submitted attachment", async ({ page, browser, baseURL }) => {
  await signIn(page);
  const slug = `attachments-${randomUUID()}`;
  const created = await page.request.post("/api/forms", { data: {
    title: "Upload an attachment",
    schema: { title: "Upload an attachment", pages: [{ id: "p", index: 0 }], fields: [
      { id: "attachment", type: "file_upload", label: "Attachment", required: true, order: 0, pageIndex: 0 },
    ] },
  } });
  expect(created.status()).toBe(201);
  const { data: form } = await created.json();
  expect((await page.request.post(`/api/forms/${form.id}/publish`, {
    data: { slug, accessMode: "ANONYMOUS" },
  })).status()).toBe(200);

  const respondent = await browser.newPage({ baseURL });
  await respondent.goto(`/f/${slug}`);
  await respondent.locator('input[type="file"]').setInputFiles({
    name: "attachment.txt", mimeType: "text/plain", buffer: Buffer.from("Test attachment"),
  });
  await respondent.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(respondent.getByText("Thank you!", { exact: true })).toBeVisible();
  const { data: [response] } = await (await page.request.get(`/api/forms/${form.id}/responses`)).json();
  expect(response.attachments).toHaveLength(1);
  const filePath = `/api/uploads/${response.attachments[0].id}`;
  expect((await respondent.request.get(filePath)).status()).toBe(401);
  const downloaded = await page.request.get(filePath);
  expect(downloaded.status()).toBe(200);
  expect(await downloaded.text()).toBe("Test attachment");

  await signIn(respondent);
  expect((await respondent.request.get(filePath)).status()).toBe(404);
  await respondent.close();
});

test("scheduled and closed forms refuse responses", async ({ page, browser, baseURL }) => {
  await signIn(page);
  const slug = `scheduled-${randomUUID()}`;
  const schema = {
    title: "Scheduled signup",
    pages: [{ id: "first", index: 0 }],
    fields: [{ id: "name", type: "short_text", label: "Name", required: true, pageIndex: 0, order: 0 }],
    settings: { opensAt: new Date(Date.now() + 3600000).toISOString() },
  };
  const create = await page.request.post("/api/forms", { data: { title: schema.title, schema } });
  expect(create.status()).toBe(201);
  const { data: form } = await create.json();
  expect((await page.request.post(`/api/forms/${form.id}/publish`, { data: { slug, accessMode: "ANONYMOUS" } })).status()).toBe(200);

  const respondent = await browser.newPage({ baseURL });
  await respondent.goto(`/f/${slug}`);
  await expect(respondent.getByRole("heading", { name: "Form Opens Soon" })).toBeVisible();
  const submit = () => respondent.request.post(`/api/forms/${form.id}/responses`, { data: { answers: { name: "Avery" } } });
  expect((await submit()).status()).toBe(409);
  expect((await page.request.patch(`/api/forms/${form.id}`, { data: { status: "closed" } })).status()).toBe(200);
  await respondent.reload();
  await expect(respondent.getByRole("heading", { name: "Form Closed" })).toBeVisible();
  expect((await submit()).status()).toBe(404);
  await respondent.close();
});

test("analysis authorizes access and calculates real response counts", async ({ page }) => {
  test.skip(process.env.FORMLY_TEST_MANAGED_SERVER !== "1", "Run with the isolated provider fixture.");
  const user = await signIn(page);
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient();
  try {
    const form = await prisma.form.create({
      data: {
        ownerId: user.id, title: "Analysis form", schema: { fields: [] },
        responses: { create: [{ answers: {} }, { answers: {} }] },
      },
    });
    const analyze = () => page.request.post(`/api/forms/${form.id}/analysis`, {
      data: { question: "FORM_TEST_COUNT" },
    });
    expect((await analyze()).status()).toBe(403);
    await prisma.user.update({ where: { id: user.id }, data: { plan: "PRO" } });
    const result = await analyze();
    const body = await result.json();
    expect(result.status(), JSON.stringify(body)).toBe(200);
    expect(body.data.text).toBe("2 responses.");
  } finally {
    await prisma.$disconnect();
  }
});
