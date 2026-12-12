window.ClearBeautyAuth = (function () {
    const USERS_KEY = "clearBeautyUsers";
    const SESSION_KEY = "clearBeautySession";
    const PROFILE_KEY = "clearBeautyProfile";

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

    function getUsers() {
        const users = readJson(USERS_KEY, []);
        return Array.isArray(users) ? users : [];
    }

    function saveUsers(users) {
        writeJson(USERS_KEY, users);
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
        if (!session || !session.email) return null;
        const email = String(session.email).trim().toLowerCase();
        return getUsers().find(u => String(u.email || "").toLowerCase() === email) || null;
    }

    function isLoggedIn() {
        return !!getCurrentUser();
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
        if (!session || !session.email) return null;
        const email = String(session.email).trim().toLowerCase();
        const users = getUsers();
        const index = users.findIndex(u => String(u.email || "").toLowerCase() === email);
        if (index < 0) return null;
        users[index] = { ...users[index], ...patch, email: users[index].email };
        saveUsers(users);
        syncProfile(users[index]);
        return users[index];
    }

    function register(data) {
        const email = String(data.email || "").trim().toLowerCase();
        const password = String(data.password || "");
        const firstName = String(data.firstName || "").trim();
        const lastName = String(data.lastName || "").trim();
        const phone = String(data.phone || "").trim();

        if (!email || !password || !firstName) {
            throw new Error("Заполните имя, email и пароль");
        }
        if (password.length < 4) {
            throw new Error("Пароль должен быть не короче 4 символов");
        }

        const users = getUsers();
        if (users.some(u => String(u.email || "").toLowerCase() === email)) {
            throw new Error("Пользователь с таким email уже зарегистрирован");
        }

        const user = {
            id: Date.now(),
            email,
            password,
            firstName,
            lastName,
            phone
        };
        users.push(user);
        saveUsers(users);
        setSession({ userId: user.id, email: user.email });
        syncProfile(user);
        return user;
    }

    function login(email, password) {
        const normalized = String(email || "").trim().toLowerCase();
        const pass = String(password || "");
        const user = getUsers().find(u =>
            String(u.email || "").toLowerCase() === normalized && String(u.password || "") === pass
        );
        if (!user) throw new Error("Неверный email или пароль");
        setSession({ userId: user.id, email: user.email });
        syncProfile(user);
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
            slot.innerHTML =
                '<a class="header-auth-user" href="profile_beauty.html" title="Профиль">' +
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
