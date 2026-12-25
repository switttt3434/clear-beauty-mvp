window.ClearBeautyAuth = (function () {
    const USERS_KEY = "clearBeautyUsers";
    const SESSION_KEY = "clearBeautySession";
    const PROFILE_KEY = "clearBeautyProfile";

    const HARDCODED_ADMIN = {
        id: "admin",
        login: "admin",
        email: "admin",
        password: "admin",
        firstName: "Админ",
        lastName: "",
        phone: "",
        role: "admin"
    };

    function readJson(key, fallback) {
        try {
            const raw = JSON.parse(localStorage.getItem(key) || "null");
            return raw == null ? fallback : raw;
        } catch {
            return fallback;
        }
    }

    function writeJson(key, value) {
        localStorage.setItem(key, JSON.stringify(value));
    }

    function normalizeLogin(value) {
        return String(value || "").trim().toLowerCase();
    }

    function userMatchesLogin(user, login) {
        const key = normalizeLogin(login);
        return normalizeLogin(user.email) === key || normalizeLogin(user.login) === key;
    }

    function splitFullName(fullName) {
        const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
        return {
            firstName: parts[0] || "",
            lastName: parts.slice(1).join(" ")
        };
    }

    // Приводим ответ сервера к формату, который используют страницы сайта.
    function normalizeApiUser(apiUser, fallback = {}) {
        const split = splitFullName(apiUser.name);
        return {
            id: apiUser.id,
            email: normalizeLogin(apiUser.email || fallback.email || ""),
            name: apiUser.name || [fallback.firstName, fallback.lastName].filter(Boolean).join(" "),
            firstName: fallback.firstName || split.firstName,
            lastName: fallback.lastName || split.lastName,
            phone: apiUser.phone || fallback.phone || "",
            role: apiUser.role || fallback.role || "client"
        };
    }

    function ensureAdminUser(users) {
        const list = Array.isArray(users) ? users.slice() : [];
        const index = list.findIndex(u =>
            normalizeLogin(u.login) === "admin" ||
            normalizeLogin(u.email) === "admin" ||
            u.id === "admin" ||
            u.role === "admin"
        );
        if (index >= 0) list[index] = { ...list[index], ...HARDCODED_ADMIN };
        else list.unshift({ ...HARDCODED_ADMIN });
        return list;
    }

    function getUsers() {
        const users = readJson(USERS_KEY, []);
        const withAdmin = ensureAdminUser(Array.isArray(users) ? users : []);
        const raw = Array.isArray(users) ? users : [];
        if (JSON.stringify(raw) !== JSON.stringify(withAdmin)) {
            writeJson(USERS_KEY, withAdmin);
        }
        return withAdmin;
    }

    function saveUsers(users) {
        writeJson(USERS_KEY, ensureAdminUser(users));
    }

    function upsertLocalUser(user) {
        const users = getUsers();
        const idx = users.findIndex(u =>
            String(u.id) === String(user.id) || userMatchesLogin(u, user.email)
        );
        if (idx >= 0) users[idx] = { ...users[idx], ...user };
        else users.push(user);
        saveUsers(users);
    }

    function getSession() {
        return readJson(SESSION_KEY, null);
    }

    // По данным сессии браузер определяет, чей профиль показывать.
    function setSession(session) {
        if (!session) localStorage.removeItem(SESSION_KEY);
        else writeJson(SESSION_KEY, session);
    }

    function getCurrentUser() {
        const session = getSession();
        if (!session) return null;
        const users = getUsers();
        if (session.userId != null) {
            const byId = users.find(u => String(u.id) === String(session.userId));
            if (byId) return byId;
        }
        const key = normalizeLogin(session.email || session.login);
        if (!key) return null;
        return users.find(u => userMatchesLogin(u, key)) || null;
    }

    function isLoggedIn() {
        return !!getCurrentUser();
    }

    function isAdmin(user) {
        const current = user || getCurrentUser();
        return !!(current && current.role === "admin");
    }

    function isMaster(user) {
        const current = user || getCurrentUser();
        return !!(current && current.role === "master");
    }

    function ensureMasterProfile(user) {
        if (!user || user.role !== "master" || !window.ClearBeautyMasterData) return null;
        return ClearBeautyMasterData.ensureForUser(user);
    }

    function syncProfile(user) {
        if (!user) {
            localStorage.removeItem(PROFILE_KEY);
            return;
        }
        writeJson(PROFILE_KEY, {
            firstName: user.firstName || "",
            lastName: user.lastName || "",
            phone: user.phone || "",
            email: user.email || ""
        });
    }

    function updateCurrentUser(patch) {
        const current = getCurrentUser();
        if (!current) return null;
        const users = getUsers();
        const index = users.findIndex(u => String(u.id) === String(current.id));
        if (index < 0) return null;

        if (users[index].role === "admin") {
            const safe = { ...patch };
            delete safe.role;
            delete safe.login;
            delete safe.password;
            delete safe.id;
            users[index] = {
                ...users[index],
                ...HARDCODED_ADMIN,
                firstName: safe.firstName != null ? safe.firstName : users[index].firstName,
                lastName: safe.lastName != null ? safe.lastName : users[index].lastName,
                phone: safe.phone != null ? safe.phone : users[index].phone
            };
        } else {
            users[index] = {
                ...users[index],
                ...patch,
                email: users[index].email,
                role: users[index].role || "client"
            };
        }
        saveUsers(users);
        syncProfile(users[index]);
        return users[index];
    }

    async function register(data) {
        const email = normalizeLogin(data.email);
        const password = String(data.password || "");
        const firstName = String(data.firstName || "").trim();
        const lastName = String(data.lastName || "").trim();
        const phone = String(data.phone || "").trim();

        if (!email || !password || !firstName) {
            throw new Error("Заполните имя, email и пароль");
        }
        if (email === "admin") {
            throw new Error("Этот логин зарезервирован");
        }
        if (password.length < 4) {
            throw new Error("Пароль должен быть не короче 4 символов");
        }

        const fullName = [firstName, lastName].filter(Boolean).join(" ");
        const role = data.asMaster ? "master" : "client";

        // Сначала регистрируем пользователя на сервере, затем сохраняем его данные в браузере.
        const res = await fetch("/api/auth/register", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: fullName,
                email,
                password,
                phone,
                role
            })
        });

        if (!res.ok) {
            const text = await res.text();
            throw new Error(text || "Не удалось зарегистрироваться");
        }

        const apiUser = await res.json();
        const user = normalizeApiUser(apiUser, { firstName, lastName, phone, email, role });

        upsertLocalUser(user);
        setSession({ userId: user.id, email: user.email, role: user.role });
        syncProfile(user);
        ensureMasterProfile(user);
        return user;
    }

    async function login(loginOrEmail, password) {
        const normalized = normalizeLogin(loginOrEmail);
        const pass = String(password || "");

        if (normalized === "admin") {
            const adminUser = getUsers().find(u =>
                userMatchesLogin(u, normalized) && String(u.password || "") === pass
            );
            if (!adminUser) throw new Error("Неверный логин или пароль");
            // Локальный администратор не должен наследовать чужую серверную сессию.
            await endServerSession();
            setSession({ userId: adminUser.id, email: adminUser.email, role: "admin" });
            syncProfile(adminUser);
            return adminUser;
        }

        const res = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                email: normalized,
                password: pass
            })
        });

        if (!res.ok) {
            const text = await res.text();
            throw new Error(text || "Неверный логин или пароль");
        }

        const apiUser = await res.json();
        const user = normalizeApiUser(apiUser, { email: normalized });

        upsertLocalUser(user);
        setSession({ userId: user.id, email: user.email, role: user.role });
        syncProfile(user);
        ensureMasterProfile(user);
        return user;
    }

    async function endServerSession() {
        // Завершаем сеанс на сервере, чтобы браузер больше не мог отправлять запросы от имени пользователя.
        const response = await fetch("/api/auth/logout", { method: "POST" });
        if (!response.ok) throw new Error("Не удалось завершить сеанс. Попробуйте ещё раз.");
    }

    async function logout() {
        await endServerSession();
        setSession(null);
        syncProfile(null);
    }

    function requireAuth(nextUrl) {
        if (isLoggedIn()) return true;
        const next = nextUrl || (location.pathname.split("/").pop() + location.search);
        location.href = "auth.html?next=" + encodeURIComponent(next);
        return false;
    }

    function authPageUrl(nextUrl) {
        const current = nextUrl || (location.pathname.split("/").pop() || "");
        if (!current || current === "admin_beauty.html" || current === "auth.html") {
            return "auth.html";
        }
        return "auth.html?next=" + encodeURIComponent(current);
    }

    function initials(user) {
        if (!user) return "?";
        const a = (user.firstName || "").charAt(0);
        const b = (user.lastName || "").charAt(0);
        return (a + b || a || "?").toUpperCase();
    }

    function updateHeader() {
        const actions = document.querySelector(".header-actions");
        if (!actions) return;

        actions.querySelectorAll("[data-auth-slot]").forEach(el => el.remove());

        const user = getCurrentUser();
        const slot = document.createElement("div");
        slot.className = "header-auth-slot";
        slot.setAttribute("data-auth-slot", "1");

        if (user) {
            const isAdminUser = isAdmin(user);
            const home = isAdminUser
                ? "admin_beauty.html"
                : (isMaster(user) ? "master_cabinet.html" : "profile_beauty.html");
            const masterLink = (!isAdminUser && isMaster(user))
                ? '<a class="header-auth-login" data-master-bookings href="master_cabinet.html">Кабинет</a>'
                : "";
            slot.innerHTML =
                masterLink +
                '<a class="header-auth-user" href="' + home + '" title="' + (isAdminUser ? "Админка" : "Профиль") + '">' +
                '<span class="header-auth-avatar">' + initials(user) + "</span>" +
                '<span class="header-auth-name">' + (user.firstName || "Профиль") + "</span>" +
                "</a>" +
                '<button type="button" class="header-auth-logout" data-auth-logout>Выйти</button>';
        }
        else {
            slot.innerHTML =
                '<a class="header-auth-login" href="' + authPageUrl(location.pathname.split("/").pop()) + '">Войти</a>';
        }

        actions.appendChild(slot);
        const masterLink = slot.querySelector("[data-master-bookings]");
        if (masterLink && Number.isInteger(Number(user?.id)) && Number(user.id) > 0) {
            // Для значка в шапке достаточно узнать число непрочитанных записей.
            fetch(`/api/bookings/master/${Number(user.id)}/unread-count`, { cache: "no-store" })
                .then(res => res.ok ? res.json() : null)
                .then(data => {
                    if (!masterLink.isConnected || String(getCurrentUser()?.id) !== String(user.id)) return;
                    if (Number(data?.count) > 0) {
                        const badge = document.createElement("span");
                        badge.className = "header-auth-badge";
                        badge.textContent = String(data.count);
                        masterLink.appendChild(badge);
                    }
                }).catch(() => {});
        }

        const logoutBtn = slot.querySelector("[data-auth-logout]");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", async function () {
                logoutBtn.disabled = true;
                try { await logout(); }
                catch (err) {
                    alert(err.message || "Не удалось выйти.");
                    logoutBtn.disabled = false;
                    return;
                }
                const currentPage = location.pathname.split("/").pop() || "index.html";
                if (currentPage === "admin_beauty.html" || currentPage === "master_cabinet.html") {
                    location.href = "auth.html";
                } else {
                    location.reload();
                }
            });
        }
    }

    return {
        getUsers,
        getCurrentUser,
        isLoggedIn,
        isAdmin,
        isMaster,
        register,
        login,
        logout,
        requireAuth,
        authPageUrl,
        initials,
        updateHeader,
        syncProfile,
        updateCurrentUser
    };
})();

document.addEventListener("DOMContentLoaded", function () {
    if (window.ClearBeautyAuth) ClearBeautyAuth.updateHeader();
});
