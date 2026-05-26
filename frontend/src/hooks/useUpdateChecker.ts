"use client";
import { useState, useEffect } from "react";
import axios from "axios";

const GITHUB_API =
  "https://api.github.com/repos/H1B0B0/twitch-Viewerbot/releases/latest";
const CURRENT_VERSION = process.env.NEXT_PUBLIC_REACT_APP_VERSION || "0.0.0";

interface GithubRelease {
  tag_name: string;
  html_url: string;
  body: string;
  assets: {
    browser_download_url: string;
    name: string;
  }[];
}

function isVersionNewer(latestVersion: string, currentVersion: string) {
  const latestParts = latestVersion.replace(/^v/, "").split(".").map(Number);
  const currentParts = currentVersion.replace(/^v/, "").split(".").map(Number);
  const length = Math.max(latestParts.length, currentParts.length);

  for (let index = 0; index < length; index += 1) {
    const latest = latestParts[index] || 0;
    const current = currentParts[index] || 0;

    if (latest > current) return true;
    if (latest < current) return false;
  }

  return false;
}

export function useUpdateChecker() {
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [latestVersion, setLatestVersion] = useState<GithubRelease | null>(
    null
  );

  useEffect(() => {
    const checkForUpdates = async () => {
      try {
        const response = await axios.get<GithubRelease>(GITHUB_API);
        const latest = response.data;

        const isNewer = isVersionNewer(latest.tag_name, CURRENT_VERSION);

        if (isNewer) {
          setUpdateAvailable(true);
          setLatestVersion(latest);
        }
      } catch (error) {
        console.error("Failed to check for updates:", error);
      }
    };

    checkForUpdates();
    const interval = setInterval(checkForUpdates, 24 * 60 * 60 * 1000);

    return () => clearInterval(interval);
  }, []);

  return { updateAvailable, latestVersion };
}
