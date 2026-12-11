import { spawn } from "node:child_process";
<<<<<<< HEAD
// API на Python (FastAPI) и Vite для интерфейса. PYTHON можно задать явно, например PYTHON=py.
const python = process.env.PYTHON || "python";
const children = [
  spawn(python, ["-m", "server", "--demo"], { stdio: "inherit" }),
=======
const children = [
  spawn(
    process.execPath,
    ["--env-file-if-exists=.env", "server/index.mjs", "--demo"],
    { stdio: "inherit" },
  ),
>>>>>>> origin/main
  spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--host", "127.0.0.1"],
    { stdio: "inherit" },
  ),
];
let stopping = false;
function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) {
  child.on("error", (e) => {
    console.error(e.message);
    stop(1);
  });
  child.on("exit", (code) => stop(code || 0));
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
