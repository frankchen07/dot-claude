# Stack notes

One file per stack (`vercel.md`, `railway.md`, `supabase.md`, `stripe.md`, ...), added the first time a release-readiness audit touches that stack. The modules stay stack-agnostic; this is where "how do I check 1.4 rollback on Vercel" lives.

Format: one section per item ID, with only what's stack-specific.

```markdown
# <Stack>

Owning skill(s): `vercel:*` / `use-railway` / ... (route there for anything deeper)

## 1.4 Rollback
- Command / dashboard path: ...
- Gotcha: ...
- Source: <url>
```

Don't copy content an owning skill already has; link to it.
