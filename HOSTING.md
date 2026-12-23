# VaultMM from your phone

The local editor and hosted site have separate databases. Keep using the local editor until the hosted setup is ready. Do not expose the development server to the internet.

## 1. Create private resources

1. Create a PostgreSQL project in [Neon](https://console.neon.tech/). In **Connect**, copy the pooled URL for runtime and the direct URL for migrations. Use the same branch, role and database for both, keeping SSL enabled.
2. Create a private [Cloudflare R2 bucket](https://dash.cloudflare.com/) with public access disabled. Create [S3 credentials](https://developers.cloudflare.com/r2/api/tokens/) with Object Read & Write scoped to that bucket. The server handles uploads, so there is no browser PUT or public bucket policy.
3. Put the values from [.env.example](.env.example) into the ignored `.env.local` file. Preserve any existing settings. Keep credentials out of chat, source control and client variables.

| Variable               | Value                                                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| BETTER_AUTH_URL        | Exact site origin, including HTTPS. For local testing use http://127.0.0.1:3000                                                             |
| BETTER_AUTH_SECRET     | Random server secret of at least 32 characters. Generate with node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))" |
| VAULT_OWNER_EMAIL      | The single email address authorized for administration                                                                                      |
| DATABASE_URL           | Neon pooled connection string                                                                                                               |
| MIGRATION_DATABASE_URL | Direct connection string for local commands only                                                                                            |
| R2_ACCOUNT_ID          | Cloudflare account ID                                                                                                                       |
| R2_BUCKET              | Private bucket name                                                                                                                         |
| R2_ACCESS_KEY_ID       | Bucket credential access key ID                                                                                                             |
| R2_SECRET_ACCESS_KEY   | Matching secret access key                                                                                                                  |

The server uses Drizzle for catalog queries and Better Auth for email and password sessions. The website has no registration endpoint. Keep the database URLs and secret server-side.

## 2. Create tables and copy existing entries

Stop the local server before copying. Make a backup of the entire `vault-data/` folder. Use Node 24 from the repository root.

```powershell
corepack.cmd pnpm db:hosted
corepack.cmd pnpm db:owner
corepack.cmd pnpm db:copy
```

The first command applies catalog and authentication migrations. For the second, temporarily set `VAULT_SETUP_PASSWORD` in `.env.local` to a unique password of at least 12 characters. Remove that line immediately after creating the owner. Only run this once. Run the third command if you have existing local records. It requires an empty hosted catalog, copies private notes and publication flags, keeps IDs and verifies each uploaded WebP by SHA-256 before inserting records. A failed transfer can leave unreferenced private objects. Keep the backup and check the hosted entries and photos before retiring the local database. There is no ongoing sync. Keep original photography separately.

## 3. Deploy and verify

Deploy the Next.js project on [Vercel](https://vercel.com/new) with the eight runtime settings above, using the deployed origin for `BETTER_AUTH_URL`. Never deploy `VAULT_SETUP_PASSWORD`. Keep `MIGRATION_DATABASE_URL` local. Use HTTPS and avoid sharing production credentials with untrusted preview branches.

- Open `/admin` on your phone. Sign in and check the migrated entries. Better Auth stores sessions in Neon. If an edit runs long, reauthenticate in a new tab and retry the save.
- Save a draft with a front photo and a private note. Check in a signed-out browser that the draft, photo preview and note are inaccessible.
- Publish the album, confirm the artwork and tracklist on `/collection`, then check that the private note is still absent. Sign out and verify that the editor requires sign-in.
- Photos are uploaded individually. Choose JPEG, PNG or WebP files up to 12 MB each. Large photos are resized in the browser first. Convert HEIC originals to JPEG if the phone does not do so automatically.
- Signed image links expire after two minutes. Anyone with a link can use it until it expires. Abandoned uploads stay private. Run `corepack.cmd pnpm db:clean` to remove staged images older than 24 hours. Back up PostgreSQL and R2 independently.
