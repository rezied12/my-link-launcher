(() => {
  const config = window.LAUNCHER_SUPABASE_CONFIG || {};
  let session = null;
  let user = null;
  let coverStorageReady = false;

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
      error.code = result?.code;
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
    try {
      const links = await request("/rest/v1/user_links?select=id,name,url,cover_url,created_at&order=created_at.desc");
      coverStorageReady = true;
      return links;
    } catch (error) {
      if (error.code !== "PGRST204" && error.code !== "42703" && !error.message.includes("cover_url")) {
        throw error;
      }

      coverStorageReady = false;
      const links = await request("/rest/v1/user_links?select=id,name,url,created_at&order=created_at.desc");
      return links.map((link) => ({ ...link, cover_url: null }));
    }
  }

  async function saveLinks(links) {
    if (!user?.id) throw new Error("กรุณาเข้าสู่ระบบใหม่");
    const current = await loadLinks();
    const nextIds = new Set(links.map((link) => link.id));
    const removed = current.filter((link) => !nextIds.has(link.id));
    const cleanupWarnings = [];

    if (links.length) {
      const upsert = (includeCover) => request("/rest/v1/user_links?on_conflict=id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(links.map(({ id, name, url, cover_url }) => ({
          id,
          user_id: user.id,
          name,
          url,
          ...(includeCover ? { cover_url: cover_url || null } : {}),
        }))),
      });

      try {
        const saved = await upsert(coverStorageReady);
        if (!Array.isArray(saved) || saved.length !== links.length) {
          throw new Error("Supabase ยืนยันการบันทึกลิงก์ไม่ครบ");
        }
      } catch (error) {
        if (coverStorageReady || (error.code !== "PGRST204" && error.code !== "42703" && !error.message.includes("cover_url"))) {
          throw error;
        }
        const saved = await upsert(false);
        if (!Array.isArray(saved) || saved.length !== links.length) {
          throw new Error("Supabase ยืนยันการบันทึกลิงก์ไม่ครบ");
        }
      }
    }

    for (const link of removed) {
      await request(`/rest/v1/user_links?id=eq.${encodeURIComponent(link.id)}`, {
        method: "DELETE",
      });
      if (link.cover_url) {
        try {
          await deleteCover(link.cover_url);
        } catch (error) {
          cleanupWarnings.push(error.message);
        }
      }
    }

    for (const link of links) {
      const oldLink = current.find((item) => item.id === link.id);
      if (coverStorageReady && oldLink?.cover_url && oldLink.cover_url !== link.cover_url) {
        try {
          await deleteCover(oldLink.cover_url);
        } catch (error) {
          cleanupWarnings.push(error.message);
        }
      }
    }

    const savedLinks = await loadLinks();
    if (savedLinks.length !== links.length || links.some((link) => {
      const saved = savedLinks.find((item) => item.id === link.id);
      return !saved || saved.name !== link.name || saved.url !== link.url || (saved.cover_url || null) !== (link.cover_url || null);
    })) {
      throw new Error("Supabase ยืนยันข้อมูลลิงก์ที่บันทึกไม่ตรงกัน");
    }

    return { cleanupWarnings };
  }

  function encodeStoragePath(path) {
    return path.split("/").map(encodeURIComponent).join("/");
  }

  function getCoverObjectPath(url) {
    try {
      const parsed = new URL(url);
      const base = new URL(config.url);
      const prefix = "/storage/v1/object/public/link-covers/";
      if (parsed.origin !== base.origin || !parsed.pathname.startsWith(prefix)) return null;
      return parsed.pathname.slice(prefix.length).split("/").map(decodeURIComponent).join("/");
    } catch {
      return null;
    }
  }

  async function uploadCover(linkId, file) {
    if (!user?.id) throw new Error("กรุณาเข้าสู่ระบบใหม่");
    if (!coverStorageReady) {
      throw new Error("ต้องอัปเดต schema ใน Supabase ก่อนใช้งานรูปปก");
    }
    const extensionByType = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
      "image/gif": "gif",
    };
    const extension = extensionByType[file.type];
    if (!extension) throw new Error("รองรับเฉพาะไฟล์ PNG, JPG, WEBP และ GIF");
    if (file.size > 5 * 1024 * 1024) throw new Error("รูปภาพต้องมีขนาดไม่เกิน 5 MB");

    const path = `${user.id}/${linkId}/${crypto.randomUUID()}.${extension}`;
    await request(`/storage/v1/object/link-covers/${encodeStoragePath(path)}`, {
      method: "POST",
      headers: {
        "Content-Type": file.type,
        "x-upsert": "true",
      },
      body: file,
    });

    const publicUrl = new URL(
      `/storage/v1/object/public/link-covers/${encodeStoragePath(path)}`,
      config.url,
    ).toString();
    return { path, url: publicUrl };
  }

  async function deleteCover(urlOrPath) {
    const path = urlOrPath.startsWith("http")
      ? getCoverObjectPath(urlOrPath)
      : urlOrPath;
    if (!path || !user?.id || !path.startsWith(`${user.id}/`)) return;
    await request(`/storage/v1/object/link-covers/${encodeStoragePath(path)}`, {
      method: "DELETE",
    });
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
    uploadCover,
    deleteCover,
    logLaunch,
    adminListUsers,
    setBanned,
    signOut,
    getUser: () => user,
  };
})();
