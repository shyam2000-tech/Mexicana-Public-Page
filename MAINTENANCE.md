# MEXICANA — Maintenance, Backup & Operations Guide

MEXICANA is designed for simple, low-cost ongoing maintenance by a single administrator. Routine posts, photos, videos, gang members, albums, and website copy/branding will be managed directly inside `/admin` once MongoDB integration and replacement authentication are completed.

---

## 1. Accessing Core Consoles

- **Cloudinary Console**: Open `https://console.cloudinary.com/` and select your configured cloud.
  - **Media Library -> `mexicana/`**: Browse organized subfolders (`posts/images`, `posts/videos`, `members`, `albums`, `branding`).
  - **Dashboard / Reports**: Monitor monthly credits, storage, bandwidth, and transformations.
- **Database & Admin Authentication**:
  - Preparing for MongoDB integration (next phase).

---

## 2. Monitoring Usage & Costs

### Cloudinary
- Open **Cloudinary Console -> Dashboard** and **Reports**.
- Review **Storage**, **Bandwidth**, and **Transformations** against your plan's monthly credit limit (Cloudinary Free plans have finite monthly credits — storage, bandwidth, and transformations are NOT unlimited).
- MEXICANA standardizes thumbnail widths (`400`, `800`, `1200`), applies `f_auto,q_auto`, derives lightweight video poster thumbnails instead of preloading videos, and cleans up unreferenced assets when posts/photos are deleted or replaced.
- Periodically check the `mexicana/` folder in Cloudinary Media Library for any orphaned assets left behind by interrupted uploads and remove unused files if needed.

---

## 3. Environment & Security Hygiene

- Never commit `.env` or secret keys (`CLOUDINARY_API_SECRET`) to version control.
- Rotate Cloudinary API keys in **Cloudinary Console -> Settings -> Access Keys** if they are ever exposed.
- Keep `VITE_USE_MOCK_DATA="false"` in production.
