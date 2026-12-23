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

async function readGithubDirectory() {
    const token = process.env.GITHUB_TOKEN;
    const repo = process.env.GITHUB_REPO;
    const branch = process.env.GITHUB_BRANCH || "main";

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
        throw new Error("Could not read directory.json from GitHub");
    }

    const file = await response.json();
    return JSON.parse(Buffer.from(file.content, "base64").toString("utf8"));
}

async function writeGithubDirectory(directory) {
    const token = process.env.GITHUB_TOKEN;
    const repo = process.env.GITHUB_REPO;
    const branch = process.env.GITHUB_BRANCH || "main";

    if (!token || !repo) {
        throw new Error("GITHUB_TOKEN and GITHUB_REPO must be configured");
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
        throw new Error("Could not read the current directory.json");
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
        const details = await putResponse.text();
        throw new Error(`Could not update directory.json: ${details}`);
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
