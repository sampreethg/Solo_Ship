import { expect, Page, test } from "@playwright/test";

const MINIMAL_PDF_BYTES = Buffer.from(
  "%PDF-1.4\n" +
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n" +
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n" +
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] " +
    "/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n" +
    "4 0 obj << /Length 68 >> stream\n" +
    "BT /F1 12 Tf 72 720 Td (Stoic virtue guides every rational human action.) Tj ET\n" +
    "endstream endobj\n" +
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n" +
    "xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n" +
    "0000000058 00000 n \n0000000115 00000 n \n0000000241 00000 n \n" +
    "0000000359 00000 n \n" +
    "trailer << /Size 6 /Root 1 0 R >>\nstartxref\n429\n%%EOF\n",
  "utf-8"
);

const STRONG_PW = "ShelfMindE2E123!";

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

interface ErrorTracker {
  pageErrors: string[];
  server5xx: string[];
  unexpected401s: string[];
  consoleErrors: string[];
}

function attachGuards(page: Page, options?: { trackUnauth401?: boolean }): ErrorTracker {
  const tracker: ErrorTracker = {
    pageErrors: [],
    server5xx: [],
    unexpected401s: [],
    consoleErrors: [],
  };
  page.on("pageerror", (err) => {
    tracker.pageErrors.push(err.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      tracker.consoleErrors.push(msg.text());
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 500) {
      tracker.server5xx.push(`${res.status()} ${res.url()}`);
    }
    if (options?.trackUnauth401 && res.status() === 401) {
      tracker.unexpected401s.push(`${res.status()} ${res.url()}`);
    }
  });
  return tracker;
}

function assertCleanRun(tracker: ErrorTracker): void {
  expect(tracker.pageErrors, `Uncaught page errors: ${tracker.pageErrors.join("; ")}`).toEqual([]);
  expect(tracker.server5xx, `5xx responses: ${tracker.server5xx.join("; ")}`).toEqual([]);
}

async function registerUserOnCurrentLoginPage(page: Page, username: string): Promise<string> {
  await page.getByRole("button", { name: /^register$/i }).click();
  await page.getByPlaceholder("e.g. night_reader").fill(username);
  await page.locator('input[type="password"]').fill(STRONG_PW);
  await page.getByRole("button", { name: /create anonymous account/i }).click();

  const codeEl = page.locator("code").filter({ hasText: /^SM-/ });
  await expect(codeEl).toBeVisible();
  const recoveryCode = (await codeEl.textContent())?.trim() || "";
  expect(recoveryCode).toMatch(/^SM-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  await page.getByRole("button", { name: /i saved it — continue/i }).click();
  return recoveryCode;
}

test.describe("ShelfMind E2E Journeys", () => {
  test("Flow 1: Landing, Register, Badges 0/8, Dark Mode & Settings Persistence", async ({ page }) => {
    const tracker = attachGuards(page, { trackUnauth401: true });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: /read more books/i })).toBeVisible();

    // PublicHome must not trigger unauthenticated leaderboard/progress/session 401s
    const nonAuthCheck401s = tracker.unexpected401s.filter((u) => !u.includes("/api/auth/me"));
    expect(nonAuthCheck401s).toEqual([]);
    const nonAuthConsoleErrors = tracker.consoleErrors.filter(
      (txt) => !txt.includes("401")
    );
    expect(nonAuthConsoleErrors).toEqual([]);

    // "Create account" opens Register tab at /login?mode=register
    await page.getByRole("link", { name: /create account/i }).first().click();
    await expect(page).toHaveURL(/\/login\?mode=register/);
    await expect(page.getByRole("button", { name: /create anonymous account/i })).toBeVisible();

    const username = uid("flow1");
    await page.getByPlaceholder("e.g. night_reader").fill(username);
    await page.locator('input[type="password"]').fill(STRONG_PW);
    await page.getByRole("button", { name: /create anonymous account/i }).click();

    const codeEl = page.locator("code").filter({ hasText: /^SM-/ });
    await expect(codeEl).toBeVisible();
    await page.getByRole("button", { name: /i saved it — continue/i }).click();

    await expect(page.getByText(`Hey, @${username}!`)).toBeVisible();

    // Verify /badges starts at 0 of 8 unlocked
    await page.goto("/badges");
    await expect(page.getByText("0 of 8 achievements unlocked")).toBeVisible();

    // /settings: toggle Dark mode, switch language to ta-IN, speed to 1.3x, save & reload
    await page.goto("/settings");
    await page.getByRole("button", { name: /^dark$/i }).last().click();

    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.locator("div.min-h-screen").first()).toHaveCSS(
      "background-color",
      "rgb(9, 9, 11)"
    );

    await page.getByLabel("Preferred Language").selectOption("ta-IN");
    const speedSlider = page.getByLabel("Playback Speed");
    await speedSlider.fill("1.3");
    await speedSlider.dispatchEvent("change");
    await expect(page.getByText("1.3× speed")).toBeVisible();

    await page.getByRole("button", { name: /save preferences/i }).click();
    await expect(page.getByText(/preferences saved/i)).toBeVisible();

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);
    await expect(page.getByLabel("Preferred Language")).toHaveValue("ta-IN");
    await expect(page.getByText("1.3× speed")).toBeVisible();

    assertCleanRun(tracker);
  });

  test("Flow 2: Reader Navigation, Narration Cache Clear, Recall Citations, Library Filter & PDF Upload", async ({
    page,
  }) => {
    const tracker = attachGuards(page);
    const username = uid("flow2");

    await page.goto("/login?mode=register");
    await registerUserOnCurrentLoginPage(page, username);
    await expect(page.getByText(`Hey, @${username}!`)).toBeVisible();

    // Navigate sections on Read tab
    await expect(page.getByText(/Section 1 of \d+ · pp\. \d+–\d+ of \d+/).first()).toBeVisible();
    await page.getByRole("button", { name: /next section/i }).click();
    await expect(page.getByText(/Section 2 of \d+ · pp\. \d+–\d+ of \d+/).first()).toBeVisible();
    await page.getByRole("button", { name: /← previous/i }).click();
    await expect(page.getByText(/Section 1 of \d+ · pp\. \d+–\d+ of \d+/).first()).toBeVisible();

    // Switch book to The Art of War and read a section so Library "Reading" filter is populated
    const readerBookSelect = page.locator("select").first();
    await readerBookSelect.selectOption("the-art-of-war");
    await page.getByRole("button", { name: /next section/i }).click();
    await expect(page.getByText(/Section 2 of \d+ · pp\. \d+–\d+ of \d+/).first()).toBeVisible();

    // Switch back to Meditations for Audio Narration & Active Recall
    await readerBookSelect.selectOption("meditations");

    // Audio Narration & switching language clears stale narration
    await page.getByRole("button", { name: /^audio narration$/i }).click();
    await page.getByRole("button", { name: /narrate section/i }).click();
    await expect(page.getByText(/text preview ready|ready to play|playing bulbul/i)).toBeVisible();

    const narrateLangSelect = page.locator("select").nth(1);
    await narrateLangSelect.selectOption("hi-IN");
    await expect(page.getByText(/text preview ready|ready to play|playing bulbul/i)).toHaveCount(0);

    // Active Recall: blank submit shows inline validation error; valid submit shows feedback & citations
    await page.getByRole("button", { name: /^active recall$/i }).click();
    await page.getByRole("button", { name: /start recall/i }).click();
    await expect(page.getByRole("button", { name: /submit recall/i })).toBeVisible();

    await page.getByRole("button", { name: /submit recall/i }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /please answer all questions/i })
    ).toBeVisible();

    const textareas = page.locator("form textarea");
    const count = await textareas.count();
    expect(count).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < count; i++) {
      await textareas
        .nth(i)
        .fill("Marcus Aurelius writes about reason, gratitude, self-discipline, and civic duty.");
    }
    await page.getByRole("button", { name: /submit recall/i }).click();

    await expect(page.getByText(/Accuracy: \d+(\.\d+)?% • Book Score:/i)).toBeVisible();
    await expect(page.getByText("Question 1", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: /view source citation/i }).first().click();
    await expect(page.getByText(/^Source:/).first()).toBeVisible();

    // Navigate to Library via sidebar & verify "Reading" filter is populated + invalid/valid PDF upload
    await page.locator("nav").getByRole("link", { name: /my library/i }).click();
    await expect(page).toHaveURL(/\/library$/);
    await page.getByRole("button", { name: /^reading$/i }).click();
    await expect(page.getByRole("heading", { name: "The Art of War" }).first()).toBeVisible();
    await page.getByRole("button", { name: /^all$/i }).click();

    await page.getByRole("button", { name: /upload pdf/i }).click();
    await page.getByPlaceholder("Book or chapter title").fill("Broken Upload Test");
    const fileInput = page.locator('input[type="file"]');

    // Non-PDF file rejected cleanly without 500
    await fileInput.setInputFiles({
      name: "invalid.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("definitely not a pdf document"),
    });
    await page.getByRole("button", { name: /extract & add to library/i }).click();
    await expect(page.getByRole("alert").filter({ hasText: /invalid pdf/i })).toBeVisible();

    // Valid minimal PDF succeeds
    await page.getByPlaceholder("Book or chapter title").fill("E2E Stoic Notes");
    await fileInput.setInputFiles({
      name: "stoic_notes.pdf",
      mimeType: "application/pdf",
      buffer: MINIMAL_PDF_BYTES,
    });
    await page.getByRole("button", { name: /extract & add to library/i }).click();
    await expect(page.getByRole("status")).toContainText(/E2E Stoic Notes/i);
    await expect(page.getByRole("heading", { name: "E2E Stoic Notes" }).first()).toBeVisible();

    assertCleanRun(tracker);
  });

  test("Flow 3: Direct Arena Load, Difficulty, Navigation, Validation, Leaderboards & Badges", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    // Pause briefly so Next dev StrictMode double-fetches from Flows 1-2 age out of the 60s rate window
    await new Promise((resolve) => setTimeout(resolve, 20_000));

    const tracker = attachGuards(page);
    const username = uid("flow3");

    await page.goto("/login?mode=register");
    await registerUserOnCurrentLoginPage(page, username);
    await expect(page.getByText(`Hey, @${username}!`)).toBeVisible();

    // Direct /arena navigation auto-selects a book
    await page.goto("/arena");
    const bookSelect = page.locator("select").first();
    await expect(bookSelect).not.toHaveValue("");

    await page.getByRole("button", { name: /^hard$/i }).click();
    await page.getByRole("button", { name: /start recall/i }).click();

    await expect(page.getByText("Question 1 of 3")).toBeVisible();
    await expect(page.getByText(/^hard$/i)).toBeVisible();

    // Next / Previous navigation
    await page.getByRole("button", { name: /next question/i }).click();
    await expect(page.getByText("Question 2 of 3")).toBeVisible();
    await page.getByRole("button", { name: /previous/i }).click();
    await expect(page.getByText("Question 1 of 3")).toBeVisible();

    // Jump to Q3 and click Finish & Grade blank -> shows validation error (NOT fake 30% Accuracy)
    await page.getByRole("button", { name: /^Q3$/ }).click();
    await expect(page.getByText("Question 3 of 3")).toBeVisible();
    await page.getByRole("button", { name: /finish & grade/i }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: /please answer all questions/i })
    ).toBeVisible();
    await expect(page.getByText(/30% Accuracy/i)).toHaveCount(0);

    // Fill Q1, Q2, Q3 and submit
    for (const qLabel of ["Q1", "Q2", "Q3"]) {
      await page.getByRole("button", { name: new RegExp(`^${qLabel}$`) }).click();
      await page
        .locator("textarea")
        .fill("Stoic virtue, clear reason, self-control, and duty govern the rational mind.");
    }
    await page.getByRole("button", { name: /finish & grade/i }).click();

    await expect(page.getByText("Session Complete")).toBeVisible();
    await expect(page.getByText(/% Accuracy/)).toBeVisible();
    await expect(page.getByText(/Source:/).first()).toBeVisible();

    // /leaderboards loads cleanly with reader scores (via sidebar nav)
    await page.locator("nav").getByRole("link", { name: /leaderboards/i }).click();
    await expect(page).toHaveURL(/\/leaderboards$/);
    await expect(page.getByText(`@${username}`).first()).toBeVisible();

    // /badges reflects earned achievement(s) (via sidebar nav)
    await page.locator("nav").getByRole("link", { name: /badges/i }).click();
    await expect(page).toHaveURL(/\/badges$/);
    await expect(page.getByText(`Hey, @${username}!`)).toBeVisible();
    await expect(page.getByText("0 of 8 achievements unlocked")).toHaveCount(0);
    await expect(page.getByText("First Chapter")).toBeVisible();

    assertCleanRun(tracker);
  });

  test("Flow 4: Private Rooms, Deep-Link Invite Auth Redirect, Approval & Join-by-Code", async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    // Wait briefly so the 60s single-IP rate-limit window from Flows 1-3 resets cleanly
    await new Promise((resolve) => setTimeout(resolve, 45_000));

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const trackerA = attachGuards(pageA);
    const trackerB = attachGuards(pageB);

    try {
      const userA = uid("host");
      const userB = uid("guest");

      // User A registers and records a verified Arena score so room leaderboard has non-zero score
      await pageA.goto("/login?mode=register");
      await registerUserOnCurrentLoginPage(pageA, userA);
      await expect(pageA.getByText(`Hey, @${userA}!`)).toBeVisible();

      await pageA.goto("/arena");
      await expect(pageA.locator("select").first()).toHaveValue("meditations");
      await pageA.getByRole("button", { name: /start recall/i }).click();
      await expect(pageA.getByText("Question 1 of 3")).toBeVisible();
      for (const qLabel of ["Q1", "Q2", "Q3"]) {
        await pageA.getByRole("button", { name: new RegExp(`^${qLabel}$`) }).click();
        await pageA
          .locator("textarea")
          .fill("Marcus Aurelius teaches gratitude, self-control, reason, and duty.");
      }
      await pageA.getByRole("button", { name: /finish & grade/i }).click();
      await expect(pageA.getByText("Session Complete")).toBeVisible();

      // User A creates a Meditations room on /rooms
      await pageA.goto("/rooms");
      await pageA.getByPlaceholder("e.g. Weekend Stoics").fill("E2E Stoic Circle");
      await pageA.locator("select").first().selectOption("meditations");
      await pageA.getByRole("button", { name: /create room/i }).click();
      await expect(pageA.getByRole("status")).toContainText("E2E Stoic Circle");

      const inviteCode = ((await pageA.locator("code").first().textContent()) || "").trim();
      expect(inviteCode.length).toBeGreaterThanOrEqual(4);

      // Unauthenticated User B opens /rooms/join/<code> -> redirects to /login?next=/rooms/join/<code>
      await pageB.goto(`/rooms/join/${inviteCode}`);
      await expect(pageB).toHaveURL(new RegExp(`/login\\?next=%2Frooms%2Fjoin%2F${inviteCode}`));

      await registerUserOnCurrentLoginPage(pageB, userB);

      // Returns directly to /rooms/join/<code> and requests to join
      await expect(pageB).toHaveURL(new RegExp(`/rooms/join/${inviteCode}$`));
      await expect(pageB.getByRole("heading", { name: "E2E Stoic Circle" })).toBeVisible();
      await pageB.getByRole("button", { name: /request to join room/i }).click();
      await expect(pageB.getByText(/waiting for the owner to accept/i)).toBeVisible();

      // User A reloads /rooms and accepts User B
      await pageA.reload();
      await expect(pageA.getByText(`@${userB}`)).toBeVisible();
      await pageA.getByRole("button", { name: /^accept$/i }).first().click();
      await expect(pageA.getByRole("status")).toContainText(/member accepted/i);

      // User B goes to /rooms and views room leaderboard with User A's persisted score
      await pageB.getByRole("link", { name: /back to rooms/i }).click();
      await expect(pageB).toHaveURL(/\/rooms$/);
      const lbTable = pageB.locator("table");
      await expect(lbTable).toContainText(`@${userA}`);
      await expect(lbTable).toContainText(`@${userB}`);

      // Test direct "Join via Invite Code" UI on /rooms
      await pageA.getByPlaceholder("e.g. Weekend Stoics").fill("Direct Code Circle");
      await pageA.getByRole("button", { name: /create room/i }).click();
      await expect(pageA.getByRole("status")).toContainText("Direct Code Circle");
      const secondCode = ((await pageA.locator("code").first().textContent()) || "").trim();
      expect(secondCode).not.toBe(inviteCode);

      await pageB.getByPlaceholder("Paste code or /rooms/join/...").fill(secondCode);
      await pageB.getByRole("button", { name: /^join$/i }).click();
      await expect(pageB.getByRole("status")).toContainText("Direct Code Circle");

      assertCleanRun(trackerA);
      assertCleanRun(trackerB);
    } finally {
      await ctxA.close();
      await ctxB.close();
    }
  });
});
