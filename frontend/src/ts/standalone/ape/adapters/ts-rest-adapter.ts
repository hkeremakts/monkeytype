import { type AppRouter, initClient } from "@ts-rest/core";

export const lastSeenServerCompatibility: number | undefined = undefined;

/** There is no server: every request is answered here, without the network. */
// oxlint-disable-next-line explicit-function-return-type
export function buildClient<T extends AppRouter>(contract: T, baseUrl: string) {
  return initClient(contract, {
    baseUrl,
    jsonQuery: true,
    api: async () => ({
      status: 503,
      body: { message: "This site has no server" },
      headers: new Headers(),
    }),
  });
}
