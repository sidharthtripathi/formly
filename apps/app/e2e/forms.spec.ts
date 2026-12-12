import { createHash, randomUUID } from "node:crypto";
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

test("requires login to open the product app and read marketplace listings", async ({ request }) => {
  const app = await request.get("/builder/new?template=contact", { maxRedirects: 0 });
  expect(app.status()).toBe(307);
  const login = new URL(app.headers().location, app.url());
  expect(login.pathname).toBe("/login");
  expect(login.searchParams.get("callbackUrl")).toBe("/builder/new?template=contact");

  const marketplace = await request.get("/api/marketplace");
  expect(marketplace.status()).toBe(401);
  expect((await request.get("/login")).status()).toBe(200);
});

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
  await page.getByRole("textbox", { name: "Question title" }).last().fill("Are you attending?");
  await page.getByLabel("Required", { exact: true }).check();

  await page.getByRole("button", { name: "Add Page", exact: true }).click();
  await page.getByRole("button", { name: "Add Field" }).click();
  await page.getByRole("button", { name: "Text", exact: true }).click();
  await page.getByRole("textbox", { name: "Question title" }).last().fill("Dietary needs");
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
  await expect(page.getByRole("article", { name: "Dietary needs" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Question title" })).toHaveCount(0);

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

  const addField = page.getByRole("button", { name: "Add Field" });
  await addField.click();
  const picker = page.getByRole("dialog", { name: "Choose a field" });
  const search = picker.getByRole("searchbox", { name: "Search field types" });
  await expect(search).toBeFocused();
  await search.fill("multiple choice");
  await expect(picker.getByRole("button", { name: "Address", exact: true })).toHaveCount(0);
  await search.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(addField).toBeFocused();
  await addField.click();
  await search.fill("multiple choice");
  await search.press("Enter");

  const question = page.getByRole("article", { name: "Multiple Choice" });
  const questionTitle = question.getByRole("textbox", { name: "Question title" });
  await expect(questionTitle).toBeFocused();
  await questionTitle.fill("Preferred sessions");
  const addedQuestion = page.getByRole("article", { name: "Preferred sessions" });
  await addedQuestion.getByRole("button", { name: "Add Option" }).click();
  await addedQuestion.getByRole("textbox", { name: "Option 1" }).fill("Morning");
  await addedQuestion.getByRole("button", { name: "Settings for Preferred sessions" }).click();
  const settings = page.getByRole("dialog", { name: "Field settings" });
  await expect(settings.getByLabel("Field type")).toHaveValue("multiple_choice");
  await settings.getByLabel("Required", { exact: true }).check();
  await settings.getByRole("button", { name: "Close field settings" }).click();
  await expect(settings).toHaveCount(0);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("dialog", { name: "Event Registration" });
  await expect(preview.getByRole("textbox", { name: "Attendee name" })).toBeVisible();
  await expect(preview.getByRole("checkbox", { name: "Morning" })).toBeVisible();
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Publish Form" })).toBeVisible();
  expect(await fitsViewport()).toBe(true);
});

test("offers location and address and saves the respondent’s adjusted map pin", async ({ page, browser, baseURL }) => {
  await signIn(page);
  await page.getByRole("button", { name: "New form", exact: true }).click();
  await page.getByRole("button", { name: "Blank form" }).click();
  await expect(page).toHaveURL(/\/builder\/(?!new)[a-z0-9]+$/);
  const formId = page.url().split("/").at(-1)!;
  await page.getByRole("button", { name: "Add Field" }).click();
  const picker = page.getByRole("complementary", { name: "Choose a field" });
  const places = picker.locator("section").filter({ has: page.getByRole("heading", { name: "Address & Location", exact: true }) });
  await expect(places.getByRole("button")).toHaveText(["Address", "Location"]);
  await expect(picker.getByRole("heading", { name: "Layout", exact: true })).toHaveCount(0);
  await expect(picker.getByRole("button", { name: "Ranking", exact: true })).toHaveCount(0);
  await picker.getByRole("searchbox", { name: "Search field types" }).fill("location");
  await expect(places.getByRole("button")).toHaveText(["Location"]);
  await picker.getByRole("button", { name: "Location", exact: true }).click();
  await expect(page.getByLabel("Field type")).toHaveValue("location");
  await page.getByLabel("Required", { exact: true }).check();

  const slug = `location-${randomUUID()}`;
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  const publish = page.getByRole("dialog", { name: "Publish Form" });
  await publish.getByRole("radio", { name: /Anyone with the link \(Anonymous\)/ }).check();
  await publish.getByLabel("Public URL").fill(slug);
  await publish.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(publish.getByRole("link", { name: "Open published form" })).toBeVisible();

  const respondent = await browser.newPage({
    baseURL,
    geolocation: { latitude: 12.9716, longitude: 77.5946 },
    permissions: ["geolocation"],
  });
  await respondent.route("https://tile.openstreetmap.org/**", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>',
  }));
  try {
    await respondent.goto(`/f/${slug}`);
    const map = respondent.getByRole("region", { name: "Location map" });
    await expect(map).toBeVisible();
    const pin = map.getByTitle("Selected location");
    await expect(pin).toHaveCount(0);
    await respondent.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(respondent.getByText("Location is required")).toBeVisible();
    await respondent.getByRole("button", { name: "Use my location" }).click();
    const initialCoordinates = respondent.getByText("Latitude 12.971600, longitude 77.594600");
    await expect(initialCoordinates).toBeVisible();
    await expect(pin).toBeVisible();
    await expect.poll(() => pin.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
    await map.click({ position: { x: 160, y: 90 } });
    await expect(initialCoordinates).toHaveCount(0);
    const coordinates = respondent.getByText(/^Latitude /);
    const coordinatesBeforeDrag = await coordinates.textContent();
    await pin.hover();
    const pinBounds = (await pin.boundingBox())!;
    await respondent.mouse.down();
    await respondent.mouse.move(pinBounds.x + 45, pinBounds.y + 45, { steps: 5 });
    await respondent.mouse.up();
    await expect(coordinates).not.toHaveText(coordinatesBeforeDrag!);

    const { data } = await (await respondent.request.get(`/api/forms/public/${slug}`)).json();
    const fieldId = data.schema.fields[0].id;
    const invalid = await respondent.request.post(`/api/forms/${formId}/responses`, {
      data: { answers: { [fieldId]: { latitude: 91, longitude: 0 } } },
    });
    expect(invalid.status()).toBe(400);

    await respondent.getByRole("button", { name: "Submit", exact: true }).click();
    await expect(respondent.getByText("Thank you for your response!", { exact: true })).toBeVisible();
    await page.goto(`/forms/${formId}/responses`);
    await expect(page.getByRole("cell", { name: /"latitude":12\.\d+,"longitude":77\.\d+/ })).toBeVisible();
  } finally {
    await respondent.close();
  }
});

test("skips incomplete questions in preview and publishes them only after confirmation", async ({ page, browser, baseURL }) => {
  await signIn(page);
  await page.getByRole("button", { name: "New form", exact: true }).click();
  await page.getByRole("button", { name: "Blank form" }).click();
  await expect(page).toHaveURL(/\/builder\/(?!new)[a-z0-9]+$/);
  const formId = page.url().split("/").at(-1)!;
  const formUrl = `/api/forms/${formId}`;
  const names = ["Single Choice", "Multiple Choice", "Text", "Date", "Time", "Date & Time"];
  for (const name of names) {
    await page.getByRole("button", { name: "Add Field", exact: true }).click();
    await page.getByRole("complementary", { name: "Choose a field" }).getByRole("button", { name, exact: true }).click();
  }

  const settings = page.getByRole("complementary", { name: "Field settings" });
  await settings.getByRole("checkbox", { name: "Include end date and time" }).check();
  await page.getByRole("button", { name: "Edit Date", exact: true }).click();
  await settings.getByRole("checkbox", { name: "Include end date", exact: true }).check();
  await page.getByRole("button", { name: "Edit Time", exact: true }).click();
  await settings.getByRole("checkbox", { name: "Include end time", exact: true }).check();
  await page.getByRole("button", { name: "Edit Text", exact: true }).click();
  await settings.getByRole("checkbox", { name: "Long text" }).check();
  const textQuestion = page.getByRole("article", { name: "Text", exact: true });
  await expect(textQuestion.getByRole("textbox", { name: "Question description" })).toHaveCount(0);
  await settings.getByRole("checkbox", { name: "Show description" }).check();
  const blankDescriptionHeight = (await textQuestion.boundingBox())!.height;
  await page.getByRole("button", { name: "Edit Time", exact: true }).click();
  await expect(textQuestion.getByText("Add a question description", { exact: true })).toBeVisible();
  expect((await textQuestion.boundingBox())!.height).toBeCloseTo(blankDescriptionHeight, 0);
  await page.getByRole("button", { name: "Edit Text", exact: true }).click();
  await textQuestion.getByRole("textbox", { name: "Question description" }).fill("Share the details.");
  await page.getByRole("button", { name: "Edit Time", exact: true }).click();
  const textAnswer = 'textarea[aria-label="Text"]';
  await expect(textQuestion.getByRole("textbox", { name: "Question title" })).toHaveCount(0);
  const answerStyle = await textQuestion.locator(textAnswer).getAttribute("class");
  const before = await Promise.all([
    textQuestion.boundingBox(),
    textQuestion.getByText("Share the details.", { exact: true }).boundingBox(),
    textQuestion.locator(textAnswer).boundingBox(),
  ]);
  await page.getByRole("button", { name: "Edit Text", exact: true }).click();
  const questionTitle = textQuestion.getByRole("textbox", { name: "Question title" });
  await expect(questionTitle).toBeFocused();
  await expect(questionTitle).toHaveCSS("box-shadow", "none");
  await expect(questionTitle).toHaveCSS("outline-style", "none");
  const after = await Promise.all([
    textQuestion.boundingBox(),
    textQuestion.getByRole("textbox", { name: "Question description" }).boundingBox(),
    textQuestion.getByRole("textbox", { name: "Answer placeholder" }).boundingBox(),
  ]);
  expect(after[0]!.height).toBeCloseTo(before[0]!.height, 0);
  expect(after[1]!.y - after[0]!.y).toBeCloseTo(before[1]!.y - before[0]!.y, 0);
  expect(after[2]!.y - after[0]!.y).toBeCloseTo(before[2]!.y - before[0]!.y, 0);
  for (const name of ["Form title", "Form description"]) {
    const text = page.getByRole("textbox", { name, exact: true });
    await text.focus();
    await expect(text).toHaveCSS("box-shadow", "none");
    await expect(text).toHaveCSS("outline-style", "none");
  }
  await page.getByRole("button", { name: "AI Assist", exact: true }).click();
  await expect(page.getByRole("button", { name: /Stack editor panels|Place editor panels/ })).toHaveCount(0);
  await expect(page.locator(textAnswer)).toHaveAttribute("class", answerStyle!);
  await page.getByRole("button", { name: "Manual", exact: true }).click();

  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("dialog");
  for (const name of names.slice(0, 2)) await expect(preview.getByText(name, { exact: true })).toHaveCount(0);
  await expect(preview.locator(textAnswer)).toHaveAttribute("class", answerStyle!);
  await expect(preview.getByText("Share the details.")).toBeVisible();
  await expect(preview.getByLabel("Date end date", { exact: true })).toHaveAttribute("type", "date");
  await expect(preview.getByLabel("Time end time", { exact: true })).toHaveAttribute("type", "time");
  await expect(preview.getByLabel("Date & Time end date and time", { exact: true })).toHaveAttribute("type", "datetime-local");
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect.poll(async () => {
    const { data } = await (await page.request.get(formUrl)).json();
    return data.schema.fields.length;
  }).toBe(6);

  const slug = `choices-${randomUUID()}`;
  const blocked = await page.request.post(`${formUrl}/publish`, { data: { slug } });
  expect(blocked.status()).toBe(400);
  expect((await blocked.json()).error).toContain("Single Choice");
  await page.getByRole("button", { name: "Edit Date", exact: true }).click();
  const dateTitle = page.getByRole("textbox", { name: "Question title" });
  await dateTitle.fill("");
  await dateTitle.blur();
  await expect(dateTitle).toHaveValue("");
  await expect(dateTitle).toHaveAttribute("placeholder", "Question title");
  await expect.poll(async () => {
    const { data } = await (await page.request.get(formUrl)).json();
    return data.schema.fields[3].label;
  }).toBe("");
  await expect(page.getByText("Invalid form schema", { exact: true })).toHaveCount(0);
  await page.reload();
  const untitledQuestion = page.getByRole("article", { name: "Untitled question", exact: true });
  await expect(untitledQuestion.getByText("Question title", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(preview.locator('input[type="date"]')).toHaveCount(0);
  await expect(preview.getByText("Question title", { exact: true })).toHaveCount(0);
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  const publish = page.getByRole("dialog", { name: "Publish Form" });
  const warning = page.getByRole("dialog", { name: "Some questions will be hidden" });
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await publish.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(warning.getByRole("listitem")).toHaveText(["Single Choice · No options", "Multiple Choice · No options", "Untitled question · Missing title"]);
  await warning.getByRole("button", { name: "Fix questions" }).click();
  await expect(page.getByRole("article", { name: "Single Choice" }).getByRole("button", { name: "Add Option" })).toBeVisible();
  await expect(page.getByText("Add at least one option to this question.", { exact: true })).toHaveCount(0);

  await page.getByRole("button", { name: "Edit Multiple Choice", exact: true }).click();
  const multipleChoice = page.getByRole("article", { name: "Multiple Choice" });
  for (let index = 0; index < 2; index++) {
    await multipleChoice.getByRole("button", { name: "Add Option" }).click();
  }
  const editableHeight = (await multipleChoice.boundingBox())!.height;
  await page.getByRole("button", { name: "Edit Text", exact: true }).click();
  expect((await multipleChoice.boundingBox())!.height).toBeCloseTo(editableHeight, 0);
  await page.getByRole("button", { name: "Edit Multiple Choice", exact: true }).click();
  await settings.getByLabel("Show options as").selectOption("dropdown");
  await settings.getByLabel("Maximum selections").selectOption("1");
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await publish.getByLabel("Public URL").fill(slug);
  await publish.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(warning.getByRole("listitem")).toHaveText(["Single Choice · No options", "Untitled question · Missing title"]);
  const response = page.waitForResponse((result) => result.url().endsWith("/publish") && result.request().method() === "POST");
  await warning.getByRole("button", { name: "Publish anyway" }).click();
  const published = await response;
  expect(published.status()).toBe(200);
  const { data: { schema } } = await published.json();
  const [single, multiple, , untitled] = schema.fields;

  const respondent = await browser.newPage({ baseURL });
  try {
    await respondent.goto(`/f/${slug}`);
    const dropdown = respondent.getByRole("combobox");
    await dropdown.selectOption("option_1");
    await expect(dropdown).toBeDisabled();
    await expect(respondent.getByText("Single Choice", { exact: true })).toHaveCount(0);
    await expect(respondent.locator('input[type="date"]')).toHaveCount(0);

    const responsesUrl = `${formUrl}/responses`;
    const invalid = await respondent.request.post(responsesUrl, { data: { answers: { [multiple.id]: ["option_1", "option_2"] } } });
    expect(invalid.status()).toBe(400);
    const answers = { [multiple.id]: [multiple.options[0].value] };
    const accepted = await respondent.request.post(responsesUrl, { data: { answers: {
      ...answers, [single.id]: "stale", [untitled.id]: { start: "2026-12-12", end: "2026-12-13" },
    } } });
    expect(accepted.status()).toBe(201);
    const { data: responses } = await (await page.request.get(responsesUrl)).json();
    expect(responses[0].answers).toEqual(answers);
  } finally {
    await respondent.close();
  }
});

test("appends and removes question media above the answer and respects form access", async ({ page, browser, baseURL }) => {
  await signIn(page);
  await page.getByRole("button", { name: "New form", exact: true }).click();
  await page.getByRole("button", { name: "Blank form" }).click();
  await expect(page).toHaveURL(/\/builder\/(?!new)[a-z0-9]+$/);
  const formId = page.url().split("/").at(-1)!;
  const formUrl = `/api/forms/${formId}`;
  await page.getByRole("button", { name: "Add Field", exact: true }).click();
  await page.getByRole("button", { name: "Text", exact: true }).click();

  const settings = page.getByRole("complementary", { name: "Field settings" });
  const upload = settings.getByLabel("Question media");
  await upload.setInputFiles({ name: "wrong.html", mimeType: "text/html", buffer: Buffer.from("<p>test</p>") });
  await expect(settings.getByRole("alert")).toHaveText("Choose a supported image, GIF, video, or audio file.");
  const gif = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  await upload.setInputFiles({ name: "test.gif", mimeType: "image/gif", buffer: gif });
  const question = page.getByRole("article", { name: "Text", exact: true });
  const canvasImage = question.getByRole("img", { name: "test.gif" });
  await expect(canvasImage).toBeVisible();
  const mediaUrl = (await canvasImage.getAttribute("src"))!;
  await expect(settings.getByLabel("Image description")).toHaveCount(0);
  await expect(settings.getByRole("button", { name: "Remove media", exact: true })).toHaveCount(0);

  await expect.poll(async () => {
    const { data } = await (await page.request.get(formUrl)).json();
    return data.schema.fields[0]?.media?.length;
  }).toBe(1);
  const { data: { schema: legacySchema } } = await (await page.request.get(formUrl)).json();
  legacySchema.fields[0].media = legacySchema.fields[0].media[0];
  expect((await page.request.patch(formUrl, { data: { schema: legacySchema } })).status()).toBe(200);
  await page.reload();
  await expect(canvasImage).toBeVisible();
  await question.getByRole("button", { name: "Settings for Text" }).click();
  await upload.setInputFiles({ name: "second.gif", mimeType: "image/gif", buffer: gif });
  const secondImage = question.getByRole("img", { name: "second.gif" });
  await expect(secondImage).toBeVisible();
  await expect(canvasImage).toBeVisible();
  const removedUrl = (await secondImage.getAttribute("src"))!;

  const respondent = await browser.newPage({ baseURL });
  try {
    expect((await respondent.request.get(mediaUrl)).status()).toBe(404);
    await page.getByRole("button", { name: "Preview", exact: true }).click();
    const preview = page.getByRole("dialog");
    await expect.poll(() => preview.getByRole("img", { name: "test.gif" }).evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(1);
    const image = await preview.getByRole("img", { name: "second.gif" }).boundingBox();
    const answer = await preview.getByRole("textbox", { name: "Text" }).boundingBox();
    expect(image!.y + image!.height).toBeLessThan(answer!.y);
    await expect(preview.getByRole("button", { name: "Remove second.gif" })).toHaveCount(0);
    await preview.getByRole("button", { name: "Close", exact: true }).click();
    await settings.getByRole("button", { name: "Close field settings" }).click();
    await question.getByRole("button", { name: "Remove second.gif" }).click();
    await expect(secondImage).toHaveCount(0);
    await expect(canvasImage).toBeVisible();
    await expect.poll(async () => {
      const { data } = await (await page.request.get(formUrl)).json();
      const media = data.schema.fields[0]?.media;
      return Array.isArray(media) ? media.map((item: { fileName: string }) => item.fileName) : undefined;
    }).toEqual(["test.gif"]);

    const slug = `media-${randomUUID()}`;
    expect((await page.request.post(`${formUrl}/publish`, { data: { slug, accessMode: "ANONYMOUS" } })).status()).toBe(200);
    await respondent.goto(`/f/${slug}`);
    await expect(respondent.getByRole("img", { name: "test.gif" })).toBeVisible();
    await expect(respondent.getByRole("img", { name: "second.gif" })).toHaveCount(0);
    expect((await respondent.request.get(removedUrl)).status()).toBe(404);
    const range = await respondent.request.get(mediaUrl, { headers: { Range: "bytes=0-5" } });
    expect(range.status()).toBe(206);
    expect(range.headers()["content-type"]).toBe("image/gif");
    expect(await range.body()).toEqual(gif.subarray(0, 6));
    expect((await page.request.patch(formUrl, { data: { accessMode: "AUTHENTICATED" } })).status()).toBe(200);
    expect((await respondent.request.get(mediaUrl)).status()).toBe(401);
    await signIn(respondent);
    expect((await respondent.request.get(mediaUrl)).status()).toBe(200);
    if (process.env.FORMLY_TEST_MANAGED_SERVER === "1") {
      expect((await page.request.patch(formUrl, { data: { accessMode: "EMAIL_OTP" } })).status()).toBe(200);
      expect((await respondent.request.get(mediaUrl)).status()).toBe(401);
      const email = "media-respondent@example.test";
      const code = "123456";
      const { PrismaClient } = await import("@prisma/client");
      const prisma = new PrismaClient();
      try {
        await prisma.emailOtpChallenge.create({ data: {
          formId, email, codeHash: createHash("sha256").update(`${formId}:${email}:${code}`).digest("hex"),
          expiresAt: new Date(Date.now() + 60000),
        } });
      } finally {
        await prisma.$disconnect();
      }
      const verified = await respondent.request.post(`/api/f/${slug}/otp/verify`, { data: { email, code } });
      expect(verified.status()).toBe(200);
      expect((await respondent.request.get(mediaUrl)).status()).toBe(200);
    }
  } finally {
    await respondent.close();
  }
});

test("edits page headings inline and keeps questions on their pages when dragged", async ({ page, browser, baseURL }) => {
  await signIn(page);
  await page.getByRole("button", { name: "New form", exact: true }).click();
  await page.getByRole("button", { name: "Blank form" }).click();
  await expect(page).toHaveURL(/\/builder\/(?!new)[a-z0-9]+$/);
  const formId = page.url().split("/").at(-1)!;
  const formUrl = `/api/forms/${formId}`;
  for (const [index, title] of ["Original first question", "Original second question"].entries()) {
    if (index) await page.getByRole("button", { name: "Add Page", exact: true }).click();
    await page.getByRole("button", { name: "Add Field", exact: true }).click();
    await page.getByRole("button", { name: "Text", exact: true }).click();
    await page.getByRole("textbox", { name: "Question title" }).fill(title);
  }
  await expect(page.getByRole("button", { name: /Rename Page/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Page \d+ settings/ })).toHaveCount(0);
  const canvas = page.getByRole("region", { name: "Form canvas" });
  await expect(canvas.getByRole("checkbox", { name: "Show page description" })).toHaveCount(0);
  await expect(canvas.getByLabel("Page description", { exact: true })).toHaveCount(0);
  await expect(canvas.getByLabel("Page title", { exact: true })).toHaveAttribute("placeholder", "Page title");
  await expect(canvas.getByLabel("Banner image")).toHaveCount(1);
  await canvas.getByLabel("Page title", { exact: true }).fill("Contact details");
  await expect(canvas.getByLabel("Page description", { exact: true })).toHaveAttribute("placeholder", "Page description");
  await canvas.getByLabel("Page description", { exact: true }).fill("Tell us how we can reach you.");
  const banner = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");
  await canvas.getByLabel("Banner image").setInputFiles({ name: "banner.gif", mimeType: "image/gif", buffer: banner });
  await expect(canvas.getByRole("img", { name: "banner.gif" })).toBeVisible();
  await canvas.getByLabel("Page title", { exact: true }).fill("");
  await expect(canvas.getByLabel("Page description", { exact: true })).toHaveCount(0);
  await canvas.getByLabel("Page title", { exact: true }).fill("Contact details");
  await expect(canvas.getByLabel("Page description", { exact: true })).toHaveValue("Tell us how we can reach you.");

  const source = await page.getByRole("button", { name: "Reorder Page 2" }).boundingBox();
  const target = await page.getByRole("button", { name: "Reorder Page 1" }).boundingBox();
  await page.mouse.move(source!.x + source!.width / 2, source!.y + source!.height / 2);
  await page.mouse.down();
  await page.mouse.move(target!.x + target!.width / 2, target!.y + target!.height / 2, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Page 1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(canvas.getByLabel("Page title", { exact: true })).toHaveValue("Contact details");
  await expect(page.getByRole("img", { name: "banner.gif" })).toBeVisible();
  await expect(page.getByRole("article", { name: "Original second question" })).toBeVisible();

  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = page.getByRole("dialog");
  await expect(preview.getByRole("heading", { name: "Contact details" })).toBeVisible();
  await expect(preview.getByText("Tell us how we can reach you.")).toBeVisible();
  await expect(preview.getByRole("img", { name: "banner.gif" })).toBeVisible();
  await preview.getByRole("button", { name: "Next", exact: true }).click();
  await expect(preview.getByRole("heading", { name: "Contact details" })).toHaveCount(0);
  await expect(preview.getByText("Page title", { exact: true })).toHaveCount(0);
  await expect(preview.getByText("Page description", { exact: true })).toHaveCount(0);
  await expect(preview.getByText("Banner image", { exact: true })).toHaveCount(0);
  await expect(preview.getByRole("textbox", { name: "Original first question" })).toBeVisible();
  await preview.getByRole("button", { name: "Close", exact: true }).click();
  await expect.poll(async () => {
    const { data } = await (await page.request.get(formUrl)).json();
    return data.schema.pages[0]?.header?.title === "Contact details" && data.schema.pages[0]?.index;
  }).toBe(1);

  const slug = `page-header-${randomUUID()}`;
  expect((await page.request.post(`${formUrl}/publish`, { data: { slug, accessMode: "ANONYMOUS" } })).status()).toBe(200);
  const respondent = await browser.newPage({ baseURL });
  try {
    await respondent.goto(`/f/${slug}`);
    await expect(respondent.getByRole("heading", { name: "Contact details" })).toBeVisible();
    await expect(respondent.getByText("Tell us how we can reach you.")).toBeVisible();
    const image = respondent.getByRole("img", { name: "banner.gif" });
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBe(1);
    await expect(respondent.getByRole("textbox", { name: "Original second question" })).toBeVisible();
    await respondent.getByRole("button", { name: "Next", exact: true }).click();
    await expect(respondent.getByRole("textbox", { name: "Original first question" })).toBeVisible();
    await expect(image).toHaveCount(0);
  } finally {
    await respondent.close();
  }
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
