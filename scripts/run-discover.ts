/**
 * Manual unit discovery: poll Anedya /node/list and register new nodes in
 * the Supabase `units` table. The 5-min full sync already does this on
 * every run; use this to check discovery on its own (npm run discover).
 */

import { discoverUnits } from "../src/lib/units";

discoverUnits()
  .then((r) => {
    console.log(JSON.stringify(r, null, 2));
    process.exit(0);
  })
  .catch((err) => {
    console.error("Discovery failed:", err);
    process.exit(1);
  });
