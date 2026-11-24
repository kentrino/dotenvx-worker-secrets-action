import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { EOL, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  getBooleanInput,
  getInput,
  info,
  setFailed,
  setOutput,
  setSecret,
} from "../src/github-actions-core/index.ts";

describe("github-actions-core", () => {
  const originalExitCode = process.exitCode;

  afterEach(() => {
    process.exitCode = originalExitCode;
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe("getInput", () => {
    it("reads and trims INPUT_<NAME>", () => {
      vi.stubEnv("INPUT_WORKING_DIRECTORY", "  ./app  ");
      expect(getInput("working_directory")).toBe("./app");
    });

    it("replaces spaces with underscores", () => {
      vi.stubEnv("INPUT_MY_INPUT", "value");
      expect(getInput("my input")).toBe("value");
    });

    it("returns an empty string when unset", () => {
      vi.stubEnv("INPUT_MISSING", "");
      expect(getInput("missing")).toBe("");
    });
  });

  describe("getBooleanInput", () => {
    it.each(["true", "True", "TRUE"])("parses %s as true", (value) => {
      vi.stubEnv("INPUT_DRY_RUN", value);
      expect(getBooleanInput("dry_run")).toBe(true);
    });

    it.each(["false", "False", "FALSE"])("parses %s as false", (value) => {
      vi.stubEnv("INPUT_DRY_RUN", value);
      expect(getBooleanInput("dry_run")).toBe(false);
    });

    it("throws on invalid boolean input", () => {
      vi.stubEnv("INPUT_DRY_RUN", "yes");
      expect(() => getBooleanInput("dry_run")).toThrow(TypeError);
    });
  });

  describe("stdout commands", () => {
    it("masks secrets with escaped data", () => {
      const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      setSecret("100%\nline2\rline3");
      expect(write).toHaveBeenCalledWith(`::add-mask::100%25%0Aline2%0Dline3${EOL}`);
    });

    it("writes info lines", () => {
      const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      info("hello");
      expect(write).toHaveBeenCalledWith(`hello${EOL}`);
    });

    it("sets exitCode and writes an error command on setFailed", () => {
      const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);
      setFailed("boom\ndetail");
      expect(process.exitCode).toBe(1);
      expect(write).toHaveBeenCalledWith(`::error::boom%0Adetail${EOL}`);
    });
  });

  describe("setOutput", () => {
    it("appends heredoc output to GITHUB_OUTPUT", () => {
      const dir = mkdtempSync(join(tmpdir(), "gha-core-"));
      try {
        const file = join(dir, "output");
        writeFileSync(file, "", "utf8");
        vi.stubEnv("GITHUB_OUTPUT", file);

        setOutput("worker_name", "my-worker");

        const content = readFileSync(file, "utf8");
        expect(content).toMatch(
          /^worker_name<<ghadelimiter_[0-9a-f-]+\r?\nmy-worker\r?\nghadelimiter_[0-9a-f-]+\r?\n$/,
        );
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });

    it("falls back to set-output command when GITHUB_OUTPUT is unset", () => {
      vi.stubEnv("GITHUB_OUTPUT", "");
      const write = vi.spyOn(process.stdout, "write").mockReturnValue(true);

      setOutput("a:b,c", "val%1");

      expect(write).toHaveBeenNthCalledWith(1, EOL);
      expect(write).toHaveBeenNthCalledWith(2, `::set-output name=a%3Ab%2Cc::val%251${EOL}`);
    });
  });
});
