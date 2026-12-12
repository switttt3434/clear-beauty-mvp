document.addEventListener("DOMContentLoaded", function () {
    const card = document.querySelector(".personal-data");
    if (!card) return;

    const editBtn = card.querySelector(".edit-profile-button");
    const fields = card.querySelectorAll(".profile-field");
    const nameHeading = card.querySelector(".personal-info-text h2");
    const avatar = card.querySelector(".large-avatar");

    let isEditing = false;
    let originalValues = {};

    const STORAGE_KEY = "clearBeautyProfile";

    // Загрузка сохранённых данных
    function loadSaved() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
            fields.forEach(field => {
                const label = field.querySelector("span").textContent.trim();
                const strong = field.querySelector("strong");
                const key = labelToKey(label);
                if (saved[key] !== undefined && strong) {
                    strong.textContent = saved[key];
                }
            });
            updateHeader();
        } catch {}
    }

    function labelToKey(label) {
        const map = {
            "Имя": "firstName",
            "Фамилия": "lastName",
            "Телефон": "phone",
            "Электронная почта": "email"
        };
        return map[label] || label;
    }

    function updateHeader() {
        const firstName = getFieldText("Имя");
        const lastName = getFieldText("Фамилия");
        if (nameHeading) {
            nameHeading.textContent = `${firstName} ${lastName}`.trim() || "Анна Смирнова";
        }
        if (avatar) {
            avatar.textContent = firstName.charAt(0).toUpperCase() || "А";
        }
    }

    function getFieldText(label) {
        for (const f of fields) {
            if (f.querySelector("span").textContent.trim() === label) {
                const el = f.querySelector("strong") || f.querySelector("input");
                return el ? (el.value || el.textContent) : "";
            }
        }
        return "";
    }

    function saveToStorage() {
        const data = {};
        fields.forEach(field => {
            const label = field.querySelector("span").textContent.trim();
            const el = field.querySelector("strong") || field.querySelector("input");
            if (el) {
                data[labelToKey(label)] = el.value || el.textContent;
            }
        });
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }

    function enableEditing() {
    fields.forEach(field => {
        const strong = field.querySelector("strong");
        if (!strong) return;
        const value = strong.textContent.trim();
        const label = field.querySelector("span").textContent.trim();
        originalValues[labelToKey(label)] = value;

        const input = document.createElement("input");
        input.type = "text";
        input.value = value;
        input.className = "profile-field-input";
        input.required = true;  // ← добавлено
        input.setAttribute("required", "");  // ← добавлено для надёжности
        
        // Убираем подсветку ошибки при вводе
        input.addEventListener("input", function () {
            this.classList.remove("invalid");
        });

        strong.replaceWith(input);
    });
    editBtn.textContent = "Сохранить";
    isEditing = true;
}

   function disableEditing(save) {
    if (save) {
        // Проверяем, что все поля заполнены
        let hasEmpty = false;
        fields.forEach(field => {
            const input = field.querySelector("input");
            if (input && !input.value.trim()) {
                input.classList.add("invalid");
                hasEmpty = true;
            }
        });

        if (hasEmpty) {
            // Показываем сообщение и не сохраняем
            alert("Пожалуйста, заполните все обязательные поля");
            return;  // ← выходим, не переключаем режим
        }
    }

    fields.forEach(field => {
        const input = field.querySelector("input");
        if (!input) return;
        const label = field.querySelector("span").textContent.trim();
        const strong = document.createElement("strong");
        strong.textContent = save 
            ? input.value.trim() 
            : originalValues[labelToKey(label)];
        input.replaceWith(strong);
    });
    editBtn.textContent = "Изменить";
    isEditing = false;
    if (save) {
        saveToStorage();
        updateHeader();
    }
}

    // Клик по кнопке
    editBtn.addEventListener("click", function () {
        if (!isEditing) {
            enableEditing();
        } else {
            disableEditing(true);
        }
    });

    // Enter = сохранить, Escape = отмена
    card.addEventListener("keydown", function (e) {
        if (e.key === "Enter" && isEditing) {
            e.preventDefault();
            disableEditing(true);
        }
        if (e.key === "Escape" && isEditing) {
            e.preventDefault();
            disableEditing(false);
        }
    });

    // Загрузить данные при старте
    loadSaved();
});