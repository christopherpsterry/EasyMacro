import { expect, test, type BrowserContext } from "@playwright/test";
import { chromium } from "@playwright/test";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { resolve } from "node:path";

let server: Server;
let appUrl: string;
let context: BrowserContext;
let extensionId: string;

test.beforeAll(async () => {
  const extensionPath = resolve(process.cwd(), "dist");
  expect(existsSync(resolve(extensionPath, "manifest.json"))).toBeTruthy();

  server = createServer((request, response) => {
    const requestUrl = new URL(request.url ?? "/", "http://127.0.0.1");
    response.writeHead(200, { "Content-Type": "text/html" });

    if (requestUrl.searchParams.has("no-target")) {
      response.end(`
        <!doctype html>
        <html>
          <body>
            <p id="plain">No editable target here.</p>
          </body>
        </html>
      `);
      return;
    }

    response.end(`
      <!doctype html>
      <html>
        <body>
          <input id="target" autofocus />
          <iframe id="child" srcdoc="<input id=&quot;frameTarget&quot; />"></iframe>
          <div id="cm" class="CodeMirror CodeMirror-focused">
            <textarea id="cmInput"></textarea>
          </div>
          <div id="editable" contenteditable="true"></div>
          <script>
            window.cmValue = "";
            const cm = document.getElementById("cm");
            cm.CodeMirror = {
              focus() {
                document.getElementById("cmInput").focus();
              },
              getCursor() {
                return { line: 0, ch: window.cmValue.length };
              },
              getLine() {
                return window.cmValue;
              },
              replaceRange(replacement, from, to) {
                window.cmValue = window.cmValue.slice(0, from.ch) + replacement + window.cmValue.slice(to.ch);
              },
              replaceSelection(replacement) {
                window.cmValue += replacement;
              }
            };
          </script>
        </body>
      </html>
    `);
  });

  await new Promise<void>((resolveServer) => {
    server.listen(0, "127.0.0.1", () => resolveServer());
  });

  const address = server.address();
  if (typeof address === "object" && address) {
    appUrl = `http://127.0.0.1:${address.port}/`;
  }

  context = await chromium.launchPersistentContext("", {
    headless: false,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`]
  });

  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) serviceWorker = await context.waitForEvent("serviceworker");
  extensionId = new URL(serviceWorker.url()).host;
});

test.afterAll(async () => {
  await context?.close();
  await new Promise<void>((resolveServer) => server.close(() => resolveServer()));
});

test("expands a typed shortcut in a page input", async () => {
  const page = await context.newPage();
  await page.goto(appUrl);
  await page.locator("#target").click();
  await page.locator("#target").type("/test");

  await expect(page.locator("#target")).toHaveValue("Test Snippet");
  await page.close();
});

test("inserts a selected popup snippet into the target page", async () => {
  const targetPage = await context.newPage();
  await targetPage.goto(`${appUrl}?popup-target=1`);
  await targetPage.waitForTimeout(250);
  await targetPage.locator("#target").click();

  const helper = await context.newPage();
  await helper.goto(`chrome-extension://${extensionId}/popup.html`);
  const targetTabId = await helper.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({});
    return tabs.find((tab) => tab.url === url)?.id;
  }, targetPage.url());

  expect(targetTabId).toBeTruthy();
  await helper.goto(`chrome-extension://${extensionId}/popup.html?targetTabId=${targetTabId}`);
  await helper.getByRole("button", { name: /Test Snippet/ }).click();
  await expect(helper.locator(".preview-meta h1")).toHaveText("Test Snippet");
  await expect(helper.locator(".preview-body pre")).toHaveText("Test Snippet");
  const insertButton = helper.getByRole("button", { name: "Insert snippet" });
  await expect(insertButton).toBeEnabled();
  await insertButton.click();

  await expect(targetPage.locator("#target")).toHaveValue("Test Snippet");
});

test("disables popup insertion when the target tab has no editable field", async () => {
  const targetPage = await context.newPage();
  await targetPage.goto(`${appUrl}?no-target=1`);

  const helper = await context.newPage();
  await helper.goto(`chrome-extension://${extensionId}/popup.html`);
  const targetTabId = await helper.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({});
    return tabs.find((tab) => tab.url === url)?.id;
  }, targetPage.url());

  expect(targetTabId).toBeTruthy();
  await helper.goto(`chrome-extension://${extensionId}/popup.html?targetTabId=${targetTabId}`);
  await helper.getByRole("button", { name: /Test Snippet/ }).click();

  await expect(helper.getByRole("button", { name: "Insert snippet" })).toBeDisabled();
  await expect(helper.getByText("Focus a page field to enable insertion.")).toBeVisible();
  await targetPage.close();
});

test("inserts a selected popup snippet into a focused iframe field", async () => {
  const targetPage = await context.newPage();
  await targetPage.goto(`${appUrl}?iframe-target=1`);
  await targetPage.waitForTimeout(250);
  await targetPage.frameLocator("#child").locator("#frameTarget").click();

  const helper = await context.newPage();
  await helper.goto(`chrome-extension://${extensionId}/popup.html`);
  const targetTabId = await helper.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({});
    return tabs.find((tab) => tab.url === url)?.id;
  }, targetPage.url());

  expect(targetTabId).toBeTruthy();
  await helper.goto(`chrome-extension://${extensionId}/popup.html?targetTabId=${targetTabId}`);
  await helper.getByRole("button", { name: /Test Snippet/ }).click();
  await helper.getByRole("button", { name: "Insert snippet" }).click();

  await expect(targetPage.frameLocator("#child").locator("#frameTarget")).toHaveValue("Test Snippet");
  await targetPage.close();
});

test("inserts a selected popup snippet into a CodeMirror-style editor", async () => {
  const targetPage = await context.newPage();
  await targetPage.goto(`${appUrl}?codemirror-target=1`);
  await targetPage.waitForTimeout(250);
  await targetPage.locator("#cmInput").click();

  const helper = await context.newPage();
  await helper.goto(`chrome-extension://${extensionId}/popup.html`);
  const targetTabId = await helper.evaluate(async (url) => {
    const tabs = await chrome.tabs.query({});
    return tabs.find((tab) => tab.url === url)?.id;
  }, targetPage.url());

  expect(targetTabId).toBeTruthy();
  await helper.goto(`chrome-extension://${extensionId}/popup.html?targetTabId=${targetTabId}`);
  await helper.getByRole("button", { name: /Test Snippet/ }).click();
  await helper.getByRole("button", { name: "Insert snippet" }).click();

  await expect.poll(() => targetPage.evaluate(() => (window as typeof window & { cmValue: string }).cmValue)).toBe("Test Snippet");
  await targetPage.close();
});

test("dashboard can export and import compatible JSON", async ({}, testInfo) => {
  const dashboard = await context.newPage();
  await dashboard.goto(`chrome-extension://${extensionId}/dashboard.html`);
  await expect(dashboard.locator(".field-card", { hasText: "Shortcut" }).locator("input")).toHaveValue("/test");

  const downloadPromise = dashboard.waitForEvent("download");
  await dashboard.getByRole("button", { name: "Export" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain("EasyMacro Export");

  const importPath = resolve(testInfo.outputDir, "import.json");
  mkdirSync(testInfo.outputDir, { recursive: true });
  writeFileSync(
    importPath,
    JSON.stringify({
      version: 7,
      folders: [
        {
          name: "Imported Folder",
          info: "",
          app: "TEXT",
          snippets: [{ name: "Imported Snippet", shortcut: "/imported", type: "text", text: "Imported", html: "Imported" }]
        }
      ]
    })
  );

  dashboard.on("dialog", (dialog) => void dialog.accept());
  const chooserPromise = dashboard.waitForEvent("filechooser");
  await dashboard.getByRole("button", { name: "Import" }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles(importPath);

  await expect(dashboard.getByRole("button", { name: "Imported Folder", exact: true })).toBeVisible();
  await expect(dashboard.locator(".field-card", { hasText: "Shortcut" }).locator("input")).toHaveValue("/imported");
});
