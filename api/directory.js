const fs = require("fs");
const path = require("path");

const authorizedEmails = [
    "asfiya10@mseducation.academy",
    "sufiyan@mseducation.academy"
];

function jsonResponse(res, statusCode, body) {
    res.statusCode = statusCode;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(body));
}

function readLocalDirectory() {
    const filePath = path.join(process.cwd(), "directory.json");
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function githubConfig() {
    const token = (process.env.GITHUB_TOKEN || "").trim();
    // Accept "owner/repo" or a pasted repository URL.
    const repo = (process.env.GITHUB_REPO || "")
        .trim()
        .replace(/^https?:\/\/github\.com\//i, "")
        .replace(/\/+$/, "")
        .replace(/\.git$/i, "");
    const branch = (process.env.GITHUB_BRANCH || "").trim() || "main";
    return { token, repo, branch };
}

function githubError(action, status, repo, branch) {
    const hints = {
        401: "GITHUB_TOKEN is wrong or expired.",
        403: "The token lacks Contents: Read and write permission, or GitHub is limiting requests.",
        404: `directory.json was not found in ${repo} on branch ${branch}, or the token has no access to that repository.`,
        409: "The file changed while saving, or a branch rule blocked it. Reload and try again.",
        422: "GitHub rejected the update. Check GITHUB_BRANCH."
    };
    return new Error(`Could not ${action} directory.json (GitHub ${status}). ${hints[status] || ""}`.trim());
}

async function readGithubDirectory() {
    const { token, repo, branch } = githubConfig();

    if (!token || !repo) {
        return readLocalDirectory();
    }

    const response = await fetch(
        `https://api.github.com/repos/${repo}/contents/directory.json?ref=${encodeURIComponent(branch)}`,
        {
            headers: {
                Authorization: `Bearer ${token}`,
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28"
            }
        }
    );

    if (!response.ok) {
        throw githubError("read", response.status, repo, branch);
    }

    const file = await response.json();
    return JSON.parse(Buffer.from(file.content, "base64").toString("utf8"));
}

async function writeGithubDirectory(directory) {
    const { token, repo, branch } = githubConfig();

    if (!token || !repo) {
        const missing = [!token && "GITHUB_TOKEN", !repo && "GITHUB_REPO"].filter(Boolean);
        throw new Error(`Missing in Vercel environment variables: ${missing.join(", ")}. Add them, then redeploy.`);
    }

    const apiUrl = `https://api.github.com/repos/${repo}/contents/directory.json`;
    const getResponse = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, {
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"
        }
    });

    if (!getResponse.ok) {
        throw githubError("read", getResponse.status, repo, branch);
    }

    const currentFile = await getResponse.json();
    const putResponse = await fetch(apiUrl, {
        method: "PUT",
        headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            message: "Update telephone directory",
            content: Buffer.from(JSON.stringify(directory, null, 2) + "\n").toString("base64"),
            sha: currentFile.sha,
            branch
        })
    });

    if (!putResponse.ok) {
        console.error(await putResponse.text());
        throw githubError("update", putResponse.status, repo, branch);
    }
}

module.exports = async function handler(req, res) {
    if (req.method === "GET") {
        try {
            const directory = await readGithubDirectory();
            jsonResponse(res, 200, directory);
        } catch (error) {
            jsonResponse(res, 500, { error: error.message });
        }
        return;
    }

    if (req.method === "POST") {
        const email = String(req.body?.email || "").trim().toLowerCase();
        const directory = req.body?.directory;

        if (!authorizedEmails.includes(email)) {
            jsonResponse(res, 403, { error: "Not authorized to edit" });
            return;
        }

        if (!Array.isArray(directory)) {
            jsonResponse(res, 400, { error: "Directory data must be a JSON array" });
            return;
        }

        try {
            await writeGithubDirectory(directory);
            jsonResponse(res, 200, { success: true });
        } catch (error) {
            jsonResponse(res, 500, { error: error.message });
        }
        return;
    }

    res.setHeader("Allow", "GET, POST");
    jsonResponse(res, 405, { error: "Method not allowed" });
};
