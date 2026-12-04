/** Exhaustiveness check for `switch` over a union: compile error if a case is missing. */
export function assertNever(value: never): never {
  throw new Error(`Unexpected value: ${JSON.stringify(value)}`);
}
