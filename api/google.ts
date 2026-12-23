// Runs on Vercel, beside the static site (a root api/ folder is Vercel's, not Next.js's). For now it only
// says that it is there.
const answer = (request: Request) => Response.json({ ok: true, method: request.method, path: new URL(request.url).pathname });

export const GET = answer;
export const POST = answer;
