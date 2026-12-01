// main.ts — entry program for boost-x-daily-20261201-0600.
//
// Reads POSTS.json from the bot directory, validates its shape, and copies
// it byte-for-byte to the output directory. Pure Node standard library only:
// no network, no wall clock, no files outside the repository, and fully
// deterministic — two runs write identical bytes.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Matches an X post address as X shows it, e.g.
//   https://x.com/KittGao/status/2127044154693984262
// twitter.com (with optional www. / mobile. prefix) is accepted too, as is
// the literal "<handle>" / "<id>" placeholder that ships before the posts
// are made.
const POST_URL =
  /^https:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/(?:[A-Za-z0-9_]+|<handle>)\/status\/(?:\d+|<id>)$/;

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

function canonical(url: string): string {
  // Normalise host variants so the same post written two ways counts once.
  return url
    .replace(/^https:\/\/(?:www\.|mobile\.)?twitter\.com\//, "https://x.com/")
    .replace(/^https:\/\/(?:www\.|mobile\.)?x\.com\//, "https://x.com/");
}

function main(): void {
  const botDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

  const sourcePath = join(botDir, "POSTS.json");
  let raw: Buffer;
  try {
    raw = readFileSync(sourcePath);
  } catch {
    fail(`cannot read ${sourcePath}`);
  }

  let data: unknown;
  try {
    data = JSON.parse(raw.toString("utf8"));
  } catch {
    fail("POSTS.json is not valid JSON");
  }

  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    fail('POSTS.json must be an object of the form {"posts": [...]}');
  }

  const posts = (data as Record<string, unknown>).posts;
  if (!Array.isArray(posts)) {
    fail('POSTS.json must contain a "posts" array');
  }
  if (posts.length < 1 || posts.length > 4) {
    fail(`"posts" must name 1 to 4 posts, got ${posts.length}`);
  }

  const seen = new Set<string>();
  let handle: string | null = null;
  for (const post of posts) {
    if (typeof post !== "string" || !POST_URL.test(post)) {
      fail(`not a valid X post URL: ${JSON.stringify(post)}`);
    }
    const key = canonical(post);
    if (seen.has(key)) {
      fail(`duplicate post in list: ${post}`);
    }
    seen.add(key);
    // All posts must come from one public account (the bounty requires a
    // single posting handle); fail on a second handle.
    const postHandle = key.replace(
      /^https:\/\/x\.com\/([^/]+)\/status\/.*$/,
      "$1",
    );
    if (handle === null) {
      handle = postHandle;
    } else if (postHandle !== handle) {
      fail(
        `posts must all come from one account: ${handle} and ${postHandle} differ`,
      );
    }
  }

  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "POSTS.json");
  writeFileSync(outPath, raw);

  // Read back what was written and confirm it is byte-identical.
  if (!readFileSync(outPath).equals(raw)) {
    fail("written POSTS.json does not match the input bytes");
  }
  console.log(`wrote ${outPath} (${posts.length} posts)`);
}

main();
