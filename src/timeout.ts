export interface Timeout {
  /** Runs `then` after `ms`, in place of what was still to come. */
  set(then: () => void, ms: number): void;
  clear(): void;
}

/** The bar takes `clearTimeout(undefined)` for timer 0, whoever set it. So this only clears a timeout that is still to come. */
export function timeout(): Timeout {
  let id: ReturnType<typeof setTimeout> | undefined;
  function clear(): void {
    if (id !== undefined) clearTimeout(id);
    id = undefined;
  }
  return {
    set(then, ms) {
      clear();
      id = setTimeout(() => {
        id = undefined;
        then();
      }, ms);
    },
    clear,
  };
}
