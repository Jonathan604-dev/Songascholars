import { afterEach, expect, it, vi } from "vitest";
import { apiFetch } from "@/lib/api/client";

afterEach(() => vi.unstubAllGlobals());

const answer = (n: number) => new Response(JSON.stringify({ n }), { status: 200 });

it("asks again when news arrives while an older request is still running", async () => {
  let finishFirst: (r: Response) => void = () => undefined;
  const fetchMock = vi
    .fn()
    .mockImplementationOnce(() => new Promise<Response>((r) => (finishFirst = r)))
    .mockImplementation(async () => answer(2));
  vi.stubGlobal("fetch", fetchMock);
  const options = { skipCache: true, userScope: "u1" };

  const old = apiFetch<{ n: number }>("/x", options);
  const fresh = apiFetch<{ n: number }>("/x", options);
  const alsoFresh = apiFetch<{ n: number }>("/x", options);
  await Promise.resolve();
  finishFirst(answer(1));

  expect((await old).n).toBe(1);
  expect((await fresh).n).toBe(2);
  expect((await alsoFresh).n).toBe(2);
  // One more request for everybody who waited, not one each
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

it("says in plain words that there is no connection", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  await expect(apiFetch("/y")).rejects.toThrow("Check your internet");
});
