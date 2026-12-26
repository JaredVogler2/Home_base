import { runtimeApp } from '../server/runtime.js';
import { phonon } from '../server/voice/maker.js';

/**
 * The part of the API that makes sentences out loud, as a Vercel function of its own. The host sends /api/voice
 * here, because a file with an address's own name comes before the rule that sends the rest of /api to ./index.ts.
 *
 * It is apart because of its size: the voice is 70 MB of files and takes a second to load, and signing in or
 * ticking off a mission should not have to wait for that.
 */
const app = runtimeApp(phonon);

export default {
  fetch(request: Request): Response | Promise<Response> {
    return app.fetch(request);
  },
};
