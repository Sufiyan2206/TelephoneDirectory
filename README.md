# TelephoneDirectory
Telephone Directory of MS Branches

## Shared editing

The directory is loaded from `directory.json`. Deploying the site on Vercel requires these environment variables so authorized edits can update the JSON file:

- `GITHUB_TOKEN`: a GitHub fine-grained token with read/write access to `directory.json`
- `GITHUB_REPO`: repository in `owner/repository` format
- `GITHUB_BRANCH`: branch containing the site, normally `main`

The edit API verifies the authorized email again on the server before writing the file. Keep these environment variables private in Vercel.
