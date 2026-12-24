import type { Pool } from "pg";
import { afterEach, describe, expect, it } from "vitest";
import { getDeps as learningDeps } from "../src/services/learning.service.js";
import { getDeps as programsDeps } from "../src/services/programs.service.js";

const original = globalThis.__songaPgPool;

/** Like the real pg client, `query` only works while it still belongs to the client. */
class FakeClient {
  readonly log: string[] = [];
  async query(text: string) {
    this.log.push(text);
    return { rows: [], rowCount: 0 };
  }
  release() {}
}

describe("transaction executor", () => {
  afterEach(() => {
    globalThis.__songaPgPool = original;
  });

  it.each([
    ["programs", programsDeps],
    ["learning", learningDeps],
  ])("lets %s services pass tx.query to a helper", async (_name, getDeps) => {
    const client = new FakeClient();
    globalThis.__songaPgPool = { connect: async () => client } as unknown as Pool;
    await getDeps().transaction(async (tx) => {
      const { query } = tx;
      await query("SELECT 1");
    });
    expect(client.log).toEqual(["BEGIN", "SELECT 1", "COMMIT"]);
  });
});
