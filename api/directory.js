import fs from "node:fs/promises";
import path from "node:path";

const DIRECTORY_PATH = "directory.json";

function getGitHubConfig() {
    const token = process.env.GITHUB_TOKEN;
    const repository =
        process.env.GITHUB_REPOSITORY ||
        (process.env.GITHUB_OWNER && process.env.GITHUB_REPO
            ? `${process.env.GITHUB_OWNER}/${process.env.GITHUB_REPO}`
            : "");

    if (!token || !repository) {
        return null;
    }

    const [owner, repo] = repository.split("/");
    if (!owner || !repo) {
        return null;
    }

    return {
        token,
        owner,
        repo,
        branch: process.env.GITHUB_BRANCH || "main"
    };
}

async function readLocalDirectory() {
    const filePath = path.join(process.cwd(), DIRECTORY_PATH);
    return JSON.parse(await fs.readFile(filePath, "utf8"));
}

async function writeLocalDirectory(directory) {
    const filePath = path.join(process.cwd(), DIRECTORY_PATH);
    await fs.writeFile(filePath, `${JSON.stringify(directory, null, 2)}\n`, "utf8");
}

async function readGitHubDirectory(config) {
    const url =
        `https://api.github.com/repos/${config.owner}/${config.repo}/contents/` +
        `${DIRECTORY_PATH}?ref=${encodeURIComponent(config.branch)}`;

    const response = await fetch(url, {
        headers: {
            Authorization: `Bearer ${config.token}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28"
        },
        cache: "no-store"
    });

    if (response.status === 404) {
        throw new Error("directory.json was not found in the GitHub repository");
    }
    if (!response.ok) {
        throw new Error(`Could not read directory.json from GitHub (${response.status})`);
    }

    const file = await response.json();
    const json = Buffer.from(file.content, "base64").toString("utf8");
    return JSON.parse(json);
}

async function writeGitHubDirectory(config, directory) {
    const url =
        `https://api.github.com/repos/${config.owner}/${config.repo}/contents/` +
        DIRECTORY_PATH;

    const currentResponse = await fetch(
        `${url}?ref=${encodeURIComponent(config.branch)}`,
        {
            headers: {
                Authorization: `Bearer ${config.token}`,
                Accept: "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28"
            },
            cache: "no-store"
        }
    );

    if (!currentResponse.ok) {
        throw new Error(
            `Could not locate directory.json on GitHub (${currentResponse.status})`
        );
    }

    const currentFile = await currentResponse.json();
    const content = Buffer.from(
        `${JSON.stringify(directory, null, 2)}\n`,
        "utf8"
    ).toString("base64");

    const updateResponse = await fetch(url, {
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
            sha: currentFile.sha,
            branch: config.branch
        })
    });

    if (!updateResponse.ok) {
        const details = await updateResponse.text();
        throw new Error(
            `Could not update directory.json on GitHub (${updateResponse.status}): ${details}`
        );
    }
}

export default async function handler(request, response) {
    try {
        if (request.method === "GET") {
            const config = getGitHubConfig();
            const directory = config
                ? await readGitHubDirectory(config)
                : await readLocalDirectory();
            return response.status(200).json(directory);
        }

        if (request.method === "PUT") {
            let directory = request.body;
            if (typeof directory === "string") {
                directory = JSON.parse(directory);
            }

            if (!Array.isArray(directory)) {
                return response.status(400).json({ error: "Directory must be an array" });
            }

            const config = getGitHubConfig();
            if (config) {
                await writeGitHubDirectory(config, directory);
            } else {
                await writeLocalDirectory(directory);
            }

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
}
