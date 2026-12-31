(() => {
  const config = window.LAUNCHER_SUPABASE_CONFIG || {};
  let session = null;
  let user = null;

  function isConfigured() {
    return Boolean(config.url && config.anonKey);
  }

  function apiUrl(path) {
    return `${config.url.replace(/\/+$/, "")}${path}`;
  }

  function authHeaders(useSession = true) {
    const token = useSession && session?.access_token
      ? session.access_token
      : config.anonKey;

    return {
      apikey: config.anonKey,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    };
  }

  async function request(path, options = {}, useSession = true) {
    const requestOptions = {
      ...options,
      headers: { ...authHeaders(useSession), ...(options.headers || {}) },
    };
    let response = await fetch(apiUrl(path), requestOptions);

    if (response.status === 401 && useSession && session?.refresh_token) {
      const refreshed = await fetch(apiUrl("/auth/v1/token?grant_type=refresh_token"), {
        method: "POST",
        headers: authHeaders(false),
        body: JSON.stringify({ refresh_token: session.refresh_token }),
      });

      if (refreshed.ok) {
        setSession(await refreshed.json());
        requestOptions.headers = { ...authHeaders(true), ...(options.headers || {}) };
        response = await fetch(apiUrl(path), requestOptions);
      }
    }

    const body = await response.text();
    let result = null;

    try {
      result = body ? JSON.parse(body) : null;
    } catch {
      result = body;
    }

    if (!response.ok) {
      const error = new Error(result?.message || result?.msg || result?.hint || `Server error (${response.status})`);
      error.status = response.status;
      throw error;
    }

    return result;
  }

  function setSession(nextSession) {
    session = nextSession;
    user = nextSession?.user || null;
    if (session) localStorage.setItem("launcher-auth-session", JSON.stringify(session));
    else localStorage.removeItem("launcher-auth-session");
  }

  async function signIn(email, password) {
    const result = await request("/auth/v1/token?grant_type=password", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }, false);
    setSession(result);
    return result;
  }

  async function signUp(email, password, username) {
    const result = await request("/auth/v1/signup", {
      method: "POST",
      body: JSON.stringify({
        email,
        password,
        data: { username },
      }),
    }, false);

    if (result.access_token) setSession(result);
    return result;
  }

  function restoreSession() {
    try {
      const saved = JSON.parse(localStorage.getItem("launcher-auth-session") || "null");
      if (saved?.access_token && saved?.user) setSession(saved);
    } catch {
      localStorage.removeItem("launcher-auth-session");
    }
    return session;
  }

  async function profile() {
    return request("/rest/v1/rpc/get_my_profile", { method: "POST", body: "{}" });
  }

  async function loadLinks() {
    return request("/rest/v1/user_links?select=id,name,url,created_at&order=created_at.desc");
  }

  async function saveLinks(links) {
    const current = await loadLinks();
    const nextIds = new Set(links.map((link) => link.id));
    const removed = current.filter((link) => !nextIds.has(link.id));

    for (const link of removed) {
      await request(`/rest/v1/user_links?id=eq.${encodeURIComponent(link.id)}`, {
        method: "DELETE",
      });
    }

    if (links.length) {
      await request("/rest/v1/user_links?on_conflict=id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(links.map(({ id, name, url }) => ({ id, name, url }))),
      });
    }
  }

  async function logLaunch(link) {
    await request("/rest/v1/usage_logs", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        user_id: user.id,
        link_name: link.name,
        link_url: link.url,
      }),
    });
  }

  async function adminListUsers() {
    return request("/rest/v1/rpc/admin_list_users", { method: "POST", body: "{}" });
  }

  async function setBanned(userId, banned) {
    return request("/rest/v1/rpc/admin_set_ban", {
      method: "POST",
      body: JSON.stringify({ target_user: userId, should_ban: banned }),
    });
  }

  async function signOut() {
    try {
      if (session?.access_token) {
        await request("/auth/v1/logout", { method: "POST" });
      }
    } finally {
      setSession(null);
      user = null;
    }
  }

  window.cloudLauncher = {
    isConfigured,
    restoreSession,
    signIn,
    signUp,
    profile,
    loadLinks,
    saveLinks,
    logLaunch,
    adminListUsers,
    setBanned,
    signOut,
    getUser: () => user,
  };
})();
