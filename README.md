# TelephoneDirectory
Telephone Directory of MS Branches

## Shared edits on Vercel

Edits are stored in Vercel Blob so they are visible to every visitor.

1. Connect this repository/folder to Vercel.
2. In the Vercel project, open **Storage** and create a Blob store.
3. Connect the Blob store to the project. Vercel will add the required
   `BLOB_READ_WRITE_TOKEN` environment variable.
4. Redeploy the project.

Until the shared directory is saved for the first time, the page uses the
directory data in `index.html`. Local browser storage is used only as a cache.
