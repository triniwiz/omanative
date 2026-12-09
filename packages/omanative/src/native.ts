/**
 * Thin, promise-friendly wrappers over GLib/GIO, called straight from JS through the
 * NativeScript Linux runtime (every C function in the SDK metadata is a JS global).
 *
 * Nothing here shells out unless asked to: files, directory listings, file watching
 * and Unix sockets are all GIO calls on the app's own main loop.
 */

const G: any = globalThis;

/** True when running on the NativeScript Linux runtime (GLib is reachable). */
export const isLinux: boolean = typeof G.g_get_home_dir === 'function';

const types = () => G.interop.types;

/** A C string (or a JS string the runtime already converted) as a JS string. */
export function cstr(value: any): string | null {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  return G.interop.stringFromCString(value);
}

/** Reads a C string the caller owns, then frees it. */
export function takeCString(value: any): string | null {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  const text = G.interop.stringFromCString(value);
  G.g_free(value);
  return text;
}

function outPointer() {
  return new G.interop.Reference(types().pointer, null);
}

/** GError** out parameter to a JS Error (and frees the GError). */
function errorFrom(ref: any, what: string): Error {
  const error = ref?.value;
  if (!error) return new Error(what);
  const message = cstr(new G.interop.Reference(types().pointer, error.add(8)).value);
  G.g_error_free(error);
  return new Error(`${what}: ${message}`);
}

// ------------------------------------------------------------------ environment

export function env(name: string): string | undefined {
  if (!isLinux) return undefined;
  return cstr(G.g_getenv(name)) ?? undefined;
}

let home: string | undefined;
export function homeDir(): string {
  return (home ??= isLinux ? cstr(G.g_get_home_dir())! : '/');
}

/** Expands a leading `~/`. */
export function expand(path: string): string {
  return path.startsWith('~/') ? `${homeDir()}/${path.slice(2)}` : path;
}

export function runtimeDir(): string {
  return env('XDG_RUNTIME_DIR') ?? `/run/user/${isLinux ? G.getuid() : 1000}`;
}

export function pid(): number {
  return isLinux ? G.getpid() : 0;
}

export function hostname(): string {
  return isLinux ? cstr(G.g_get_host_name()) ?? 'localhost' : 'localhost';
}

/** Absolute path of an executable on PATH, or null. */
export function which(program: string): string | null {
  return isLinux ? takeCString(G.g_find_program_in_path(program)) : null;
}

// ------------------------------------------------------------------ files

const enum FileTest {
  IsRegular = 1,
  IsSymlink = 2,
  IsDir = 4,
  IsExecutable = 8,
  Exists = 16,
}

export function exists(path: string): boolean {
  return isLinux && !!G.g_file_test(expand(path), FileTest.Exists);
}

export function isDir(path: string): boolean {
  return isLinux && !!G.g_file_test(expand(path), FileTest.IsDir);
}

export function readText(path: string): string | null {
  if (!isLinux) return null;
  const contents = outPointer();
  if (!G.g_file_get_contents(expand(path), contents, null, null) || !contents.value) return null;
  return takeCString(contents.value);
}

export function writeText(path: string, text: string): boolean {
  if (!isLinux) return false;
  const full = expand(path);
  const dir = full.substring(0, full.lastIndexOf('/'));
  if (dir) G.g_mkdir_with_parents(dir, 0o755);
  return !!G.g_file_set_contents(full, text, -1, null);
}

/** Entry names of a directory (not recursive). Empty when it can't be read. */
export function listDir(path: string): string[] {
  if (!isLinux) return [];
  const dir = G.g_dir_open(expand(path), 0, null);
  if (!dir) return [];
  const names: string[] = [];
  for (let name = G.g_dir_read_name(dir); name; name = G.g_dir_read_name(dir)) {
    names.push(cstr(name)!);
  }
  G.g_dir_close(dir);
  return names.sort();
}

export function readLink(path: string): string | null {
  return isLinux ? takeCString(G.g_file_read_link(expand(path), null)) : null;
}

export function remove(path: string): boolean {
  return isLinux && G.g_remove(expand(path)) === 0;
}

// ------------------------------------------------------------------ watching

export interface Disposable {
  dispose(): void;
}

/**
 * Calls `listener` when a file or directory changes (GFileMonitor). Bursts of events
 * (an editor's write-then-rename, `omarchy-theme-set` replacing a dozen files) are
 * coalesced into one call after `debounceMs`.
 */
export function watch(path: string, listener: (path: string) => void, debounceMs = 120): Disposable {
  if (!isLinux) return { dispose() {} };
  const file = G.g_file_new_for_path(expand(path));
  const monitor = isDir(path) ? G.g_file_monitor_directory(file, 0, null, null) : G.g_file_monitor_file(file, 0, null, null);
  let timer: any = null;
  const id = G.g_signal_connect(monitor, 'changed', (_m: any, changed: any) => {
    const changedPath = cstr(G.g_file_get_path(changed)) ?? path;
    clearTimeout(timer);
    timer = setTimeout(() => listener(changedPath), debounceMs);
  });
  return {
    dispose() {
      clearTimeout(timer);
      G.g_signal_handler_disconnect(monitor, id);
      G.g_file_monitor_cancel(monitor);
    },
  };
}

// ------------------------------------------------------------------ processes

export interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
  ok: boolean;
}

export interface RunOptions {
  /** Text written to the process's stdin. */
  input?: string;
  /** Working directory. */
  cwd?: string;
  /** Extra environment variables. */
  env?: Record<string, string>;
}

const enum SubprocessFlags {
  StdinPipe = 1,
  StdoutPipe = 4,
  StderrPipe = 16,
}

/** NULL-terminated `char**` for argv; the strings are freed with the array's owner. */
function cArgv(args: string[]) {
  const size = 8 * (args.length + 1);
  const array = G.interop.alloc(size);
  const view = new BigUint64Array(G.interop.bufferFromData(array, size));
  const strings = args.map((arg) => G.g_strdup(String(arg)));
  strings.forEach((p: any, i: number) => (view[i] = p.toBigInt()));
  view[args.length] = 0n;
  return { array, free: () => strings.forEach((p: any) => G.g_free(p)) };
}

// Callbacks C holds on to until they run.
const pending = new Set<unknown>();

/**
 * Runs a program asynchronously (GSubprocess) and resolves with its exit code and
 * output. Never blocks the UI; never throws for a non-zero exit (check `ok`).
 *
 *   const { stdout } = await run(['omarchy-theme-list']);
 */
export function run(argv: string[], options: RunOptions = {}): Promise<RunResult> {
  if (!isLinux) return Promise.resolve({ code: -1, stdout: '', stderr: 'not on Linux', ok: false });
  return new Promise((resolve) => {
    const flags = SubprocessFlags.StdoutPipe | SubprocessFlags.StderrPipe | (options.input != null ? SubprocessFlags.StdinPipe : 0);
    const args = cArgv(argv);
    const error = outPointer();
    let proc: any;
    if (options.cwd || options.env) {
      const launcher = G.g_subprocess_launcher_new(flags);
      if (options.cwd) G.g_subprocess_launcher_set_cwd(launcher, expand(options.cwd));
      for (const [key, value] of Object.entries(options.env ?? {})) G.g_subprocess_launcher_setenv(launcher, key, value, 1);
      proc = G.g_subprocess_launcher_spawnv(launcher, args.array, error);
    } else {
      proc = G.g_subprocess_newv(args.array, flags, error);
    }
    args.free();
    if (!proc) {
      resolve({ code: 127, stdout: '', stderr: errorFrom(error, argv[0]).message, ok: false });
      return;
    }
    const done = (source: any, result: any) => {
      pending.delete(done);
      const out = outPointer();
      const err = outPointer();
      G.g_subprocess_communicate_utf8_finish(source, result, out, err, null);
      const code = G.g_subprocess_get_if_exited(source) ? G.g_subprocess_get_exit_status(source) : -1;
      resolve({ code, stdout: takeCString(out.value) ?? '', stderr: takeCString(err.value) ?? '', ok: code === 0 });
    };
    pending.add(done);
    G.g_subprocess_communicate_utf8_async(proc, options.input ?? null, null, done, null);
  });
}

/** `run(['sh', '-c', script])`. */
export function sh(script: string, options?: RunOptions): Promise<RunResult> {
  return run(['sh', '-c', script], options);
}

/** Starts a program detached from the app (it outlives it), like a launcher would. */
export function launch(argv: string[]): boolean {
  if (!isLinux) return false;
  const args = cArgv(['setsid', '-f', ...argv]);
  const ok = !!G.g_spawn_async(null, args.array, null, 4 /* G_SPAWN_SEARCH_PATH */, null, null, null, null);
  args.free();
  return ok;
}

/** Synchronous variant for start-up paths that can't await (keep it short). */
export function runSync(argv: string[]): RunResult {
  if (!isLinux) return { code: -1, stdout: '', stderr: 'not on Linux', ok: false };
  const args = cArgv(argv);
  const out = outPointer();
  const err = outPointer();
  const status = new G.interop.Reference(types().int32, 0);
  const spawned = G.g_spawn_sync(null, args.array, null, 4 /* SEARCH_PATH */, null, null, out, err, status, null);
  args.free();
  const code = spawned ? (G.g_spawn_check_wait_status(status.value, null) ? 0 : (status.value >> 8) & 0xff) : 127;
  return { code, stdout: takeCString(out.value) ?? '', stderr: takeCString(err.value) ?? '', ok: code === 0 };
}

// ------------------------------------------------------------------ unix sockets

/** One request/response round-trip over a Unix stream socket (e.g. Hyprland's `.socket.sock`). */
export function socketRequest(path: string, request: string): string | null {
  if (!isLinux) return null;
  const client = G.g_socket_client_new();
  const connection = G.g_socket_client_connect(client, G.g_unix_socket_address_new(path), null, null);
  if (!connection) return null;
  const bytes = new TextEncoder().encode(request);
  G.g_output_stream_write_all(G.g_io_stream_get_output_stream(connection), bytes, bytes.length, null, null, null);
  const input = G.g_data_input_stream_new(G.g_io_stream_get_input_stream(connection));
  const lines: string[] = [];
  for (let line = G.g_data_input_stream_read_line_utf8(input, null, null, null); line; line = G.g_data_input_stream_read_line_utf8(input, null, null, null)) {
    lines.push(takeCString(line)!);
  }
  G.g_io_stream_close(connection, null, null);
  return lines.join('\n');
}

/**
 * Streams lines from a Unix socket asynchronously (e.g. Hyprland's `.socket2.sock`
 * event feed) until disposed. Reconnects if the peer goes away.
 */
export function socketLines(path: string, onLine: (line: string) => void): Disposable {
  if (!isLinux) return { dispose() {} };
  let disposed = false;
  let cancellable: any = null;
  let retry: any = null;

  const connect = () => {
    if (disposed) return;
    const client = G.g_socket_client_new();
    const connection = G.g_socket_client_connect(client, G.g_unix_socket_address_new(path), null, null);
    if (!connection) {
      retry = setTimeout(connect, 2000);
      return;
    }
    const input = G.g_data_input_stream_new(G.g_io_stream_get_input_stream(connection));
    cancellable = G.g_cancellable_new();
    const next = () => {
      const done = (source: any, result: any) => {
        pending.delete(done);
        if (disposed) return;
        const line = G.g_data_input_stream_read_line_finish_utf8(source, result, null, null);
        if (line == null) {
          // EOF: the compositor restarted. Reconnect.
          retry = setTimeout(connect, 1000);
          return;
        }
        try {
          onLine(takeCString(line)!);
        } catch (e) {
          console.error('[omanative] socket listener failed:', e);
        }
        next();
      };
      pending.add(done);
      G.g_data_input_stream_read_line_async(input, 0, cancellable, done, null);
    };
    next();
  };
  connect();
  return {
    dispose() {
      disposed = true;
      clearTimeout(retry);
      if (cancellable) G.g_cancellable_cancel(cancellable);
    },
  };
}

/** Keeps the runtime's main loop alive with no window open (headless helpers). */
export function keepAlive(): Disposable {
  const ns = G.nativescript;
  ns?.ref?.();
  return { dispose: () => ns?.unref?.() };
}
