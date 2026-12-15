# Provider verification — 15 December 2026

Recheck before launch: pricing, quotas and policies can change. No subscription was purchased.

| Service | Verified constraint | Effect on this project |
| --- | --- | --- |
| GitHub Pages | Free for public repos; published site ≤1 GB, soft 100 GB/month transfer, soft 10 builds/hour | Static shell is small; photographs are never in the repository. No server runtime or weekly job. |
| Supabase Free | 500 MB database, 1 GB Storage, 5 GB uncached plus 5 GB cached egress, 50k MAU, 500k Edge invocations/month | Two users, ≤78 MB active photos, ~8640 Cron invocations/30 days fit normal quotas. |
| Supabase inactivity | Free can pause for low activity over seven days; paid plans do not pause for inactivity | Cron inside a paused project cannot run or wake itself. Activity is not an availability guarantee. Budget Pro (from US$25/month plus applicable taxes/extras) if unattended reliability is essential. |
| Supabase Cron/Edge | Hosted pg_cron + pg_net + Vault can invoke functions. Free Edge wall-clock limit 150 seconds | Five-minute UTC poll compares Rome deadlines; five email attempts maximum per invocation, 15-second network timeout each. |
| Resend Free | 3000 transactional emails/month and 100/day; verified sender domain needed for arbitrary real recipients | N individual recap emails/week plus two participant notifications and OTP/errors. Configuration caps the group at 49 members (plus admin if distinct). Test-domain delivery is restricted. An owned domain may cost separately. |
| Resend idempotency | Provider retains keys for 24 hours | Frozen payload, durable DB key, recovery window <23 hours; ambiguous older sends stop for review. |
| WhatsApp official Groups API | Exists for Official Business Accounts; API-created, invite-only groups, up to 8 participants; paid message pricing | Not a way to inject messages into your existing ordinary personal WhatsApp group. Automatic delivery uses email; WhatsApp share/copy/download is optional. |

Sources (official):

- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
- [Supabase pricing](https://supabase.com/pricing)
- [Supabase Free pausing](https://supabase.com/docs/guides/platform/free-project-pausing)
- [Scheduling Supabase Edge Functions](https://supabase.com/docs/guides/functions/schedule-functions)
- [Edge Function resource limits](https://supabase.com/docs/guides/functions/limits)
- [Resend pricing](https://resend.com/pricing)
- [Resend idempotency keys](https://resend.com/changelog/idempotency-keys)
- [Supabase email OTP setup](https://supabase.com/docs/guides/auth/auth-email-passwordless)
- [Meta Groups API overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups)
- [Meta Groups API getting started](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/get-started)

The official group documentation describes creating groups and users joining via its invite link; it does not offer an endpoint to adopt an existing personal group. Do not confuse this with the old blanket statement that WhatsApp has no Groups API at all. Browser automation/unofficial WhatsApp session libraries are not used; they would add account/session risk and a continuously running service.

GitHub's Pages documentation advises against sensitive transactions such as password collection. This frontend uses emailed one-time codes, sends auth requests directly over HTTPS to Supabase, and serves no backend credentials. Treat the public repository's write access as security-sensitive: someone who can replace the frontend can compromise its users. Enable GitHub 2FA and protect the publishing branch.

There is no zero-cost uptime SLA here. Cron, a mail provider and a static host remove the need for your PC, but no polling trick can turn a Free plan into guaranteed year-long operation. A project pause, disabled account, domain expiry or provider outage needs human attention.
