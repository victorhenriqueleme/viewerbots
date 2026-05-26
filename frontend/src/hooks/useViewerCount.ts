import { useState, useEffect, useRef } from "react";
import { getViewerCount } from "../app/functions/TwitchAPI";

export function useViewerCount(username: string | undefined) {
  const [viewerCount, setViewerCount] = useState(0);
  const [previousCount, setPreviousCount] = useState(0);
  const [lastUpdate, setLastUpdate] = useState<Date>();
  const latestCount = useRef(0);

  useEffect(() => {
    if (!username) return;

    const fetchViewerCount = async () => {
      const count = await getViewerCount(username);
      setPreviousCount(latestCount.current);
      latestCount.current = count;
      setViewerCount(count);
      setLastUpdate(new Date());
    };

    fetchViewerCount();
    const interval = setInterval(fetchViewerCount, 2000);

    return () => {
      clearInterval(interval);
    };
  }, [username]);

  return { viewerCount, previousCount, lastUpdate };
}
