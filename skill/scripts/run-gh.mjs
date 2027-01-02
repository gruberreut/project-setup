// Runs the GitHub CLI for the skill's other scripts. Never waits for an answer to a question.
import "../project-files/scripts/require-node-version.mjs";
import { execFileSync } from "node:child_process";

const TIME_LIMIT_IN_SECONDS = 20;

/** @returns "owner/name". Throws if the text is anything else. */
export function parseRepo(text) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(text ?? "")) throw new Error("name the repo with --repo <owner>/<name>");
  return text;
}

/**
 * @param options.input what gh reads from its standard input
 * @returns what gh prints. Throws an Error with GitHub's own message if gh fails.
 */
export function runGh(args, { input = "", seconds = TIME_LIMIT_IN_SECONDS } = {}) {
  try {
    return execFileSync("gh", args, {
      encoding: "utf8",
      input,
      stdio: "pipe",
      maxBuffer: Infinity,
      timeout: Math.max(1, Math.round(seconds * 1000)), // 0 would mean no limit
      env: { ...process.env, GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" },
    });
  } catch (error) {
    if (error.code === "ENOENT") throw new Error("the GitHub CLI (gh) isn't installed", { cause: error });
    if (error.code === "ETIMEDOUT") throw new Error("GitHub took too long to answer", { cause: error });
    throw new Error((error.stderr || error.message).trim(), { cause: error });
  }
}

/** @param body sent as JSON, with a method that isn't GET */
export function callGitHub(path, { method = "GET", body, seconds } = {}) {
  const answer = runGh(["api", "--method", method, path, ...(body ? ["--input", "-"] : [])], { input: body && JSON.stringify(body), seconds });
  try {
    return JSON.parse(answer);
  } catch (error) {
    throw new Error(`GitHub's answer about ${path} isn't JSON`, { cause: error });
  }
}
