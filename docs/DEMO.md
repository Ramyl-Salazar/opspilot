# How to demo OpsPilot

Works on the live link or a local run. Each browser session gets its own sandbox, so you cannot break anything for anyone else. To start clean, use **Start a fresh sandbox** at the bottom of the sidebar.

**Before you present:** open the link once a few minutes early. The first request after a quiet period can take a few seconds. If the API is unreachable the app shows a read-only sample and says so.

## The two-minute version

| Time | Do this | Say this |
| --- | --- | --- |
| 0:00 | Show the queue. | "Ops teams get requests as messy emails and forms. OpsPilot makes them into a queue a person can review, and it never hides why it suggested something." |
| 0:20 | Press **N**, choose the **Money, always reviewed** sample, then **Create & classify**. | "This goes to the real API." |
| 0:35 | Point at the matched words, the amount, and the reference number. | "Here is exactly why it chose Finance. It is 96% confident, and it still will not auto-route because money is involved. That is a product decision, not a limitation." |
| 0:55 | Open **REQ-1047**, the sponsor booth fee. | "This one could be Finance or Partnerships. The signals tie, so confidence drops to 50% and it waits for a person instead of guessing." |
| 1:10 | Click **Correct route**, choose **Partnerships**, save, then **Approve & route**. | "The person overrules it, and that correction is recorded as data about how good the suggestions are." |
| 1:30 | Show **History** in the panel, then open **Activity log**. | "Every decision is attributed and timestamped." |
| 1:45 | Open **Overview** and point at the 71% holdout accuracy. | "I did not tune this number away. Accuracy dropped from 97% to 71% on messages I held out, which tells me keyword rules overfit. But every miss went to a person, and none was wrongly auto-routed." |

## If you have longer

- **Routing rules:** served by the classifier itself, so the page cannot drift from what runs.
- **Open a second browser or a private window:** a different sandbox, showing tenant isolation.
- **Phone width:** the queue and panel work at 375px.
- **`/api/docs`:** interactive API documentation.
- **Code:** `backend/app/classification.py` is short enough to read together, and `backend/eval/` shows the evaluation.

## Questions to expect

- **"Is this AI?"** No, and it says so. It is a rules baseline behind one replaceable function. A model should have to beat it on the same evaluation first.
- **"Why is 71% acceptable?"** It would not be as a final classifier. What matters is that failures are safe. Next I would add real data and a better classifier, then compare them on this harness.
- **"Who uses this?"** Nobody yet. It has synthetic data only, and a pilot with a real team is the next step. Do not imply otherwise.
- **"What would you build next?"** A pilot with one real team, real login, actual notifications to the routed team, and a model compared on real examples.
