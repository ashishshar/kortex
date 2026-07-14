import { register } from "../agent.js";
import { blogger } from "./blogger.js";
import { resume } from "./resume.js";
import { linkedin } from "./linkedin.js";
import { instagram } from "./instagram.js";
import { twitter } from "./twitter.js";
import { tagline } from "./tagline.js";
import { dating } from "./dating.js";
import { email } from "./email.js";
import { research } from "./research.js";
import { image } from "./image.js";
import { video } from "./video.js";
import { brainstorm } from "./brainstorm.js";
import { language } from "./language.js";
import { tutor } from "./tutor.js";
import { story } from "./story.js";
import { novel } from "./novel.js";
import { song } from "./song.js";
import { deck } from "./deck.js";
import { webpage } from "./webpage.js";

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
register(linkedin);
register(instagram);
register(twitter);
register(tagline);
register(dating);
register(email);
register(research);
register(image);
register(video);
register(brainstorm);
register(language);
register(tutor);
register(story);
register(novel);
register(song);
register(deck);
register(webpage);

// import { <next> } from "./<next>.js";
// register(<next>);
