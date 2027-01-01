import { contract } from "@monkeytype/contracts";
import { devContract } from "@monkeytype/contracts/dev";

import type OriginalApe from "../../ape";
import { buildClient } from "../../ape/adapters/ts-rest-adapter";
import { createLocalApi } from "../../local-history/api";
import { getHistoryStore } from "../../local-history/browser-store";

const noServer = buildClient(contract, "", 0);
const local = createLocalApi(getHistoryStore);

/** Everything about the user's own tests is answered by the browser. */
const Ape: typeof OriginalApe = {
  ...noServer,
  configuration: { ...noServer.configuration, ...local.configuration },
  configs: { ...noServer.configs, ...local.configs },
  presets: { ...noServer.presets, ...local.presets },
  results: { ...noServer.results, ...local.results },
  users: { ...noServer.users, ...local.users },
  dev: buildClient(devContract, "", 0),
};

export default Ape;
