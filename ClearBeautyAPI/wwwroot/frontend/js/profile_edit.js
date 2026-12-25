(function () {
    const STORAGE_KEY = "clearBeautyProfile";

    function applySaved() {
        let data = {};
        try { data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch {}

        // Данные текущего аккаунта имеют приоритет над сохранёнными полями профиля.
        if (window.ClearBeautyAuth) {
            const user = ClearBeautyAuth.getCurrentUser();
            if (user) {
                data = {
                    firstName: user.firstName || "",
                    lastName: user.lastName || "",
                    phone: user.phone || "",
                    email: user.email || ""
                };
                ClearBeautyAuth.syncProfile(user);
            }
        }

        const fields = document.querySelectorAll(".profile-field");
        const map = { "Имя": "firstName", "Фамилия": "lastName", "Телефон": "phone", "Электронная почта": "email" };

        const values = {};
        fields.forEach(field => {
            const label = field.querySelector("span").textContent.replace("*", "").trim();
            const key = map[label];
            const strong = field.querySelector("strong");
            if (key && strong && data[key] !== undefined) {
                strong.textContent = data[key] || "—";
                values[key] = data[key];
            }
        });

        const nameHeading = document.querySelector(".personal-info-text h2");
        const avatar = document.querySelector(".large-avatar");
        const firstName = values.firstName || "";
        const lastName = values.lastName || "";
        const fullName = [firstName, lastName].filter(Boolean).join(" ") || "—";

        if (nameHeading) nameHeading.textContent = fullName;
        if (avatar) avatar.textContent = (firstName.charAt(0) || "?").toUpperCase();

        const sidebarName = document.querySelector(".profile-user-mini h3");
        const sidebarAvatar = document.querySelector(".profile-user-mini .avatar");
        if (sidebarName) sidebarName.textContent = firstName || "—";
        if (sidebarAvatar) sidebarAvatar.textContent = (firstName.charAt(0) || "?").toUpperCase();
    }

    applySaved();
    window.addEventListener("load", applySaved);

    const editBtn = document.querySelector(".edit-profile-button");
    if (!editBtn) return;

    let isEditing = false;

    // Первый клик заменяет текст полями ввода, второй проверяет и сохраняет изменения.
    editBtn.addEventListener("click", function () {
        const fields = document.querySelectorAll(".profile-field");
        const map = { "Имя": "firstName", "Фамилия": "lastName", "Телефон": "phone", "Электронная почта": "email" };

        if (!isEditing) {
            fields.forEach(field => {
                const strong = field.querySelector("strong");
                if (!strong) return;
                const label = field.querySelector("span").textContent.replace("*", "").trim();
                const key = map[label];
                const input = document.createElement("input");
                input.type = key === "email" ? "email" : "text";
                input.value = strong.textContent.trim() === "—" ? "" : strong.textContent.trim();
                input.className = "profile-field-input";
                if (key === "firstName" || key === "email") input.required = true;
                if (key === "email") input.disabled = true;
                input.addEventListener("input", function () { this.classList.remove("invalid"); });
                strong.replaceWith(input);
            });
            editBtn.textContent = "Сохранить";
            isEditing = true;
            return;
        }

        let hasEmpty = false;
        fields.forEach(field => {
            const input = field.querySelector("input");
            if (input && input.required && !input.value.trim()) {
                input.classList.add("invalid");
                hasEmpty = true;
            }
        });
        if (hasEmpty) {
            alert("Заполните все обязательные поля");
            return;
        }

        const data = {};
        fields.forEach(field => {
            const input = field.querySelector("input");
            if (!input) return;
            const label = field.querySelector("span").textContent.replace("*", "").trim();
            const key = map[label];
            data[key] = input.value.trim();

            const strong = document.createElement("strong");
            strong.textContent = input.value.trim() || "—";
            input.replaceWith(strong);
        });

        // Обновляем профиль в браузере и сразу показываем новое имя в шапке.
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        if (window.ClearBeautyAuth && ClearBeautyAuth.isLoggedIn()) {
            ClearBeautyAuth.updateCurrentUser({
                firstName: data.firstName,
                lastName: data.lastName,
                phone: data.phone
            });
            ClearBeautyAuth.updateHeader();
        }

        editBtn.textContent = "Изменить";
        isEditing = false;
        applySaved();
    });
})();