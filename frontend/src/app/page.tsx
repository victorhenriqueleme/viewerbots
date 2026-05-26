"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Input,
  Select,
  SelectItem,
} from "@heroui/react";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";
import { StatCard } from "../components/StatCard";
import { useGetProfile, logout } from "./functions/UserAPI";
import { useViewerCount } from "../hooks/useViewerCount";
import { ViewerStatCard } from "../components/ViewerStatCard";
import { getBotStats } from "./functions/BotAPI";
import {
  ProxyDiagnosticsResponse,
  runProxyDiagnostics,
} from "./functions/ProxySourcesAPI";
import { ProxyProvider, ProxyProviderInput } from "./functions/AdminAPI";
import {
  createUserProxyProvider,
  deleteUserProxyProvider,
  getUserProxyProviders,
} from "./functions/UserProxyProvidersAPI";
import { SystemMetrics } from "../components/SystemMetrics";
import { StatusBanner } from "../components/StatusBanner";
import { LiveChannelPanel } from "../components/LiveChannelPanel";
import {
  platformLabels,
  StreamingPlatform,
} from "./functions/StreamingPlatforms";

interface MetricData {
  label: string;
  value: number;
  color: string;
  unit: string;
  history: number[];
  maxValue: number;
}

interface DashboardStats {
  request_count?: number;
  status?: {
    state: string;
    message: string;
    proxy_count: number;
    proxy_loading_progress: number;
    startup_progress: number;
  };
  system_metrics?: {
    cpu?: number;
    memory?: number;
    network_up?: number;
    network_down?: number;
  };
}

const emptyMetricHistory: number[] = [];

export default function ViewerDashboard() {
  const { data: profile } = useGetProfile();
  const [platform, setPlatform] = useState<StreamingPlatform>("twitch");
  const [channelName, setChannelName] = useState("");
  const [userProviders, setUserProviders] = useState<ProxyProvider[]>([]);
  const [newProvider, setNewProvider] = useState<ProxyProviderInput>({
    name: "",
    url: "",
    auth_type: "none",
    auth_header_name: "",
    username: "",
    secret: "",
    enabled: true,
    timeout_seconds: 8,
  });
  const [stats, setStats] = useState({
    requestCount: 0,
    apiChecks: 0,
  });
  const [proxySources, setProxySources] =
    useState<ProxyDiagnosticsResponse | null>(null);
  const [isRunningDiagnostics, setIsRunningDiagnostics] = useState(false);
  const [status, setStatus] = useState({
    state: "disabled",
    message: "Automation is disabled in the supported dashboard runtime.",
    proxy_count: 0,
    proxy_loading_progress: 0,
    startup_progress: 0,
  });
  const [systemMetrics, setSystemMetrics] = useState<{
    cpu: MetricData;
    memory: MetricData;
    network_up: MetricData;
    network_down: MetricData;
  }>({
    cpu: {
      label: "CPU Usage",
      value: 0,
      color: "#2563eb",
      unit: "%",
      history: emptyMetricHistory,
      maxValue: 100,
    },
    memory: {
      label: "Memory Usage",
      value: 0,
      color: "#059669",
      unit: "%",
      history: emptyMetricHistory,
      maxValue: 100,
    },
    network_up: {
      label: "Upload",
      value: 0,
      color: "#7c3aed",
      unit: "MB/s",
      history: emptyMetricHistory,
      maxValue: 10,
    },
    network_down: {
      label: "Download",
      value: 0,
      color: "#dc2626",
      unit: "MB/s",
      history: emptyMetricHistory,
      maxValue: 10,
    },
  });

  const monitoredChannel =
    platform === "twitch"
      ? channelName.trim() || profile?.user?.TwitchUsername || ""
      : "";
  const { viewerCount: currentViewers } = useViewerCount(monitoredChannel);

  const updateStats = useCallback(async () => {
    try {
      const dashboardStats = (await getBotStats()) as DashboardStats;
      const metrics = dashboardStats.system_metrics || {};

      setStats((previous) => ({
        requestCount: dashboardStats.request_count ?? previous.requestCount,
        apiChecks: previous.apiChecks + 1,
      }));

      if (dashboardStats.status) {
        setStatus(dashboardStats.status);
      }

      setSystemMetrics((previous) => {
        const updateMetric = (
          metric: MetricData,
          value: number | undefined
        ): MetricData => {
          const nextValue = typeof value === "number" ? value : metric.value;

          return {
            ...metric,
            value: nextValue,
            history: [...metric.history.slice(-29), nextValue],
          };
        };

        return {
          cpu: updateMetric(previous.cpu, metrics.cpu),
          memory: updateMetric(previous.memory, metrics.memory),
          network_up: updateMetric(
            previous.network_up,
            Number(Number(metrics.network_up || 0).toFixed(2))
          ),
          network_down: updateMetric(
            previous.network_down,
            Number(Number(metrics.network_down || 0).toFixed(2))
          ),
        };
      });
    } catch (error) {
      console.error("Failed to fetch dashboard stats:", error);
      setStatus({
        state: "error",
        message: "Unable to reach the dashboard API.",
        proxy_count: 0,
        proxy_loading_progress: 0,
        startup_progress: 0,
      });
    }
  }, []);

  useEffect(() => {
    updateStats();
    const intervalId = setInterval(updateStats, 3000);

    return () => clearInterval(intervalId);
  }, [updateStats]);

  useEffect(() => {
    if (profile?.user?.TwitchUsername && !channelName) {
      setChannelName(profile.user.TwitchUsername);
    }
  }, [profile, channelName]);

  useEffect(() => {
    if (!profile) {
      return;
    }

    const updateProxySources = async () => {
      try {
        const [sourceResponse, providerResponse] = await Promise.all([
          runProxyDiagnostics(),
          getUserProxyProviders(),
        ]);
        setProxySources(sourceResponse);
        setUserProviders(providerResponse.providers);
      } catch (error) {
        console.error("Failed to fetch proxy source inventory:", error);
      }
    };

    updateProxySources();
    const intervalId = setInterval(updateProxySources, 60_000);

    return () => clearInterval(intervalId);
  }, [profile]);

  const handleLogout = async () => {
    try {
      await logout();
      toast.success("Logged out successfully.");
      window.location.href = "/login";
    } catch (error) {
      toast.error("Failed to logout.");
      console.error("Logout error:", error);
    }
  };

  const reloadUserProviders = async () => {
    const [sourceResponse, providerResponse] = await Promise.all([
      runProxyDiagnostics(),
      getUserProxyProviders(),
    ]);
    setProxySources(sourceResponse);
    setUserProviders(providerResponse.providers);
  };

  const handleCreateProvider = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    try {
      await createUserProxyProvider(newProvider);
      await reloadUserProviders();
      setNewProvider({
        name: "",
        url: "",
        auth_type: "none",
        auth_header_name: "",
        username: "",
        secret: "",
        enabled: true,
        timeout_seconds: 8,
      });
      toast.success("Proxy provider saved.");
    } catch (error) {
      toast.error("Failed to save proxy provider.");
      console.error("Create proxy provider error:", error);
    }
  };

  const handleDeleteProvider = async (providerId: number) => {
    try {
      await deleteUserProxyProvider(providerId);
      await reloadUserProviders();
      toast.success("Proxy provider deleted.");
    } catch (error) {
      toast.error("Failed to delete proxy provider.");
      console.error("Delete proxy provider error:", error);
    }
  };

  const handleRunDiagnostics = async () => {
    setIsRunningDiagnostics(true);

    try {
      const diagnostics = await runProxyDiagnostics();
      setProxySources(diagnostics);
      toast.success(
        `Diagnostics completed in ${diagnostics.duration_ms}ms.`
      );
    } catch (error) {
      toast.error("Failed to run proxy diagnostics.");
      console.error("Proxy diagnostics error:", error);
    } finally {
      setIsRunningDiagnostics(false);
    }
  };

  return (
    <div className="min-h-screen p-4 md:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <Card className="border-none bg-background/90 p-6 shadow-xl backdrop-blur-xl">
          <CardBody className="gap-5">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="space-y-2">
                <h1 className="text-4xl font-black text-default-900">
                  ViewerBot
                </h1>
                <p className="max-w-3xl text-base text-default-600">
                  Monitor streaming channels, API health, authorized proxy
                  providers, and host resource usage.
                </p>
              </div>
              {profile && (
                <div className="flex gap-2">
                  {profile.user.role === "admin" && (
                    <Button as="a" href="/admin" variant="bordered">
                      Admin
                    </Button>
                  )}
                  <Button
                    variant="bordered"
                    color="danger"
                    onPress={handleLogout}
                  >
                    Logout
                  </Button>
                </div>
              )}
            </div>
            {profile && (
              <p className="text-sm text-default-500">
                Signed in as {profile.user.username}
              </p>
            )}
          </CardBody>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-6">
            <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
              <CardHeader className="pb-2">
                <h2 className="text-2xl font-semibold text-default-900">
                  Channel Monitor
                </h2>
              </CardHeader>
              <CardBody className="space-y-5">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-[220px_1fr]">
                  <Select
                    label="Platform"
                    selectedKeys={[platform]}
                    onSelectionChange={(keys) => {
                      const [selectedPlatform] = Array.from(keys);
                      if (
                        selectedPlatform === "twitch" ||
                        selectedPlatform === "kick" ||
                        selectedPlatform === "youtube" ||
                        selectedPlatform === "tiktok"
                      ) {
                        setPlatform(selectedPlatform);
                      }
                    }}
                  >
                    <SelectItem key="twitch">Twitch</SelectItem>
                    <SelectItem key="kick">Kick</SelectItem>
                    <SelectItem key="youtube">YouTube</SelectItem>
                    <SelectItem key="tiktok">TikTok</SelectItem>
                  </Select>
                  <Input
                    label="Channel Name"
                    value={channelName}
                    placeholder={`Enter a ${platformLabels[platform]} channel or live URL`}
                    onChange={(event) => setChannelName(event.target.value)}
                  />
                </div>
                {platform !== "twitch" && (
                  <p className="text-sm text-default-500">
                    Live viewer count integration for {platform} is prepared in
                    the UI but not connected yet.
                  </p>
                )}
                <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                  <ViewerStatCard value={currentViewers} />
                  <StatCard
                    title="API Checks"
                    value={stats.apiChecks}
                    useAnimation={false}
                  />
                  <StatCard
                    title="Requests"
                    value={stats.requestCount}
                    useAnimation={false}
                  />
                </div>
              </CardBody>
            </Card>

            <LiveChannelPanel
              platform={platform}
              channelInput={
                channelName.trim() || profile?.user?.TwitchUsername || ""
              }
            />

            <StatusBanner status={status} />

            <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
              <CardHeader className="pb-2">
                <h2 className="text-2xl font-semibold text-default-900">
                  Runtime Policy
                </h2>
              </CardHeader>
              <CardBody className="space-y-3 text-sm text-default-600">
                <p>
                  The maintained Docker runtime exposes monitoring, health, and
                  demo account endpoints only.
                </p>
                <p>
                  Automation that manipulates third-party platform metrics is
                  intentionally not wired into this API.
                </p>
              </CardBody>
            </Card>

            <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
              <CardHeader className="flex items-center justify-between gap-3 pb-2">
                <div>
                  <h2 className="text-2xl font-semibold text-default-900">
                    Proxy Providers
                  </h2>
                  <p className="text-sm text-default-500">
                    Authorized providers only. No public proxy scraping.
                  </p>
                </div>
                <Button
                  variant="bordered"
                  onPress={handleRunDiagnostics}
                  isLoading={isRunningDiagnostics}
                >
                  Run Diagnostics
                </Button>
              </CardHeader>
              <CardBody className="space-y-4">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <StatCard
                    title="Sources"
                    value={proxySources?.configured_sources ?? 0}
                    useAnimation={false}
                  />
                  <StatCard
                    title="Healthy"
                    value={proxySources?.healthy_sources ?? 0}
                    total={proxySources?.configured_sources || undefined}
                    useAnimation={false}
                  />
                  <StatCard
                    title="Unique Entries"
                    value={proxySources?.total_unique_entries ?? 0}
                    useAnimation={false}
                  />
                </div>

                {proxySources && (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <StatCard
                      title="Healthy Checks"
                      value={proxySources.healthy_sources}
                      total={proxySources.configured_sources || undefined}
                      useAnimation={false}
                    />
                    <StatCard
                      title="Failed Checks"
                      value={proxySources.unhealthy_sources}
                      total={proxySources.configured_sources || undefined}
                      useAnimation={false}
                    />
                    <StatCard
                      title="Latency"
                      value={proxySources.duration_ms}
                      useAnimation={false}
                    />
                  </div>
                )}

                {proxySources?.tested_at && (
                  <p className="text-xs text-default-500">
                    Last diagnostic run at{" "}
                    {new Date(proxySources.tested_at).toLocaleString()}.
                  </p>
                )}

                {!proxySources?.sources.length ? (
                  <p className="text-sm text-default-500">
                    No enabled proxy providers configured for your account.
                  </p>
                ) : (
                  <div className="divide-y divide-default-200 overflow-hidden rounded-lg border border-default-200">
                    {proxySources.sources.map((source) => (
                      <div
                        key={`${source.name}-${source.url}`}
                        className="grid gap-2 p-4 text-sm md:grid-cols-[1fr_auto]"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-default-900">
                            {source.name}
                          </p>
                          <p className="truncate text-default-500">
                            {source.url}
                          </p>
                          {source.error && (
                            <p className="mt-1 text-danger">
                              {source.error}
                            </p>
                          )}
                        </div>
                        <div className="text-left md:text-right">
                          <p
                            className={
                              source.status === "healthy"
                                ? "font-medium text-success"
                                : "font-medium text-warning"
                            }
                          >
                            {source.status}
                          </p>
                          <p className="text-default-500">
                            {source.unique_entries.toLocaleString()} unique
                            entries
                            {source.latency_ms !== null
                              ? ` / ${source.latency_ms}ms`
                              : ""}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <div className="rounded-lg border border-default-200 p-4">
                  <h3 className="mb-3 text-lg font-semibold">
                    My Providers
                  </h3>
                  {userProviders.length === 0 ? (
                    <p className="text-sm text-default-500">
                      You have not saved any personal providers yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {userProviders.map((provider) => (
                        <div
                          key={provider.id}
                          className="flex flex-col gap-2 rounded-md border border-default-200 p-3 text-sm md:flex-row md:items-center md:justify-between"
                        >
                          <div className="min-w-0">
                            <p className="font-medium">{provider.name}</p>
                            <p className="truncate text-default-500">
                              {provider.url}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            color="danger"
                            variant="bordered"
                            onPress={() => handleDeleteProvider(provider.id)}
                          >
                            Delete
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <form
                  className="grid grid-cols-1 gap-4 md:grid-cols-2"
                  onSubmit={handleCreateProvider}
                >
                  <Input
                    label="Provider name"
                    value={newProvider.name}
                    onChange={(event) =>
                      setNewProvider({
                        ...newProvider,
                        name: event.target.value,
                      })
                    }
                    required
                  />
                  <Input
                    label="Provider URL"
                    value={newProvider.url}
                    onChange={(event) =>
                      setNewProvider({
                        ...newProvider,
                        url: event.target.value,
                      })
                    }
                    required
                  />
                  <Select
                    label="Auth type"
                    selectedKeys={[newProvider.auth_type]}
                    onSelectionChange={(keys) => {
                      const [authType] = Array.from(keys);
                      setNewProvider({
                        ...newProvider,
                        auth_type:
                          authType === "bearer" ||
                          authType === "basic" ||
                          authType === "header"
                            ? authType
                            : "none",
                      });
                    }}
                  >
                    <SelectItem key="none">None</SelectItem>
                    <SelectItem key="bearer">Bearer token</SelectItem>
                    <SelectItem key="basic">Basic auth</SelectItem>
                    <SelectItem key="header">Custom header</SelectItem>
                  </Select>
                  <Input
                    type="number"
                    label="Timeout seconds"
                    min={1}
                    max={60}
                    value={String(newProvider.timeout_seconds)}
                    onChange={(event) =>
                      setNewProvider({
                        ...newProvider,
                        timeout_seconds: Number(event.target.value),
                      })
                    }
                  />
                  {newProvider.auth_type === "header" && (
                    <Input
                      label="Header name"
                      value={newProvider.auth_header_name}
                      onChange={(event) =>
                        setNewProvider({
                          ...newProvider,
                          auth_header_name: event.target.value,
                        })
                      }
                    />
                  )}
                  {newProvider.auth_type === "basic" && (
                    <Input
                      label="Username"
                      value={newProvider.username}
                      onChange={(event) =>
                        setNewProvider({
                          ...newProvider,
                          username: event.target.value,
                        })
                      }
                    />
                  )}
                  {newProvider.auth_type !== "none" && (
                    <Input
                      type="password"
                      label={
                        newProvider.auth_type === "basic"
                          ? "Password"
                          : "Secret"
                      }
                      value={newProvider.secret || ""}
                      onChange={(event) =>
                        setNewProvider({
                          ...newProvider,
                          secret: event.target.value,
                        })
                      }
                    />
                  )}
                  <div className="md:col-span-2">
                    <Button type="submit" color="primary" fullWidth>
                      Save Provider
                    </Button>
                  </div>
                </form>
              </CardBody>
            </Card>
          </div>

          <SystemMetrics metrics={systemMetrics} />
        </div>
      </div>
      <ToastContainer
        position="bottom-right"
        autoClose={3000}
        hideProgressBar={false}
        newestOnTop
        closeOnClick
        rtl={false}
        pauseOnFocusLoss
        draggable
        pauseOnHover
        theme="colored"
      />
    </div>
  );
}
