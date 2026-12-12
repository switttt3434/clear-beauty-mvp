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

    function getSession() {
        return readJson(SESSION_KEY, null);
    }

    function setSession(session) {
        if (!session) localStorage.removeItem(SESSION_KEY);
        else writeJson(SESSION_KEY, session);
    }

    function getCurrentUser() {
        const session = getSession();
        if (!session) return null;
        const key = normalizeLogin(session.email || session.login);
        if (!key) return null;
        return getUsers().find(u => userMatchesLogin(u, key)) || null;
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
        const session = getSession();
        if (!session) return null;
        const key = normalizeLogin(session.email || session.login);
        if (!key) return null;
        const users = getUsers();
        const index = users.findIndex(u => userMatchesLogin(u, key));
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
                role: users[index].role || "user"
            };
        }
        saveUsers(users);
        syncProfile(users[index]);
        return users[index];
    }

    function register(data) {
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

        const users = getUsers();
        if (users.some(u => userMatchesLogin(u, email))) {
            throw new Error("Пользователь с таким email уже зарегистрирован");
        }

        const role = data.asMaster ? "master" : "user";
        const user = {
            id: Date.now(),
            email,
            password,
            firstName,
            lastName,
            phone,
            role
        };
        users.push(user);
        saveUsers(users);
        setSession({ userId: user.id, email: user.email, role: user.role });
        syncProfile(user);
        ensureMasterProfile(user);
        return user;
    }

    function login(loginOrEmail, password) {
        const normalized = normalizeLogin(loginOrEmail);
        const pass = String(password || "");
        const user = getUsers().find(u =>
            userMatchesLogin(u, normalized) && String(u.password || "") === pass
        );
        if (!user) throw new Error("Неверный логин или пароль");
        setSession({ userId: user.id, email: user.email || user.login, role: user.role || "user" });
        syncProfile(user);
        ensureMasterProfile(user);
        return user;
    }

    function logout() {
        setSession(null);
    }

    function requireAuth(nextUrl) {
        if (isLoggedIn()) return true;
        const next = nextUrl || (location.pathname.split("/").pop() + location.search);
        location.href = "auth.html?next=" + encodeURIComponent(next);
        return false;
    }

    function authPageUrl(nextUrl) {
        const next = nextUrl || "";
        return next ? ("auth.html?next=" + encodeURIComponent(next)) : "auth.html";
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
            const home = isMaster(user) ? "master_cabinet.html" : "profile_beauty.html";
            let unread = 0;
            if (isMaster(user) && window.ClearBeautyMasterData) {
                unread = ClearBeautyMasterData.getUnreadCount(user.id) || 0;
            }
            const badge = unread
                ? '<span class="header-auth-badge">' + unread + "</span>"
                : "";
            const masterLink = isMaster(user)
                ? '<a class="header-auth-login" href="master_cabinet.html">Кабинет' + badge + "</a>"
                : "";
            slot.innerHTML =
                masterLink +
                '<a class="header-auth-user" href="' + home + '" title="Профиль">' +
                '<span class="header-auth-avatar">' + initials(user) + "</span>" +
                '<span class="header-auth-name">' + (user.firstName || "Профиль") + "</span>" +
                "</a>" +
                '<button type="button" class="header-auth-logout" data-auth-logout>Выйти</button>';
        } else {
            slot.innerHTML =
                '<a class="header-auth-login" href="' + authPageUrl(location.pathname.split("/").pop()) + '">Войти</a>';
        }

        actions.appendChild(slot);

        const logoutBtn = slot.querySelector("[data-auth-logout]");
        if (logoutBtn) {
            logoutBtn.addEventListener("click", function () {
                logout();
                location.reload();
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
