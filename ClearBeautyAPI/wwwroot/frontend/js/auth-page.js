document.addEventListener("DOMContentLoaded", function () {
    const params = new URLSearchParams(location.search);
    const next = params.get("next") || "profile_beauty.html";
    const errorEl = document.getElementById("auth-error");
    const tabs = document.querySelectorAll(".auth-tab");
    const loginForm = document.getElementById("login-form");
    const registerForm = document.getElementById("register-form");

    if (ClearBeautyAuth.isLoggedIn()) {
        location.replace(next);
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

    loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        const data = new FormData(loginForm);
        try {
            ClearBeautyAuth.login(data.get("email"), data.get("password"));
            location.href = next;
        } catch (err) {
            showError(err.message || "Не удалось войти");
        }
    });

    registerForm.addEventListener("submit", function (e) {
        e.preventDefault();
        const data = new FormData(registerForm);
        try {
            ClearBeautyAuth.register({
                firstName: data.get("firstName"),
                lastName: data.get("lastName"),
                phone: data.get("phone"),
                email: data.get("email"),
                password: data.get("password")
            });
            location.href = next;
        } catch (err) {
            showError(err.message || "Не удалось зарегистрироваться");
        }
    });
});
