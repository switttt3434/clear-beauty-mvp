document.addEventListener("DOMContentLoaded", function () {
    const params = new URLSearchParams(location.search);
    const rawNext = params.get("next");
    // Возвращаем пользователя только на внутреннюю HTML-страницу.
    const requestedNext = rawNext && /^[a-zA-Z0-9_-]+\.html(?:[?#].*)?$/.test(rawNext)
        ? rawNext : null;
    const errorEl = document.getElementById("auth-error");
    const tabs = document.querySelectorAll(".auth-tab");
    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");

    function defaultNext(user) {
        if (user && ClearBeautyAuth.isAdmin(user)) return "admin_beauty.html";
        if (user && ClearBeautyAuth.isMaster(user)) return "master_cabinet.html";
        return "profile_beauty.html";
    }

    function goAfterAuth(user) {
        if (user && ClearBeautyAuth.isAdmin(user)) {
            location.href = "admin_beauty.html";
            return;
        }
        if (requestedNext) {
            location.href = requestedNext;
            return;
        }
        location.href = defaultNext(user);
    }

    if (ClearBeautyAuth.isLoggedIn() && params.get("reauth") !== "1") {
        const currentUser = ClearBeautyAuth.getCurrentUser();
        const target = ClearBeautyAuth.isAdmin(currentUser)
            ? "admin_beauty.html"
            : (requestedNext || defaultNext(currentUser));
        location.replace(target);
        return;
    }

    function showError(message) {
        if (errorEl) errorEl.textContent = message || "";
    }

    function switchTab(name) {
        tabs.forEach(tab => tab.classList.toggle("active", tab.dataset.tab === name));
        loginForm.classList.toggle("active", name === "login");
        registerForm.classList.toggle("active", name === "register");
        showError("");
    }

    tabs.forEach(tab => {
        tab.addEventListener("click", () => switchTab(tab.dataset.tab));
    });

    if (params.get("mode") === "register") switchTab("register");

        // После успешного входа возвращаем пользователя на страницу, с которой он пришёл.
        loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        const data = new FormData(loginForm);
        try {
            const user = await ClearBeautyAuth.login(data.get("email"), data.get("password"));
            goAfterAuth(user);
        } catch (err) {
            showError(err.message || "Не удалось войти");
        }
    });

    // Ошибку регистрации показываем прямо в форме, чтобы можно было исправить данные.
    registerForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        const data = new FormData(registerForm);
        try {
            const user = await ClearBeautyAuth.register({
                firstName: data.get("firstName"),
                lastName: data.get("lastName"),
                phone: data.get("phone"),
                email: data.get("email"),
                password: data.get("password"),
                asMaster: data.get("asMaster") === "1"
            });
            goAfterAuth(user);
        } catch (err) {
            showError(err.message || "Не удалось зарегистрироваться");
        }
    });

});
