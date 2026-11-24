import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { EOL } from "node:os";

const TRUE_VALUES = new Set(["true", "True", "TRUE"]);
const FALSE_VALUES = new Set(["false", "False", "FALSE"]);

export function getInput(name: string): string {
  const value = process.env[`INPUT_${name.replace(/ /g, "_").toUpperCase()}`] ?? "";
  return value.trim();
}

export function getBooleanInput(name: string): boolean {
  const value = getInput(name);
  if (TRUE_VALUES.has(value)) return true;
  if (FALSE_VALUES.has(value)) return false;
  throw new TypeError(
    `Input does not meet YAML 1.2 "Core Schema" specification: ${name}\n` +
      "Support boolean input list: `true | True | TRUE | false | False | FALSE`",
  );
}

export function setSecret(secret: string): void {
  issueCommand("add-mask", {}, secret);
}

export function info(message: string): void {
  process.stdout.write(message + EOL);
}

export function setOutput(name: string, value: string): void {
  const filePath = process.env.GITHUB_OUTPUT;
  if (filePath) {
    if (!existsSync(filePath)) {
      throw new Error(`Missing file at path: ${filePath}`);
    }
    const delimiter = `ghadelimiter_${randomUUID()}`;
    if (name.includes(delimiter)) {
      throw new Error(`Unexpected input: name should not contain the delimiter "${delimiter}"`);
    }
    if (value.includes(delimiter)) {
      throw new Error(`Unexpected input: value should not contain the delimiter "${delimiter}"`);
    }
    appendFileSync(filePath, `${name}<<${delimiter}${EOL}${value}${EOL}${delimiter}${EOL}`, "utf8");
    return;
  }
  process.stdout.write(EOL);
  issueCommand("set-output", { name }, value);
}

export function setFailed(message: string): void {
  process.exitCode = 1;
  issueCommand("error", {}, message);
}

function issueCommand(
  command: string,
  properties: Record<string, string | undefined>,
  message: string,
): void {
  const entries = Object.entries(properties).filter((entry): entry is [string, string] =>
    Boolean(entry[1]),
  );
  const props = entries.length
    ? ` ${entries.map(([key, value]) => `${key}=${escapeProperty(value)}`).join(",")}`
    : "";
  process.stdout.write(`::${command}${props}::${escapeData(message)}${EOL}`);
}

function escapeData(value: string): string {
  return value.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
}

function escapeProperty(value: string): string {
  return escapeData(value).replace(/:/g, "%3A").replace(/,/g, "%2C");
}
