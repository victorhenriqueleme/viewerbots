"use client";

import { useEffect, useState } from "react";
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
import { useGetProfile } from "../functions/UserAPI";
import {
  AdminSettings,
  AdminUser,
  ProxyProvider,
  ProxyProviderInput,
  createAdminUser,
  createProxyProvider,
  deleteProxyProvider,
  getAdminSettings,
  getAdminUsers,
  getProxyProviders,
  updateAdminSettings,
} from "../functions/AdminAPI";

export default function AdminPage() {
  const { data: profile, error: profileError } = useGetProfile();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [settings, setSettings] = useState<AdminSettings>({
    proxy_source_urls: "",
    proxy_source_timeout_seconds: 8,
  });
  const [providers, setProviders] = useState<ProxyProvider[]>([]);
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
  const [newUser, setNewUser] = useState({
    username: "",
    email: "",
    TwitchUsername: "",
    password: "",
    role: "user" as "user" | "admin",
  });
  const [isLoading, setIsLoading] = useState(true);

  const isAdmin = profile?.user?.role === "admin";

  useEffect(() => {
    if (profileError) {
      window.location.href = "/login";
    }
  }, [profileError]);

  useEffect(() => {
    if (!profile) {
      return;
    }

    if (!isAdmin) {
      toast.error("Admin access required.");
      window.location.href = "/";
      return;
    }

    const loadAdminData = async () => {
      try {
        const [usersResponse, settingsResponse, providersResponse] = await Promise.all([
          getAdminUsers(),
          getAdminSettings(),
          getProxyProviders(),
        ]);
        setUsers(usersResponse.users);
        setSettings(settingsResponse);
        setProviders(providersResponse.providers);
      } catch (error) {
        toast.error("Failed to load admin data.");
        console.error("Admin load error:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadAdminData();
  }, [profile, isAdmin]);

  const handleCreateUser = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      await createAdminUser(newUser);
      const usersResponse = await getAdminUsers();
      setUsers(usersResponse.users);
      setNewUser({
        username: "",
        email: "",
        TwitchUsername: "",
        password: "",
        role: "user",
      });
      toast.success("User created.");
    } catch (error) {
      toast.error("Failed to create user.");
      console.error("Create user error:", error);
    }
  };

  const handleSaveSettings = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      setSettings(await updateAdminSettings(settings));
      toast.success("Settings saved.");
    } catch (error) {
      toast.error("Failed to save settings.");
      console.error("Save settings error:", error);
    }
  };

  const reloadProviders = async () => {
    setProviders((await getProxyProviders()).providers);
  };

  const handleCreateProvider = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();

    try {
      await createProxyProvider(newProvider);
      await reloadProviders();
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
      toast.success("Provider created.");
    } catch (error) {
      toast.error("Failed to create provider.");
      console.error("Create provider error:", error);
    }
  };

  const handleDeleteProvider = async (providerId: number) => {
    try {
      await deleteProxyProvider(providerId);
      await reloadProviders();
      toast.success("Provider deleted.");
    } catch (error) {
      toast.error("Failed to delete provider.");
      console.error("Delete provider error:", error);
    }
  };

  if (!profile || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-default-500">Loading admin panel...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
          <CardBody className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-4xl font-black text-default-900">
                Admin Panel
              </h1>
              <p className="text-default-500">
                Manage persisted users and dashboard settings.
              </p>
            </div>
            <Button as="a" href="/" variant="bordered">
              Back to Dashboard
            </Button>
          </CardBody>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_420px]">
          <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
            <CardHeader>
              <h2 className="text-2xl font-semibold">Users</h2>
            </CardHeader>
            <CardBody>
              <div className="overflow-hidden rounded-lg border border-default-200">
                {users.map((user) => (
                  <div
                    key={user.id}
                    className="grid gap-2 border-b border-default-200 p-4 text-sm last:border-b-0 md:grid-cols-[1fr_auto]"
                  >
                    <div>
                      <p className="font-medium text-default-900">
                        {user.username}
                      </p>
                      <p className="text-default-500">{user.email}</p>
                      <p className="text-default-500">
                        Twitch: {user.TwitchUsername}
                      </p>
                    </div>
                    <div className="text-left md:text-right">
                      <p className="font-medium text-default-900">
                        {user.role}
                      </p>
                      <p className="text-default-500">
                        Created {new Date(user.created_at).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>

          <div className="space-y-6">
            <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
              <CardHeader>
                <h2 className="text-2xl font-semibold">Create User</h2>
              </CardHeader>
              <CardBody>
                <form className="space-y-4" onSubmit={handleCreateUser}>
                  <Input
                    label="Username"
                    value={newUser.username}
                    minLength={3}
                    onChange={(event) =>
                      setNewUser({ ...newUser, username: event.target.value })
                    }
                    required
                  />
                  <Input
                    type="email"
                    label="Email"
                    value={newUser.email}
                    onChange={(event) =>
                      setNewUser({ ...newUser, email: event.target.value })
                    }
                    required
                  />
                  <Input
                    label="Twitch Username"
                    value={newUser.TwitchUsername}
                    onChange={(event) =>
                      setNewUser({
                        ...newUser,
                        TwitchUsername: event.target.value,
                      })
                    }
                    required
                  />
                  <Input
                    type="password"
                    label="Password"
                    value={newUser.password}
                    minLength={8}
                    onChange={(event) =>
                      setNewUser({ ...newUser, password: event.target.value })
                    }
                    required
                  />
                  <Select
                    label="Role"
                    selectedKeys={[newUser.role]}
                    onSelectionChange={(keys) => {
                      const [role] = Array.from(keys);
                      setNewUser({
                        ...newUser,
                        role: role === "admin" ? "admin" : "user",
                      });
                    }}
                  >
                    <SelectItem key="user">User</SelectItem>
                    <SelectItem key="admin">Admin</SelectItem>
                  </Select>
                  <Button type="submit" color="primary" fullWidth>
                    Create User
                  </Button>
                </form>
              </CardBody>
            </Card>

            <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
              <CardHeader>
                <h2 className="text-2xl font-semibold">Defaults</h2>
              </CardHeader>
              <CardBody>
                <form className="space-y-4" onSubmit={handleSaveSettings}>
                  <Input
                    type="number"
                    label="Default timeout seconds"
                    min={1}
                    max={60}
                    value={String(settings.proxy_source_timeout_seconds)}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        proxy_source_timeout_seconds: Number(event.target.value),
                      })
                    }
                  />
                  <Button type="submit" color="primary" fullWidth>
                    Save Defaults
                  </Button>
                </form>
              </CardBody>
            </Card>
          </div>
        </div>

        <Card className="border-none bg-background/90 shadow-xl backdrop-blur-xl">
          <CardHeader>
            <h2 className="text-2xl font-semibold">Proxy Providers</h2>
          </CardHeader>
          <CardBody className="space-y-6">
            <div className="overflow-hidden rounded-lg border border-default-200">
              {providers.length === 0 ? (
                <p className="p-4 text-sm text-default-500">
                  No providers configured.
                </p>
              ) : (
                providers.map((provider) => (
                  <div
                    key={provider.id}
                    className="grid gap-3 border-b border-default-200 p-4 text-sm last:border-b-0 md:grid-cols-[1fr_auto]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-default-900">
                        {provider.name}
                      </p>
                      <p className="truncate text-default-500">
                        {provider.url}
                      </p>
                      <p className="text-default-500">
                        Auth: {provider.auth_type}
                        {provider.has_secret ? " / secret saved" : ""}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2 md:items-end">
                      <span
                        className={
                          provider.enabled
                            ? "font-medium text-success"
                            : "font-medium text-default-500"
                        }
                      >
                        {provider.enabled ? "enabled" : "disabled"}
                      </span>
                      <Button
                        size="sm"
                        color="danger"
                        variant="bordered"
                        onPress={() => handleDeleteProvider(provider.id)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <form
              className="grid grid-cols-1 gap-4 md:grid-cols-2"
              onSubmit={handleCreateProvider}
            >
              <Input
                label="Name"
                value={newProvider.name}
                onChange={(event) =>
                  setNewProvider({ ...newProvider, name: event.target.value })
                }
                required
              />
              <Input
                label="URL"
                value={newProvider.url}
                onChange={(event) =>
                  setNewProvider({ ...newProvider, url: event.target.value })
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
                    newProvider.auth_type === "basic" ? "Password" : "Secret"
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
                  Add Provider
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      </div>
      <ToastContainer position="bottom-right" theme="colored" />
    </div>
  );
}
