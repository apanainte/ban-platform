# Cleaning up the members list (M8, part 3)

A checklist for the BAN secretary and treasurer, so the real members list can be imported (R23) and linked to Stripe (R24, R25) at go-live. It holds **counts only**. Names, emails and member numbers stay in the members list on BAN's shared drive and never come into this repo, a pull request or a chat.

Source: Andrei's dry run of the importer on the "List of members" sheet, 2026-12-09: 330 rows, 245 pass the R23 checks.

## 1. Duplicate member numbers (secretary)

- 37 member numbers are given to two people each, which stops 74 rows.
- For each number: keep it for the person who joined first, give the other the next free number, and note the change in the sheet's Notes column.
- After the import, new numbers continue after the highest one (R23), so nothing must be reserved by hand.

## 2. Duplicate emails (secretary)

- 4 emails are used by two rows each, which stops 8 rows.
- For each: is it the same person twice (merge the rows) or two people sharing an address (ask one of them for their own)?

## 3. Active but expired (treasurer)

- 47 people are marked Active, or Active (fees due), with an end date in the past.
- The importer makes them expired members (R23): they keep their data and can renew, but can't sign in.
- For each, the treasurer checks whether they paid:
  - paid by Stripe: nothing to do by hand. The past payments step (R25) moves the end date forward from Stripe, and its report counts how many of these it fixed;
  - paid by bank transfer: write the new end date in the sheet, and the date and bank reference of the payment;
  - not paid: change the status to Suspended (did not pay), which the importer also reads as expired.

## 4. Smaller fixes the dry run reports

The dry run lists further rows by row number, with the reason: unreadable dates, a `@bestalumni.net` address in the personal column, a status the importer doesn't know, Suspended with a future end date. Andrei shares that report (row numbers and reasons only) with the secretary.

## 5. Check again

Andrei runs the dry run again on a fresh export after each round of fixes, and updates the counts here. The list is ready when every row passes, or the board has agreed to leave the remaining rows out.

## Order at go-live

1. This clean-up.
2. Import the list (R23).
3. Link Stripe customers (R24), then the admins settle the rows the script left out.
4. Import past payments (R25); the treasurer reads its report on differences between the sheet and Stripe.
