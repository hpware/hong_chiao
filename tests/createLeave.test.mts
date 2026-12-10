import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = ts.transpileModule(
  readFileSync(new URL("../components/px_items/leave/index.ts", import.meta.url), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;

type Call = { path: string; params: URLSearchParams };
type CreateLeave = (cookies: unknown[], body: Record<string, unknown>) => Promise<{
  pageLoad: unknown;
  createResponse: unknown;
}>;

function loadCreateLeave(pageLoad: unknown) {
  const calls: Call[] = [];
  const exports: { CreateLeave?: CreateLeave } = {};
  runInNewContext(source, {
    exports, URLSearchParams, JSON,
    process: { env: { API_URL: "https://upstream.example.test/YB2K" } },
    require(name: string): unknown {
      if (name === "@/components/univeralComponents") return { endpoint: (_base: string, path: string) => path };
      if (name === "@/components/px_items/chromeFetch") return {
        createChromeFetch: () => ({
          async post(path: string, { data }: { data: string }) {
            calls.push({ path, params: new URLSearchParams(data) });
            const body = path.endsWith("_PageLoad") ? pageLoad : { IsOK: true };
            return { status: 200, text: async () => JSON.stringify(body) };
          },
        }),
      };
      throw new Error(`Unexpected import: ${name}`);
    },
  });
  assert.ok(exports.CreateLeave);
  return { CreateLeave: exports.CreateLeave, calls };
}

const okPageLoad = { IsOK: true, LeaveStdS: [{ ALCode: "21" }, { ALCode: "22" }] };
const baseBody = {
  year: "114", sem: "2", startDate: "115/03/02", endDate: "115/03/02",
  typeOfLeave: "21", reason: "sick", periods: ["a", "b"],
};
const saves = (calls: Call[]) => calls.filter((c) => c.path.endsWith("_SaveLeave"));

test("new leaves keep the empty-id defaults", async () => {
  const { CreateLeave, calls } = loadCreateLeave(okPageLoad);
  const result = await CreateLeave([], baseBody);
  assert.equal(calls[0].params.get("ObjId"), "0");
  assert.equal(saves(calls).length, 1);
  const save = saves(calls)[0].params;
  assert.equal(save.get("model[LeaveId]"), "");
  assert.equal(save.get("model[LeaveCode]"), "21");
  assert.deepEqual(save.getAll("model[DatePaiKeS][]"), ["a", "b"]);
  assert.deepEqual(result.createResponse, { IsOK: true });
});

test("edits send the supplied id in both the page load and the save", async () => {
  const { CreateLeave, calls } = loadCreateLeave(okPageLoad);
  await CreateLeave([], { ...baseBody, id: "98765" });
  assert.equal(calls[0].params.get("ObjId"), "98765");
  assert.equal(saves(calls).length, 1);
  assert.equal(saves(calls)[0].params.get("model[LeaveId]"), "98765");
});

for (const [label, pageLoad, typeOfLeave] of [
  ["invalid leave type", okPageLoad, "99"],
  ["failed page load", { IsOK: false, LeaveStdS: [{ ALCode: "21" }] }, "21"],
  ["page load without a leave-type list", { IsOK: true }, "21"],
] as const) {
  test(`${label} never calls SaveLeave`, async () => {
    const { CreateLeave, calls } = loadCreateLeave(pageLoad);
    const result = await CreateLeave([], { ...baseBody, typeOfLeave });
    assert.equal(saves(calls).length, 0);
    assert.equal(result.createResponse, null);
  });
}
