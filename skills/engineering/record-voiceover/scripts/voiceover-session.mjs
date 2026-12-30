const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Tracks a VoiceOver this run started, so that one, and only that one, is quit. */
export function voiceOverSession({ launch, findPid, quit }) {
  let pid;
  let launching = false;
  let pendingExitCode;
  return {
    async start() {
      launching = true;
      launch();
      for (let i = 0; i < 50 && !pid; i += 1) {
        pid = findPid();
        if (!pid) await wait(200);
      }
      launching = false;
      if (pendingExitCode !== undefined) process.exit(pendingExitCode);
      return Boolean(pid);
    },
    /** During a launch, waits for the PID before exiting; otherwise the app would outlive this run. */
    interrupt(exitCode) {
      if (launching) pendingExitCode = exitCode;
      else process.exit(exitCode);
    },
    quit() {
      if (pid) quit(pid);
      pid = undefined;
    },
  };
}
