# TelephoneDirectory
Telephone Directory of MS Branches

## Shared edits on Vercel

Edits are stored in the `directory.json` file and are visible to every visitor.

1. Commit `directory.json` to the repository.
2. In Vercel, add these environment variables:
   - `GITHUB_TOKEN`: a GitHub fine-grained personal access token with read/write access to `directory.json`
   - `GITHUB_REPOSITORY`: for example `owner/telephone-directory`
   - `GITHUB_BRANCH`: usually `main`
3. Redeploy the project.

Until the shared directory is saved for the first time, the page uses the
directory data in `index.html`. Local browser storage is used only as a cache.
