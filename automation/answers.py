"""Subastian's answer book: the one source for customer answers.

Run `python3 automation/build_help.py` after editing. It writes:
  * help/index.html                                     the public Help page
  * app/supabase/functions/ask-subastian/knowledge.ts   what the Ask Subastian agent knows

Each entry: (topic, question, answer, public). public=False means only the agent sees it.
Every answer must match the Terms, Privacy Policy, Refund Policy and the app's code.
AT LAUNCH: update the "status" and "plans" topics first.
"""

TOPICS = [
    ("status", "About Subastian"),
    ("niche", "Niche Stacks"),
    ("guard", "Purchase Guard"),
    ("neglect", "Neglect Radar"),
    ("alerts", "Renewal alerts"),
    ("tracking", "Tracking and importing subscriptions"),
    ("plans", "Plans and billing"),
    ("kit", "The $9 Audit Kit and $49 audit"),
    ("roster", "Founding Roster and Leak Test"),
    ("refunds", "Refunds and cancelling"),
    ("privacy", "Privacy and security"),
    ("partners", "Partner program"),
    ("contact", "Getting help"),
]

A = [
    # ---- status
    ("status", "What is Subastian?",
     "Subastian is subscription management software for solo operators, small agencies, freelancers and small IT teams. It's in a private early build and isn't open to the public yet. It's designed to keep every tool you pay for in one list and do four main jobs: Niche Stacks (which tools your kind of work needs), Purchase Guard (a duplicate check before you add a tool), Neglect Radar (flags tools you've stopped using) and renewal alerts (emails before you're charged).", True),
    ("status", "Is Subastian available now?",
     "Not to the public yet. The app is in a private early build, and there's no launch date. You can use the free Leak Test, the free waste calculator, the $9 Audit Kit and the $49 done-for-you audit today.", True),
    ("status", "Who runs Subastian?",
     "Daniel Padilla, the founder of Subastian, LLC in Denver, Colorado. You can email him at daniel@subastian.us.", True),
    ("status", "Can Subastian cancel a subscription for me?",
     "No. You cancel with the company that charges you. The Subastian app, now in a private early build, is designed to show you what to cancel and when, and the free Cancel & Refund Scripts give you wording to send. Marking a tool as cancelled in the app will only update your own list.", True),

    # ---- niche stacks
    ("niche", "What are Niche Stacks?",
     "A Niche Stack is a list of the tools one kind of work usually needs, what each costs, and which ones do the same job. There are five: Affiliate Marketing, SEO Agency, YouTube Automation, Podcast Production and Social Media Agency.", True),
    ("niche", "How do Niche Stacks work in the app?",
     "The app is designed to let you pick your kind of work, then compare that stack with the tools you track. It's meant to show how many jobs you've covered, what the lean version costs and what you pay now. You'll be able to switch niches anytime.", True),
    ("niche", "What does \"same job, try one at a time\" mean?",
     "Some tools in a stack do the same job, like Ahrefs and Semrush. The app is designed to line them up so you try one, decide, and move to the next only if you need to. Tools with a free trial will come first. Once you keep one, it will stop suggesting the others.", True),
    ("niche", "What is a lean stack?",
     "The lowest-cost version of that stack that still covers each job, using free plans where they're enough. It's a starting point, not a rule.", True),
    ("niche", "Are the stack prices up to date?",
     "They were checked by hand on each company's own pricing page on October 19, 2026. Companies change prices, so check the page before you buy. No tool pays to be listed, and the stacks have no affiliate links.", True),
    ("niche", "What if my kind of work isn't one of the five?",
     "The app is designed to let you track any tool and use Purchase Guard, Neglect Radar and renewal alerts, whatever your niche. You can use the closest stack as a guide, or email daniel@subastian.us and say which niche you'd like added.", True),
    ("niche", "Is a Niche Stack the same as a stack on my dashboard?",
     "No. A Niche Stack is Subastian's suggested list for a kind of work. A stack on your dashboard is a group you make yourself, by client, project or workflow, to see what that group costs.", False),

    # ---- purchase guard
    ("guard", "What is Purchase Guard?",
     "It's a planned check in the Subastian app, which is in a private early build. It's designed to warn you when you add a tool you already track, one with a nearly identical name, or one in the same category as others you have, and to show what you already pay.", True),
    ("guard", "Does Purchase Guard block me from buying something?",
     "No. It won't see or stop a purchase on another website. It's designed to work when you enter a tool in Subastian, so you'd check there before you buy. The choice will always be yours: Don't add, or Add anyway.", True),
    ("guard", "Why did Purchase Guard warn me about a tool I don't have twice?",
     "It's also designed to warn you about tools in the same category, because they may do the same job. If you need both, you'll be able to choose Add anyway. Tools in the Other category won't be compared by category, since they're often unrelated.", True),
    ("guard", "Does Purchase Guard catch different plan names?",
     "It's designed to. It's meant to ignore words like Pro, Business, Team and AI, so \"Canva\" and \"Canva Pro\" would count as the same tool, and to catch small typos in longer names.", True),
    ("guard", "What happens with a tool I paused or cancelled before?",
     "If you have the same tool paused, the app is designed to offer to resume it instead of adding a second one. If you cancelled it before, it's meant to show a note so you can remember why.", True),
    ("guard", "What does \"Not paying for\" on my dashboard count?",
     "It adds up trials you marked as cancelled before being charged, plus tools you chose not to add after a Purchase Guard warning. It uses the prices you entered. A tool drops out of the total if you start tracking it again.", False),

    # ---- neglect radar
    ("neglect", "What is Neglect Radar?",
     "It's a planned feature of the Subastian app, which is in a private early build. It's designed to flag active tools you haven't used in more than 30 days, so you can decide to keep, pause or cancel them before the next renewal.", True),
    ("neglect", "How does Subastian know when I last used a tool?",
     "It will know from you. The app is designed to let you press \"Used today\" on a tool or enter the date you last used it. It won't watch your computer or connect to your other accounts. If you never enter a date, it will count from the day you added the tool.", True),
    ("neglect", "A tool is flagged as unused, but I use it. What do I do?",
     "In the app, you'll be able to press \"Used today\" next to the tool to clear the flag.", True),
    ("neglect", "Why does the Audit Kit say 14 days and the app say 30?",
     "They're two separate products. The Audit Kit spreadsheet flags subscriptions idle for 14 or more days. The app flags tools unused for more than 30 days.", False),

    # ---- alerts
    ("alerts", "When does Subastian send renewal alerts?",
     "Alerts are planned for five times: 30, 7, 3 and 1 day before a renewal, and on the day itself. Free trials are planned to get the same five reminders before they end.", True),
    ("alerts", "Will I get a lot of emails?",
     "The plan is no more than one alert email a day, with everything due that day listed together, sent after 8am in your time zone.", True),
    ("alerts", "I didn't get a renewal alert. Why?",
     "Renewal alerts aren't open to the public yet. If you're in the private early build, check four things: the tool has a renewal date or trial end date, its status is Active or Free trial, Email alerts is switched on in your dashboard, and the email isn't in spam or Promotions. If all four are fine, email daniel@subastian.us.", True),
    ("alerts", "How do I turn alerts off?",
     "You'll be able to use the Email alerts switch on your dashboard, or the \"Turn off alerts\" link in any alert email.", True),
    ("alerts", "Can I get alerts by text message?",
     "No. Alerts are planned by email only.", True),
    ("alerts", "Do I have to update renewal dates myself?",
     "You shouldn't have to. After an active tool's renewal date passes, the app is designed to move it forward by a month or a year, based on how it bills. It won't check with the company, so you'd correct the date if your billing day changes.", True),

    # ---- tracking
    ("tracking", "How do I add my subscriptions?",
     "Two ways are planned: import a card or bank statement as a CSV file, or type a subscription in. As you type, the app is designed to suggest common tool names and fill in the category.", True),
    ("tracking", "How does statement import work?",
     "You'd download a CSV of 3 to 12 months of transactions from your bank or card and choose it in the app. It's designed to find charges that repeat about every month or year at a steady price, and you'd tick the ones to keep. The file will be read in your browser and never uploaded.", True),
    ("tracking", "Why did the import miss a subscription?",
     "Import is designed to look for charges that appear at least twice at a similar price, so usage-based tools, yearly plans and new subscriptions can be missed. If you're in the private early build, try a longer date range, look for rows marked \"Seen once\", or add it by hand.", True),
    ("tracking", "Does Subastian connect to my bank?",
     "No. There's no bank login or bank connection. In the app, you'll either type tools in or import a CSV file yourself.", True),
    ("tracking", "How do I track a free trial?",
     "The app is designed to let you enter the date a trial ends, see how many days are left and get reminders. When you decide, you'd mark it as kept or cancelled. Cancel with the company first, because the app will only update your list. For now, you can use the Free Trial Tracker that comes with the free Founding Roster.", True),
    ("tracking", "How do I enter a yearly plan?",
     "You'd choose yearly billing and enter the yearly price. The app is designed to show it as a monthly cost by dividing by 12.", True),
    ("tracking", "Can I track ChatGPT, Claude and other AI tools?",
     "Yes, the app is designed to track any recurring charge. If a tool bills by usage, you'd go by your latest statement, because the amount can change each month.", True),
    ("tracking", "Can I export my list?",
     "Yes, that's planned. The app is designed to let you download everything you track as a CSV file.", True),
    ("tracking", "What does Possible overlap mean?",
     "It's a planned label for when you have two or more active or trial tools in the same category. It won't mean one is wasted. It's a prompt to check whether you need them all.", True),
    ("tracking", "How is monthly spend calculated?",
     "It adds up the monthly cost of your active tools. Trials, paused and cancelled tools aren't counted.", False),

    # ---- plans
    ("plans", "How much will Subastian cost?",
     "Planned launch pricing is $49 a month for Starter, $99 for Conductor Pro and $299 for Agency Maestro. No plan is on sale yet, and nothing bills today.", True),
    ("plans", "What's the difference between the plans?",
     "Starter is planned for solo operators with one stack. Conductor Pro is planned for small teams with many tools, with unlimited stacks and team seats. Agency Maestro is planned for agencies managing software for clients, with up to 20 client accounts, white-label reports and API access. These are plans for launch, and some of these features aren't built yet.", True),
    ("plans", "Will there be a free trial?",
     "Yes. Each plan is planned to start with a 14-day free trial. A card is needed to start it. Cancel before it ends and you're not charged.", True),
    ("plans", "Can I lock in the launch price?",
     "Yes. Join the free Founding Roster before launch. On launch day you'll get a private checkout link, and the rate stays the same for as long as you stay subscribed. If you cancel and come back later, the price at that time applies.", True),
    ("plans", "Does using the early build cost anything?",
     "No. Plans open at launch. Until then, people in the private early build aren't charged.", False),

    # ---- kit and audit
    ("kit", "What's in the $9 Audit Kit?",
     "A spreadsheet for Excel or Google Sheets and a short guide. List what you pay for and it totals your monthly and yearly cost and flags overlapping tools, subscriptions idle for 14 or more days, and renewals in the next 30 days. It takes about 15 minutes. It's one payment, not a subscription.", True),
    ("kit", "I bought the Audit Kit. Where is it?",
     "Gumroad shows the files right after checkout and emails you a receipt with the link. Check spam for an email from Gumroad. If you can't find it, email daniel@subastian.us from the address you used to buy.", True),
    ("kit", "What's the $49 done-for-you audit?",
     "You send a list of up to 30 tools. Within 3 business days of getting your list, Daniel sends back an audit spreadsheet, a one-page savings summary, a renewal calendar and cancel scripts, plus an optional 15-minute call to go through it. You pay $49 upfront, one time. If it finds no savings, you get a full refund, and you can get a full refund within 30 days either way.", True),
    ("kit", "What do I need to send for the audit?",
     "Each tool's name, price, how often it bills, its renewal date and when you last used it. A spreadsheet, screenshot or pasted list works. Never send passwords, login codes, or card or bank numbers.", True),
    ("kit", "Should I get the kit or the audit?",
     "Choose the $9 kit if you're happy to fill in a spreadsheet yourself. Choose the $49 audit if you'd rather have it done for you.", True),

    # ---- roster
    ("roster", "What is the Founding Roster?",
     "It's the free waitlist. You get launch updates, early access information, the Free Trial Tracker, the Cancel & Refund Scripts, and the launch rate on any plan. No card, and it doesn't sign you up for a plan.", True),
    ("roster", "What is the Leak Test?",
     "A free 60-second quiz with 8 questions. It gives you a score and a first fix on screen, with no signup. The dollar figures are estimates based on your answers, not measurements of your accounts.", True),
    ("roster", "How do I get the Audit Kit free?",
     "Share your roster link. When 3 people join through it, the Audit Kit is emailed to you free. Your link is on the welcome page and in your welcome email.", True),
    ("roster", "I joined but didn't get an email.",
     "It usually arrives within a few minutes from daniel@subastian.us. Check Promotions and spam. If it isn't there, email daniel@subastian.us.", True),

    # ---- refunds
    ("refunds", "Can I get a refund?",
     "Yes. The Audit Kit and the done-for-you audit can be refunded in full within 30 days of payment, no questions asked. When monthly plans open, your first payment can be refunded within 60 days, once per customer.", True),
    ("refunds", "How do I ask for a refund?",
     "Email daniel@subastian.us from the address you used to buy, or reply to your receipt. The money goes back to your original payment method and can take 5 to 10 business days to appear.", True),
    ("refunds", "How will I cancel a Subastian plan?",
     "Once plans open, you can cancel anytime from Billing in your account. You keep access until the end of the period you've paid for.", True),
    ("refunds", "Can I get a refund from another company through Subastian?",
     "No. Subastian can't refund or dispute another company's charge. Contact that company. The free Cancel & Refund Scripts can help with the wording.", True),

    # ---- privacy
    ("privacy", "Is my subscription data private?",
     "Yes. Other customers can't see your list. Subastian doesn't sell your data or share your list with the companies you subscribe to.", True),
    ("privacy", "What happens to what I type to Ask Subastian?",
     "Ask Subastian is an AI assistant. Your question is sent to Anthropic, the company behind the AI, to write the answer. If you're signed in, a summary of your tracked tools goes with it. We keep questions and answers for up to 90 days to improve our answers. Don't type passwords or card numbers.", True),
    ("privacy", "How do I delete my data?",
     "Email daniel@subastian.us from your account email. It's deleted within 30 days of a verified request, except records that have to be kept for tax or legal reasons.", True),

    # ---- partners
    ("partners", "What do partners earn?",
     "The planned offer is 40% of every payment from customers you refer, for as long as they stay subscribed. Nothing is paid before launch, and earnings aren't guaranteed.", True),
    ("partners", "When do partners get paid?",
     "The payout schedule, minimum and payment method will be in the final partner terms, sent to approved partners before launch.", True),
    ("partners", "How do I become a partner?",
     "Apply free at subastian.us/partners. Once you're approved, your Partner Launch Kit arrives by email.", True),

    # ---- contact
    ("contact", "How do I reach a person?",
     "Email daniel@subastian.us. Daniel reads every email.", True),
    ("contact", "I can't sign in to the app.",
     "The app is in a private early build and isn't open to the public yet. If you already have an account, choose \"Email me a sign-in link instead\" on the sign-in page and check spam for the email. Still stuck? Email daniel@subastian.us.", True),
]
