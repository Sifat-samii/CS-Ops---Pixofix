// Node can surface uv_os_get_passwd ENOMEM on some managed Windows hosts.
// tsx only needs a stable identifier for its temporary cache directory.
if (process.platform === "win32" && typeof process.geteuid !== "function") {
  Object.defineProperty(process, "geteuid", {
    configurable: true,
    value: () => 0,
  });
}
