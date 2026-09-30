import os from "node:os";

export function validationGroupStatus(group) {
  if (group.issues) return "FAIL";
  return group.checks ? "PASS" : "SKIPPED";
}

export function buildFailureMessage(error) {
  const message = error?.message || String(error);
  if (error?.code !== "ENOSPC" && !/\bENOSPC\b/.test(message)) return message;
  return message + ". Free disk space on the build/output and temporary volumes (" + os.tmpdir() +
    "). Validation releases its first temporary build before creating the second; other builds and previews still need additional space.";
}
