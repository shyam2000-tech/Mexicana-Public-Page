# MEXICANA — Maintenance, Backup & Operations Guide

MEXICANA is designed for simple, low-cost ongoing maintenance by a single administrator. Routine posts, photos, videos, gang members, albums, and website copy/branding can all be updated directly inside `/admin` without modifying code or redeploying the website.

---

## 1. Accessing Core Consoles

- **Firebase Console**: Open `https://console.firebase.google.com/` and select project **`mexicana-3ed00`**.
  - **Authentication -> Users**: View or manage the single authorized administrator account.
  - **Firestore Database (`(default)`)**: View live `posts`, `members`, `albums`, `settings`, and `admins` collections, inspect **Rules**, and review **Indexes**.
- **Cloudinary Console**: Open `https://console.cloudinary.com/` and select cloud **`dqpews9xk`**.
  - **Media Library -> `mexicana/`**: Browse organized subfolders (`posts/images`, `posts/videos`, `members`, `albums`, `branding`).
  - **Dashboard / Reports**: Monitor monthly credits, storage, bandwidth, and transformations.

---

## 2. Monitoring Usage & Costs

### Cloud Firestore
- Open **Firebase Console -> Firestore Database -> Usage**.
- Monitor daily **Reads**, **Writes**, **Deletes**, and **Stored Data**.
- MEXICANA uses paginated queries, 60–120s client caching, and `getCountFromServer()` for the admin dashboard to keep read counts low for a small friendship group.
- Ensure all composite indexes defined in `firestore.indexes.json` remain active so filtered queries never fall back to larger reads.

### Cloudinary
- Open **Cloudinary Console -> Dashboard** and **Reports**.
- Review **Storage**, **Bandwidth**, and **Transformations** against your plan's monthly credit limit (Cloudinary Free plans have finite monthly credits — storage, bandwidth, and transformations are NOT unlimited).
- MEXICANA standardizes thumbnail widths (`400`, `800`, `1200`), applies `f_auto,q_auto`, derives lightweight video poster thumbnails instead of preloading videos, and cleans up unreferenced assets when posts/photos are deleted or replaced.
- Periodically check the `mexicana/` folder in Cloudinary Media Library for any orphaned assets left behind by interrupted uploads and remove unused files if needed.

---

## 3. Managing the Single Administrator Account

- **Resetting the Administrator Password**:
  1. Open **Firebase Console -> Authentication -> Users**.
  2. Locate the authorized administrator account and select the overflow menu (`...`) -> **Reset password** (sends a secure password reset link via Firebase Authentication).
  3. Because the UID stays identical, `ADMIN_UID` and `/admins/{ADMIN_UID}` continue working automatically.
- **Revoking Active Sessions / Compromised Account**:
  - Resetting the password or disabling the user in Firebase Authentication immediately blocks new privileged API operations (the server checks live account validity via Firebase Auth).
- **Changing the Authorized Administrator UID**:
  1. Update `ADMIN_UID` in **Google AI Studio -> Settings -> Secrets**.
  2. Update `/admins/{NEW_ADMIN_UID}` in Firestore (`uid: "<NEW_ADMIN_UID>"`, `isAdmin: true`) and remove the previous `/admins/{OLD_ADMIN_UID}` document.
  3. Redeploy/restart the app so the server loads the new `ADMIN_UID`.

---

## 4. Rotating Cloudinary Credentials

Rotate `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` immediately if they were ever exposed in chat logs, screenshots, or local files:
1. Open **Cloudinary Console -> Settings -> Access Keys**.
2. Click **Generate New Access Key** to create a fresh API Key and API Secret.
3. Open **Google AI Studio -> Settings -> Secrets** and update `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`.
4. Restart or redeploy the application and verify `/api/health` returns `"cloudinaryConfigured": true`, then test a small image upload in `/admin`.
5. Return to **Cloudinary Console -> Settings -> Access Keys** and delete/revoke the old compromised API key.

---

## 5. Backing Up Firestore Data & Original Media

### Firestore Backups
- **Blaze (pay-as-you-go) plan**: Use **Google Cloud Console -> Firestore -> Import/Export** (or `gcloud firestore export gs://<your-backup-bucket>`) on a monthly schedule or before major changes.
- **Spark (free) plan**: Periodically export or archive JSON snapshots using an authorized local admin script or review important document text manually.

### Preserving Original Photographs & Videos
- Keep an offline or cloud drive archive (e.g., Google Drive or external drive) of original full-resolution photos and raw videos before uploading to MEXICANA.
- Cloudinary stores web-optimized assets for fast public delivery, not as a sole long-term personal backup.
- Note on media privacy: Unpublished drafts use Cloudinary `authenticated` delivery so they are not publicly accessible. However, once a photograph or video has been published publicly or downloaded by visitors, copies outside Cloudinary cannot be recalled even if later unpublished or deleted.

### Recovering from Accidental Deletion
- If a post, member, or album is deleted accidentally, restore the document from your latest Firestore export or recreate it through `/admin` and re-upload the preserved original media.

---

## 6. Redeploying After Code Changes

- **Content updates**: Never require redeployment — simply edit inside `/admin`.
- **Code or configuration updates**:
  1. Verify required secrets are set in **Google AI Studio -> Settings -> Secrets**:
     - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`
     - `ADMIN_UID`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  2. Confirm your production domain is listed under **Firebase Console -> Authentication -> Settings -> Authorized domains**.
  3. Run `npm run lint` (`tsc --noEmit`), automated tests, and `npm run build`.
  4. Publish through Google AI Studio so both the built frontend (`dist/`) and the Node.js/Express server (`server.ts`, started via `npm start`) run together on port `3000`.
