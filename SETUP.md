# Put MubkyPay online (demo money only)

You need a free Supabase account and your GitHub account.

## A. Supabase (the database)
1. Go to supabase.com and create a **New project**. Keep the database password private.
2. Open **SQL Editor > New query**. Paste all of `supabase/1-database.sql` and press **Run**.
3. Open **Edge Functions > Deploy a new function > Via Editor**.
   - Name it exactly `mubky`
   - Delete the sample code, paste all of `supabase/2-function.ts`, press **Deploy function**.
4. Open the `mubky` function's settings, turn **OFF** "Verify JWT with legacy secret", and save.
   The app has its own login. If you deploy again, check that it is still off.
5. Open **Edge Functions > Secrets** and add:
   - `ADMIN_NAME` = the admin name you want
   - `ADMIN_PASSWORD` = a strong password, 10 or more characters (not 12345678)
   - For a second admin, also add `ADMIN2_NAME` and `ADMIN2_PASSWORD`

## B. The website
1. Your Project URL is already in `website/superbase-config.js`.
   Never put a key there, and never send your secret keys in a chat.
2. In your GitHub repository choose **Add file > Upload files** and upload everything
   INSIDE the `website` folder (not the folder itself). Press **Commit changes**.
3. **Settings > Pages > Deploy from a branch > main > / (root) > Save**.
4. After a few minutes GitHub shows your link. The admin page is that link followed by `admin.html`.

## Test it
Register on two phones, then send from one to the other using the 58 account number.

## Good to know
- Accounts from the old offline app do not move over. Register again.
- Scheduled payments run when someone is using the app, so they can be late.
- You are logged out after 3 minutes without touching the app.
- Built for a small demo: up to 200 users, one database row. It is not fit for real money.
- Free Supabase projects can pause after a quiet period. Restore it from the dashboard.
- Anyone with your link can register, so share it only with people you choose.
