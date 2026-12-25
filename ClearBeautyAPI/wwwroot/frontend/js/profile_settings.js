(function () {
    const STORAGE_KEY = "clearBeautyUserSettings";

    const DEFAULTS = {
        notifications: {
            email: true,
            bookings: true,
            marketing: false
        },
        privacy: {
            showPhone: false,
            showInSearch: true
        }
    };

    function userId() {
        const user = window.ClearBeautyAuth?.getCurrentUser();
        const id = Number(user?.id);
        return user?.role !== "admin" && Number.isInteger(id) && id > 0 ? String(id) : null;
    }

    function loadSettings() {
        const id = userId();
        if (!id) return structuredClone(DEFAULTS);
        try {
            const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
            const saved = all[id] || {};
            return {
                notifications: { ...DEFAULTS.notifications, ...(saved.notifications || {}) },
                privacy: { ...DEFAULTS.privacy, ...(saved.privacy || {}) }
            };
        } catch {
            return structuredClone(DEFAULTS);
        }
    }

    function saveSettings(next) {
        const id = userId();
        if (!id) return;
        // Меняем настройки только текущего пользователя, сохраняя выбор остальных.
        const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        all[id] = next;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    }

    function closePanels(except) {
        document.querySelectorAll(".settings-panel").forEach(panel => {
            if (panel !== except) panel.hidden = true;
        });
        document.querySelectorAll(".settings-row").forEach(row => {
            if (!except || row.dataset.panel !== except.dataset.panel) {
                row.classList.remove("is-open");
                const arrow = row.querySelector(".settings-row-arrow");
                if (arrow) arrow.textContent = "→";
            }
        });
    }

    function togglePanel(row) {
        const key = row.dataset.panel;
        const panel = document.querySelector(`.settings-panel[data-panel="${key}"]`);
        if (!panel) return;
        const opening = panel.hidden;
        closePanels(opening ? panel : null);
        panel.hidden = !opening;
        row.classList.toggle("is-open", opening);
        const arrow = row.querySelector(".settings-row-arrow");
        if (arrow) arrow.textContent = opening ? "↓" : "→";
        if (opening && (key === "notifications" || key === "privacy")) syncToggles(key);
    }

    function syncToggles(section) {
        const settings = loadSettings();
        const values = settings[section] || {};
        document.querySelectorAll(`.settings-panel[data-panel="${section}"] [data-setting]`).forEach(input => {
            const key = input.dataset.setting;
            input.checked = Boolean(values[key]);
        });
    }

    function bindToggles(section) {
        const panel = document.querySelector(`.settings-panel[data-panel="${section}"]`);
        if (!panel) return;
        panel.querySelectorAll("[data-setting]").forEach(input => {
            input.addEventListener("change", () => {
                const settings = loadSettings();
                settings[section] = settings[section] || {};
                settings[section][input.dataset.setting] = input.checked;
                saveSettings(settings);
                const status = panel.querySelector(".settings-status");
                if (status) {
                    status.textContent = "Сохранено";
                    status.classList.remove("settings-error");
                }
            });
        });
    }

    function bindPasswordForm() {
        const form = document.getElementById("settings-password-form");
        if (!form) return;
        const feedback = form.querySelector(".settings-status");
        const button = form.querySelector('button[type="submit"]');

        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (!userId()) {
                feedback.textContent = "Войдите в аккаунт, чтобы сменить пароль.";
                feedback.classList.add("settings-error");
                return;
            }

            const currentPassword = String(form.currentPassword.value || "");
            const newPassword = String(form.newPassword.value || "").trim();
            const confirmPassword = String(form.confirmPassword.value || "").trim();

            if (!currentPassword || !newPassword) {
                feedback.textContent = "Заполните текущий и новый пароль.";
                feedback.classList.add("settings-error");
                return;
            }
            if (newPassword.length < 4) {
                feedback.textContent = "Новый пароль должен быть не короче 4 символов.";
                feedback.classList.add("settings-error");
                return;
            }
            if (newPassword !== confirmPassword) {
                feedback.textContent = "Новый пароль и подтверждение не совпадают.";
                feedback.classList.add("settings-error");
                return;
            }

            button.disabled = true;
            feedback.textContent = "Сохраняем…";
            feedback.classList.remove("settings-error", "settings-success");

            try {
                // Пароль меняем через сервер. В браузере остаются только настройки интерфейса.
                const response = await fetch("/api/auth/change-password", {
                    method: "POST",
                    credentials: "include",
                    headers: {
                        "Content-Type": "application/json",
                        "X-Expected-User-Id": userId()
                    },
                    body: JSON.stringify({ currentPassword, newPassword })
                });
                const body = await response.json().catch(() => ({}));
                if (response.status === 401 || response.status === 403) {
                    throw new Error("Сеанс закончился. Войдите снова.");
                }
                if (!response.ok) {
                    throw new Error(body.message || "Не удалось сменить пароль.");
                }
                form.reset();
                feedback.textContent = body.message || "Пароль обновлён.";
                feedback.classList.add("settings-success");
            } catch (error) {
                feedback.textContent = error.message;
                feedback.classList.add("settings-error");
            } finally {
                button.disabled = false;
            }
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        if (!document.getElementById("settings")) return;

        document.querySelectorAll(".settings-row").forEach(row => {
            row.addEventListener("click", event => {
                event.preventDefault();
                togglePanel(row);
            });
        });

        bindToggles("notifications");
        bindToggles("privacy");
        bindPasswordForm();
    });
})();
