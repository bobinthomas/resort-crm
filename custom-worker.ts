// @ts-ignore
import { default as handler } from "./.open-next/worker.js";

export default {
  fetch: handler.fetch,

  async scheduled(event: any, env: any, ctx: any) {
    console.log("Cron trigger fired:", event.cron);

    const origin = env.NEXT_PUBLIC_APP_URL || "http://127.0.0.1:8787";
    const headers = new Headers();
    headers.set("Authorization", `Bearer ${env.CRON_SECRET}`);

    const run = async (path: string, label: string) => {
      const req = new Request(`${origin}${path}`, { headers });
      const res = await handler.fetch(req, env, ctx);
      console.log(`${label} response:`, res.status, await res.text());
    };

    if (event.cron === "*/10 * * * *") {
      await run("/api/cron/reminders", "Stay reminders");
    } else if (event.cron === "*/15 * * * *") {
      await run("/api/cron/campaigns", "Campaign sender");
    } else if (event.cron === "0 4 * * *") {
      await run("/api/cron/follow-up-digest", "Follow-up digest");
    } else if (event.cron === "30 14 * * *") {
      await run("/api/cron/backup", "Nightly backup");
    } else {
      console.warn("Unknown cron pattern matched:", event.cron);
    }
  }
};
