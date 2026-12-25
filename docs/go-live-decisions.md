# The BAN members platform: a note for the board

## What it does today

The platform is built and works on a test website, with made-up people and test payments.

- People apply online. An admin accepts or rejects them.
- Accepted people pay the €10 yearly fee by card. Their membership then runs for one year, and the card is charged again each year.
- A member who pays by bank transfer is added by an admin.
- Members sign in with a link sent to their email. There are no passwords.
- Members can update their details, choose their mailing lists, and delete their account.
- Admins see who is a member today, until when, and who must be added to or removed from the mailing lists and WhatsApp.
- Emails (welcome, renewal, and so on) are sent automatically.

## The main point: membership follows the fee

The platform is built so that a member's status always follows their payments. When someone pays, they are a member for one more year. When they don't renew, they stop being a member on the day their year ends.

## What is still needed before real members use it

1. **Link the people who already pay through BAN's Stripe.** Members who already pay by card today must be matched to their record in the platform, so that their next payment counts.
2. **Bring in past payments,** so that each member starts with the right end date. This needs an export from BAN's Stripe account.
3. **Clean up the current members list** with the secretary and the treasurer. Some member numbers are given to two people, some emails appear twice, and some people are marked Active although their year has ended.
4. **Move to BAN's own accounts.** The test site runs on test accounts. The real one runs on BAN's Stripe, BAN's Google Workspace and BAN's web address, so that a new board can take it over like the Stripe account today.

The technical steps are listed in the deploy guide, for whoever does the move.

## Questions for the board

Each question has a recommended answer.

1. **Should a member keep access for a while after their year ends?** Today access stops the next day. *Recommended: yes, 30 days, with a reminder email, as the statutes' "Active (fees due)" suggests.*
2. **Which board members may do what in the admin area?** Today every admin can do everything. *Recommended: keep it that way at the start, with two or three admins.*
3. **Where does the platform live?** *Recommended: at members.bestalumni.net, with emails sent from a bestalumni.net address.*
4. **Free hosting with our own backups, or about €280 a year for a paid database with backups included?** *Recommended: free, run on BAN's Google Workspace, with a nightly copy of the data kept on BAN's Google Drive.* *Update, 2026-12-23: the IT team now proposes free until real members' data goes in, then the paid database (docs/ADR.md, ADR-032).*
5. **Who in BAN is responsible for data protection (GDPR)?** Members who are brought in from the current list gave their consent on the old form. *Recommended: name one board member, who also decides whether those members are asked to confirm their consent when they first sign in.*
6. **One fee for everyone?** *Recommended: yes, €10 a year, until the board decides otherwise.*
7. **How are members told about the new platform, and when?** *Recommended: one email from the board once the list is clean and a test with one board member has passed.*
