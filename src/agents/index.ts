import { register } from "../agent.js";
import { blogger } from "./blogger.js";
import { resume } from "./resume.js";

/**
 * The roster of root agents. Importing this module registers them all.
 *
 * To ADD a root agent: create `src/agents/<name>.ts` (copy blogger.ts's shape —
 * its Agent def + any agent-specific tools), then add two lines here:
 *   import { <name> } from "./<name>.js";
 *   register(<name>);
 * The orchestrator's router will pick it up automatically by its description.
 */
register(blogger);
register(resume);

// import { <next> } from "./<next>.js";
// register(<next>);
