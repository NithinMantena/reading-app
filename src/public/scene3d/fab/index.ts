// The Chip War scene, as SceneBand loads it.
import type { SceneModule } from "../SceneBand";
import { makeFabScene, START_AT } from "./scene";

const fab: SceneModule = { make: makeFabScene, startAt: START_AT };
export default fab;
