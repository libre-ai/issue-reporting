/** Whether leaving the review page would lose a capture or typed text. */
export class UnsavedWork {
  version = 0;
  #saved = 0;
  changed(): void {
    this.version++;
  }
  /** `version` is the one read when the save started. */
  saved(version: number): void {
    this.#saved = version;
  }
  reset(): void {
    this.#saved = this.version;
  }
  get pending(): boolean {
    return this.version !== this.#saved;
  }
}
