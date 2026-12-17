// Writes synthetic tafsir copies (pipeline/fixtures.ts) so the site can be built without Quran
// Foundation credentials: CI, and local work on the UI. Build with them through QF_ENV=synthetic:
//   npm run data:download && npm run data:fake-sync
//   QF_ENV=synthetic node pipeline/build-db.ts && node pipeline/checks.ts && npx next build
// The tafsir text is a placeholder: never deploy such a build (deploys run `npm run build`, which
// syncs the real tafsirs first).
import { DATA_DIR } from "./common.ts";
import { SYNTHETIC_ENV, writeSyntheticSync } from "./fixtures.ts";

writeSyntheticSync(DATA_DIR);
console.log(`synthetic tafsir copies written to data/qf-sync/${SYNTHETIC_ENV}/ (build with QF_ENV=${SYNTHETIC_ENV})`);
