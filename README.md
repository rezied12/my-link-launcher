# My Link Launcher

Desktop launcher for website and game links, with Supabase accounts, per-user
link storage, launch history, and an admin user/ban screen.

## Configure Supabase

1. Create a Supabase project.
2. In the Supabase SQL Editor, run `supabase/schema.sql`.
3. Copy the Project URL and the **publishable/anon key** into `src/config.js`.
   Do not put a `service_role` key in the desktop app.
4. In Supabase Authentication settings, enable email/password sign-up. If email
   confirmation is enabled, users must confirm their email before signing in.
5. After creating your account in the app, promote that account to admin in the
   SQL Editor, replacing the email:

   ```sql
   update public.profiles
   set role = 'admin'
   where id = (select id from auth.users where email = 'your-admin@email.com');
   ```

The app records account usernames, saved link names and URLs, and the time/name/URL
of each link opened. Cover images selected by users are uploaded to the public
Supabase Storage bucket, with a 5 MB limit and PNG/JPG/WEBP/GIF content types.
Users can access only their own records; admins can inspect user records and
ban/unban accounts. Bans are enforced by Supabase row-level security and the
app's account check.

If the database schema was already installed, run the updated
`supabase/schema.sql` again to add the cover-image column, bucket, and storage
policies before using cover uploads.

## Run

```bash
npm install
npm start
```

## Build Windows installer

```bash
npm run build
```

The installer is created in `dist/`.

## Automatic updates

The packaged Windows app checks GitHub Releases on startup, downloads a newer
release automatically, and offers to restart to install it. If the user chooses
Later, the downloaded update installs when the app is next closed.

To publish an update, increment `version` in `package.json` (and synchronize the
lockfile), then push a matching version tag such as `v1.0.2`. The
`.github/workflows/release.yml` workflow builds the NSIS installer and publishes
the release assets and `latest.yml` used by the updater. The repository must stay
public for the app's unauthenticated updater to download releases.

The first release that includes the updater must be installed manually; earlier
portable ZIP builds do not contain the updater code and cannot update themselves.
