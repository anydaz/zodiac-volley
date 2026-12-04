/** Outcome of an expected failure, such as a malformed message from the network. */
export type Result<T, E> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: E };
