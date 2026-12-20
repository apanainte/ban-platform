# Email texts

The platform's emails ([PRD.md](PRD.md), R22), word for word. The code uses these texts as they are. Only the `{{placeholders}}` change.

They follow the tone and content of BAN's own email templates (the "Email Templates" folder in BAN's shared drive, read on 2026-12-05). Left out on purpose:
- **passwords:** sign-in is a magic link (R7);
- **bank details:** payment is Stripe; bank transfers are recorded by an admin (R6);
- **any grace period:** access ends on the end date;
- **board members' names;**
- **BAN's LinkedIn page:** no confirmed address yet, so the welcome email has no LinkedIn step;
- **the @bestalumni.net account, Slack and calendar steps:** still open with the board.

Before go-live, the board can change the wording here. The code then follows.

## Placeholders

| Placeholder | Value |
|---|---|
| `{{name}}` | The person's first name, as they typed it (R26) |
| `{{end_date}}` | The membership end date, written like `5 December 2027` (UTC) |
| `{{sign_in_link}}` | `NEXT_PUBLIC_SITE_URL` + `/sign-in`. It is also the way to pay (R5) and to renew (R8): the person signs in and sees the right page |
| `{{magic_link}}` | The one-time confirm link: `NEXT_PUBLIC_SITE_URL` + `/auth/confirm?token_hash=…&type=magiclink`. It is the link in the sign-in email, not the sign-in page |
| `{{add_email_link}}` | The one-use link in the add-email message: `NEXT_PUBLIC_SITE_URL` + `/add-email?token=…`, valid for 24 hours (R33) |
| `{{contact_email}}` | One constant in the code: `contactus@bestalumni.net`, the address on the old Google Form |

Every email ends with the same sign-off:

> Hugs and see you soon!
> Your lovely Board of BEST Alumni Network

The sign-off isn't repeated below, and the rejected email ends differently.

## 1. Application received (`application_received`, M2)

**Subject:** BEST Alumni Network - We received your application

Dear {{name}},

Thank you for applying to the BEST Alumni Network!

An admin will review your application soon. We look at every application by hand, so it can take a few days. We will write to you as soon as there is a decision.

Any questions? Write to {{contact_email}}.

## 2. Already applied (`already_applied`, M2)

**Subject:** BEST Alumni Network - Where your membership stands

Dear {{name}},

Someone, probably you, just sent the BAN application form with this email address. We already know this address, so we did not create a new application. Here is where things stand:

*One paragraph, chosen by the person's status:*

- **Under review:** Your application is still under review. We will write to you as soon as there is a decision.
- **Accepted, not paid yet:** Your application was accepted! One step is left to become a member: the yearly fee of €10. Sign in to pay: {{sign_in_link}}
- **Active member:** You are a member until {{end_date}}. Sign in to the members area: {{sign_in_link}}
- **Expired member:** Your membership ended on {{end_date}}. You can renew it anytime, with no need to apply again. Sign in to renew: {{sign_in_link}}
- **Rejected:** We already reviewed your application and were not able to accept it. If you think we got something wrong, write to {{contact_email}}.
- **Suspended or cancelled:** For questions about your membership, write to {{contact_email}}.

If you did not send the form, you can ignore this email.

## 3. Accepted (`accepted`, M2)

**Subject:** BEST Alumni Network - You're in! One step left

Dear {{name}},

Great news: your application to the BEST Alumni Network was accepted!

One step is left to become a member: the yearly fee of €10. Sign in with this email address and you will find the payment page: {{sign_in_link}}

No password is needed: we send you a sign-in link by email.

As soon as the payment goes through, you are a member, and we will send you everything you need to get started.

## 4. Rejected (`rejected`, M2)

**Subject:** BEST Alumni Network - About your application

Dear {{name}},

Thank you for your interest in the BEST Alumni Network.

We reviewed your application, and we are not able to accept it. BAN membership is for BEST alumni and for people closely connected to BEST.

If you think we got something wrong, for example because you were active in a BEST local group, write to {{contact_email}} and tell us more.

Kind regards,
The Board of BEST Alumni Network

## 5. Welcome (`welcome`, M3)

**Subject:** BEST Alumni Network - Welcome to BAN!

Dear {{name}},

Welcome to BAN, we are thrilled to have you with us!

BAN is your place to connect with like-minded people, be inspired, and learn cool things for your grown-up life and your career :)

As a member you can:
- take part in online events: webinars, trainings and eCAMP discussions;
- meet other alumni at live meetings;
- become a mentor or find one;
- support BESTies and BEST as an organisation;
- vote at the General Assembly.

Your membership is valid until {{end_date}}.

Your first steps:
1. Sign in to the members area with this email address: {{sign_in_link}}. No password is needed: we send you a link.
2. Choose your mailing lists in the members area.
3. Join the BAN WhatsApp community: the link is in the members area.

Any questions? Write to {{contact_email}}.

## 6. Renewed (`renewed`, M3)

**Subject:** BEST Alumni Network - Thank you! Your membership is renewed

Dear {{name}},

We received your payment: your BAN membership is renewed until {{end_date}}.

Thank you for staying with us :)

How are you doing? We'd love to hear from you: are you happy with the events and projects, and is there something you would like BAN to do? Write to {{contact_email}}.

Your mailing lists and the WhatsApp community stay as they are. Members area: {{sign_in_link}}

## 7. Membership ended (`membership_ended`, M3)

**Subject:** BEST Alumni Network - Your membership has ended

Dear {{name}},

Your BAN membership ended on {{end_date}}. We are sad to see you go!

Your access to the members area has ended, and an admin will remove you from the members' mailing lists and the WhatsApp community.

You can come back anytime, with no need to apply again. Sign in to renew: {{sign_in_link}}

If you have already renewed, you can ignore this email.

See you somewhere in Europe!

## 8. Sign-in link (sent at once, not stored in the outbox, M7, R45)

**Subject:** BEST Alumni Network - Your sign-in link

Dear {{name}},

Use this link to sign in. It can be used once, and then it expires.

{{magic_link}}

Or type this code on the sign-in page: {{code}}

The link and the code work once, whichever you use first.

If you did not ask for this link, you can ignore this email.

## 9. Add an email (sent at once, not stored in the outbox, R33)

**Subject:** BEST Alumni Network - Confirm your new email

Dear {{name}},

You asked to add this address to your BEST Alumni Network account. Open this link within 24 hours to add it. It can be used once.

{{add_email_link}}

If you did not ask for this, you can ignore this email. The address is not added.
