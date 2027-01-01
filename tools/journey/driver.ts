/** What the journey needs from a real browser. Input is pointer and key events, not DOM calls. */
export interface ExtensionRequest {
  url: string;
  initiator: string;
}
export interface Driver {
  readonly browser: "chrome" | "firefox";
  readonly binary: string;
  version(): Promise<string>;
  /** Loads the extension from the built ZIP. */
  install(packageZip: string): Promise<void>;
  openFixture(): Promise<void>;
  /**
   * Sends the fixture tab to `url` and returns as soon as the browser shows that address,
   * without waiting for the page to finish loading.
   */
  startLoading(url: string): Promise<void>;
  /** Closes the fixture tab, as the person would; another tab becomes the current one. */
  closeFixture(): Promise<void>;
  /** Opens any address in the current window: the recipient has no extension. */
  openPage(url: string): Promise<void>;
  /** Picks a file in a file input, as the file chooser would. */
  chooseFile(id: string, path: string): Promise<void>;
  /** Opens the toolbar popup on the fixture tab. */
  openPopup(): Promise<void>;
  /** Value of a JavaScript expression in the open popup; strings, numbers and booleans only. */
  popupEvaluate(expression: string): Promise<unknown>;
  popupClick(id: string): Promise<void>;
  editorIsOpen(): Promise<boolean>;
  /** How many review tabs are open. */
  reviewTabs(): Promise<number>;
  /** Makes the review tab current again, after a popup was opened over the fixture. */
  selectReviewTab(): Promise<void>;
  /** Clicks "Capturer" in the popup and switches to the review tab. */
  captureFromPopup(): Promise<void>;
  /** Value of a JavaScript expression in the current tab; a promise is awaited. */
  evaluate(expression: string): Promise<unknown>;
  click(x: number, y: number): Promise<void>;
  drag(from: { x: number; y: number }, to: { x: number; y: number }): Promise<void>;
  /** Types into the focused field. */
  type(text: string): Promise<void>;
  /** Reloads or closes the review tab, answers "stay" if asked, and says whether it was asked. */
  leaveAndStay(how: "reload" | "close"): Promise<boolean>;
  /** Reloads the review tab; returns whether the browser asked for confirmation. */
  reload(): Promise<boolean>;
  /** Closes the review tab; returns whether another one opened, and switches to it. */
  closeTab(): Promise<boolean>;
  /** Removes the extension and returns what was checked, or throws. */
  uninstall(): Promise<string>;
  /** Requests made by extension pages, and by the fixture page as proof that recording works. */
  requests(): Promise<ExtensionRequest[]>;
  close(): Promise<void>;
}
export async function waitFor(check: () => Promise<boolean>, what: string, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (!(await check().catch(() => false))) {
    if (Date.now() > deadline) throw new Error(`Timeout: ${what}`);
    await Bun.sleep(150);
  }
}
