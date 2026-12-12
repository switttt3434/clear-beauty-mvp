(function () {
    const STORAGE_KEY = "clearBeautyProfile";

    function applySaved() {
        let data = {};
        try { data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch {}

        const fields = document.querySelectorAll(".profile-field");
        const map = { "Имя": "firstName", "Фамилия": "lastName", "Телефон": "phone", "Электронная почта": "email" };

        const values = {};
        fields.forEach(field => {
            const label = field.querySelector("span").textContent.replace("*", "").trim();
            const key = map[label];
            const strong = field.querySelector("strong");
            if (key && strong && data[key] !== undefined) {
                strong.textContent = data[key];
                values[key] = data[key];
            }
        });

        // Обновляем центральный заголовок и аватар
        const nameHeading = document.querySelector(".personal-info-text h2");
        const avatar = document.querySelector(".large-avatar");
        const firstName = values.firstName || "Анна";
        const lastName = values.lastName || "Смирнова";

        if (nameHeading) nameHeading.textContent = firstName + " " + lastName;
        if (avatar) avatar.textContent = firstName.charAt(0).toUpperCase();

        // Обновляем боковое меню
        const sidebarName = document.querySelector(".profile-user-mini h3");
        const sidebarAvatar = document.querySelector(".profile-user-mini .avatar");
        if (sidebarName) sidebarName.textContent = firstName;
        if (sidebarAvatar) sidebarAvatar.textContent = firstName.charAt(0).toUpperCase();
    }

    // Запускаем сразу
    applySaved();

    // И на всякий случай ещё раз после полной загрузки
    window.addEventListener("load", applySaved);

    // Кнопка "Изменить"
    const editBtn = document.querySelector(".edit-profile-button");
    if (!editBtn) return;

    let isEditing = false;
    let originalValues = {};

    editBtn.addEventListener("click", function () {
        const fields = document.querySelectorAll(".profile-field");
        const map = { "Имя": "firstName", "Фамилия": "lastName", "Телефон": "phone", "Электронная почта": "email" };

        if (!isEditing) {
            // Включаем редактирование
            fields.forEach(field => {
                const strong = field.querySelector("strong");
                if (!strong) return;
                const label = field.querySelector("span").textContent.replace("*", "").trim();
                const key = map[label];
                originalValues[key] = strong.textContent.trim();

                const input = document.createElement("input");
                input.type = "text";
                input.value = strong.textContent.trim();
                input.className = "profile-field-input";
                input.required = true;
                input.addEventListener("input", function () { this.classList.remove("invalid"); });
                strong.replaceWith(input);
            });
            editBtn.textContent = "Сохранить";
            isEditing = true;
        } else {
            // Проверяем пустые поля
            let hasEmpty = false;
            fields.forEach(field => {
                const input = field.querySelector("input");
                if (input && !input.value.trim()) {
                    input.classList.add("invalid");
                    hasEmpty = true;
                }
            });
            if (hasEmpty) {
                alert("Заполните все обязательные поля");
                return;
            }

            // Сохраняем
            const data = {};
            fields.forEach(field => {
                const input = field.querySelector("input");
                if (!input) return;
                const label = field.querySelector("span").textContent.replace("*", "").trim();
                const key = map[label];
                data[key] = input.value.trim();

                const strong = document.createElement("strong");
                strong.textContent = input.value.trim();
                input.replaceWith(strong);
            });

            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
            editBtn.textContent = "Изменить";
            isEditing = false;

            // Применяем изменения
            applySaved();
        }
    });
})();