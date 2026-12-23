// Stand-ins for `@tauri-apps/api/core` and `@tauri-apps/api/event`, so the
// desktop playback engine can be exercised in Node against a fake backend
// whose IPC replies and pushed events the test delivers in whatever order it
// likes — which is the whole point: the real ones are not ordered.

export const calls = [];
const listeners = new Map();

/** Each invoke parks until the test settles it with `reply` / `refuse`. */
export function invoke(cmd, args = {}) {
  return new Promise((resolve, reject) => {
    calls.push({ cmd, args, resolve, reject });
  });
}

export async function listen(name, handler) {
  listeners.set(name, handler);
  return () => listeners.delete(name);
}

export function emit(name, payload) {
  const handler = listeners.get(name);
  if (!handler) throw new Error(`nothing listening to ${name}`);
  handler({ payload });
}

export function reset() {
  calls.length = 0;
}

export function convertFileSrc(path) {
  return `asset://${path}`;
}
