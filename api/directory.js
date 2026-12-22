const fs = require("node:fs/promises");
const path = require("node:path");

const FILE_PATH = "directory.json";

function getConfig() {
    const token = process.env.GITHUB_TOKEN;
    const repository =
        process.env.GITHUB_REPOSITORY ||
        (process.env.VERCEL_GIT_REPO_OWNER && process.env.VERCEL_GIT_REPO_SLUG
            ? `${process.env.VERCEL_GIT_REPO_OWNER}/${process.env.VERCEL_GIT_REPO_SLUG}`
            : "");
    const [owner, repo] = repository.split("/");

    if (!token || !owner || !repo) {
        return null;
    }

    return {
        token,
        owner,
        repo,
        branch: process.env.GITHUB_BRANCH || "main"
    };
}

async function readFile(config) {
    const url =
        `https://api.github.com/repos/${config.owner}/${config.repo}/contents/` +
        `${FILE_PATH}?ref=${encodeURIComponent(config.branch)}`;

    const response = await fetch(url, {
        headers: {
            Authorization: `Bearer ${config.token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"
        },
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error(`Could not read directory.json (${response.status})`);
    }

    const file = await response.json();
    return {
        data: JSON.parse(Buffer.from(file.content, "base64").toString("utf8")),
        sha: file.sha
    };
}

async function readLocalFile() {
    const file = await fs.readFile(path.join(process.cwd(), FILE_PATH), "utf8");
    return { data: JSON.parse(file), sha: null };
}

async function writeFile(config, directory) {
    const current = await readFile(config);
    const url =
        `https://api.github.com/repos/${config.owner}/${config.repo}/contents/` +
        FILE_PATH;
    const content = Buffer.from(
        `${JSON.stringify(directory, null, 2)}\n`,
        "utf8"
    ).toString("base64");

    const response = await fetch(url, {
        method: "PUT",
        headers: {
            Authorization: `Bearer ${config.token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            message: "Update telephone directory",
            content,
            sha: current.sha,
            branch: config.branch
        })
    });

    if (!response.ok) {
        const details = await response.text();
        throw new Error(
            `Could not update directory.json (${response.status}): ${details}`
        );
    }
}

module.exports = async function handler(request, response) {
    try {
        const config = getConfig();

        if (request.method === "GET") {
            const result = config ? await readFile(config) : await readLocalFile();
            return response.status(200).json(result.data);
        }

        if (request.method === "PUT") {
            if (!config) {
                return response.status(503).json({
                    error: "GITHUB_TOKEN is missing. Add it to Vercel and redeploy."
                });
            }

            let directory = request.body;
            if (typeof directory === "string") {
                directory = JSON.parse(directory);
            }
            if (!Array.isArray(directory)) {
                return response.status(400).json({
                    error: "directory.json must contain an array"
                });
            }

            await writeFile(config, directory);
            return response.status(200).json({ ok: true });
        }

        response.setHeader("Allow", "GET, PUT");
        return response.status(405).json({ error: "Method not allowed" });
    } catch (error) {
        console.error("Directory API error:", error);
        return response.status(500).json({
            error: error instanceof Error ? error.message : "Directory API failed"
        });
    }
};
