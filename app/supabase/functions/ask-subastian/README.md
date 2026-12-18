# Ask Subastian

The AI customer service assistant. Visitors use it at subastian.us/help/. Signed-in members use it at `/app/ask`, where it also sees a summary of their own tracked tools.

It only answers. It has no tools and can't change an account.

**Change an answer:** edit `automation/answers.py`, run `python3 automation/build_help.py`, then redeploy this function. That updates the Help page and the assistant together. At launch, update the `status` and `plans` topics first.

**Turn it on**
1. Apply `supabase/migrations/20261217_ask_subastian.sql`.
2. Deploy this function with JWT verification off.
3. Add the secret `ANTHROPIC_API_KEY`. Both chats appear by themselves once it's set. Remove it to switch them off.
4. Run `node app/tests/ask-eval.mjs`, then again with `2`, and read every answer.

**Review questions:** `select created_at, mode, question, answer from support.questions where needs_human order by created_at desc;`

Limits are in `logic.ts`: 15 questions an hour per visitor, 40 per member, 1,500 a day in total. Questions are deleted after 90 days.
