# Submission checklist

Fill the form from this list. No secret values are stored in this file.

## 1. Links (all public, open them logged out in a private window first)

| What | URL |
|---|---|
| Karthik view | https://anchorline-pilot-mesa-e577.vercel.app/karthik |
| Representative family 1 of 14 | https://anchorline-pilot-mesa-e577.vercel.app/family/1 |
| Mr Anand view | https://anchorline-pilot-mesa-e577.vercel.app/anand |
| System health | https://anchorline-pilot-mesa-e577.vercel.app/health |
| Code | https://github.com/d88va/anchorline.pilot |

## 2. Paper key pair (read-only proof of the account)

- [ ] Alpaca dashboard, **Paper** account, API keys: generate a **new** key pair for the submission, because the first pair appeared in screenshots earlier. Paste only into the form.
- [ ] If you regenerate the key pair the running system uses, update `ALPACA_KEY` and `ALPACA_SECRET` in Vercel (Settings, Environment Variables) and redeploy. Check `/api/health` shows `paper_only: true`.

## 3. Sender email (where Karthik writes to the system)

- [ ] The pilot Gmail address (the value of `GMAIL_USER`). Karthik must send rule changes **from** `squad_1@pg27.mesaschool.co`; anything from another sender is ignored by design.
- [ ] Reports are sent **to** `REPORT_TO` (`squad_1@pg27.mesaschool.co`).

## 4. Before you submit

- [ ] Morning run happened today (`/karthik`, "Runs" table shows `morning` with a result) and a report email arrived.
- [ ] `/karthik` compliance panel is all green ticks.
- [ ] Tell Karthik which address to email, so the mid-week rule change reaches the system.
- [ ] Be upfront in the form: the system started partway through the window, so 20 completed trades is unlikely; it does not lower quality to chase the number.
