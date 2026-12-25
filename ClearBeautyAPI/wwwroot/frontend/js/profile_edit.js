// Держим данные формы внутри скрипта профиля
(function () {
    // Задаём ключ сохранённых контактов
    const STORAGE_KEY = "clearBeautyProfile";

    // Заполняем профиль после открытия или сохранения
    function applySaved() {
        // Начинаем с пустых полей
        let data = {};
        // При повреждённой записи оставляем пустой объект
        try { data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}"); } catch {}

        // Данные текущего аккаунта имеют приоритет над сохранёнными полями профиля.
        if (window.ClearBeautyAuth) {
            // Читаем данные текущего пользователя
            const user = ClearBeautyAuth.getCurrentUser();
            // Заменяем локальную копию актуальными полями аккаунта
            if (user) {
                // Собираем имя и контакты для отображения
                data = {
                    // Имя пользователя
                    firstName: user.firstName || "",
                    // Фамилия для подписи профиля
                    lastName: user.lastName || "",
                    // Телефон для связи
                    phone: user.phone || "",
                    // Почта аккаунта
                    email: user.email || ""
                };
                // Обновляем копию профиля в браузере
                ClearBeautyAuth.syncProfile(user);
            }
        }

        // Собираем строки с контактами профиля
        const fields = document.querySelectorAll(".profile-field");
        // Связываем русские подписи с именами полей в данных
        const map = { "Имя": "firstName", "Фамилия": "lastName", "Телефон": "phone", "Электронная почта": "email" };

        // Запоминаем выведенные значения для шапки профиля
        const values = {};
        // Обходим строки профиля
        fields.forEach(field => {
            // Убираем двоеточие из подписи перед поиском ключа
            const label = field.querySelector("span").textContent.replace("*", "").trim();
            // По подписи узнаём, какое значение подставить
            const key = map[label];
            // Находим значение рядом с подписью
            const strong = field.querySelector("strong");
            // Проверяем, что есть и место для текста, и само поле
            if (key && strong && data[key] !== undefined) {
                // При пустом значении показываем прочерк
                strong.textContent = data[key] || "—";
                // Запоминаем исходное значение без прочерка
                values[key] = data[key];
            }
        });

        // Находим полное имя над анкетой
        const nameHeading = document.querySelector(".personal-info-text h2");
        // Получаем большой аватар для инициалов
        const avatar = document.querySelector(".large-avatar");
        // Берём имя для подписи
        const firstName = values.firstName || "";
        // Добавляем фамилию, если она заполнена
        const lastName = values.lastName || "";
        // Соединяем непустые части имени через пробел
        const fullName = [firstName, lastName].filter(Boolean).join(" ") || "—";

        // Обновляем имя в заголовке
        if (nameHeading) nameHeading.textContent = fullName;
        // Ставим первую букву имени на аватар
        if (avatar) avatar.textContent = (firstName.charAt(0) || "?").toUpperCase();

        // Находим второе место показа имени
        const sidebarName = document.querySelector(".profile-user-mini h3");
        // Берём аватар из боковой панели
        const sidebarAvatar = document.querySelector(".profile-user-mini .avatar");
        // Дублируем имя в боковом меню
        if (sidebarName) sidebarName.textContent = firstName || "—";
        // Обновляем букву на маленьком аватаре
        if (sidebarAvatar) sidebarAvatar.textContent = (firstName.charAt(0) || "?").toUpperCase();
    }

    // Заполняем уже доступные поля
    applySaved();
    // Повторяем заполнение после полной загрузки страницы
    window.addEventListener("load", applySaved);

    // Ищем кнопку переключения режима
    const editBtn = document.querySelector(".edit-profile-button");
    // Без кнопки оставляем профиль в режиме просмотра
    if (!editBtn) return;

    // Изначально поля доступны только для чтения
    let isEditing = false;

    // Первый клик заменяет текст полями ввода, второй проверяет и сохраняет изменения.
    editBtn.addEventListener("click", function () {
        // Собираем строки заново при каждом нажатии
        const fields = document.querySelectorAll(".profile-field");
        // Сопоставляем подписи с ключами для сохранения
        const map = { "Имя": "firstName", "Фамилия": "lastName", "Телефон": "phone", "Электронная почта": "email" };

        // При первом нажатии открываем редактор
        if (!isEditing) {
            // Для каждой строки создаём своё поле ввода
            fields.forEach(field => {
                // Находим текст для замены полем ввода
                const strong = field.querySelector("strong");
                // Пропускаем строки без значения
                if (!strong) return;
                // Читаем название редактируемого поля
                const label = field.querySelector("span").textContent.replace("*", "").trim();
                // Выбираем тип поля по его назначению
                const key = map[label];
                // Создаём редактируемое поле
                const input = document.createElement("input");
                // Для почты используем тип email
                input.type = key === "email" ? "email" : "text";
                // Вместо прочерка оставляем пустую строку
                input.value = strong.textContent.trim() === "—" ? "" : strong.textContent.trim();
                // Подключаем стиль редактора
                input.className = "profile-field-input";
                // Помечаем обязательные поля
                if (key === "firstName" || key === "email") input.required = true;
                // Почту показываем без возможности изменения
                if (key === "email") input.disabled = true;
                // Убираем подсветку ошибки при вводе
                input.addEventListener("input", function () { this.classList.remove("invalid"); });
                // Заменяем текст полем прямо на его месте
                strong.replaceWith(input);
            });
            // Меняем действие кнопки на сохранение
            editBtn.textContent = "Сохранить";
            // Запоминаем, что редактор открыт
            isEditing = true;
            // Выходим из обработчика
            return;
        }

        // Перед сохранением считаем форму заполненной
        let hasEmpty = false;
        // Проверяем обязательные поля по очереди
        fields.forEach(field => {
            // Проверяем содержимое поля этой строки
            const input = field.querySelector("input");
            // Ищем поля без текста после удаления пробелов
            if (input && input.required && !input.value.trim()) {
                // Подсвечиваем пропущенное поле
                input.classList.add("invalid");
                // Отмечаем, что сохранять пока нельзя
                hasEmpty = true;
            }
        });
        // Проверяем результат для всей формы
        if (hasEmpty) {
            // Просим заполнить пропуски
            alert("Заполните все обязательные поля");
            // Выходим из обработчика
            return;
        }

        // Готовим объект с изменениями
        const data = {};
        // Считываем значения из редактора
        fields.forEach(field => {
            // Находим введённое значение для сохранения
            const input = field.querySelector("input");
            // Пропускаем строки без поля ввода
            if (!input) return;
            // Сопоставляем значение с подписью в профиле
            const label = field.querySelector("span").textContent.replace("*", "").trim();
            // Определяем имя свойства по подписи
            const key = map[label];
            // Отбрасываем пробелы по краям
            data[key] = input.value.trim();

            // Создаём элемент для режима просмотра
            const strong = document.createElement("strong");
            // Для незаполненных данных возвращаем прочерк
            strong.textContent = input.value.trim() || "—";
            // Заменяем поле готовым текстом
            input.replaceWith(strong);
        });

        // Обновляем профиль в браузере и сразу показываем новое имя в шапке.
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        // Проверяем, нужно ли обновить также локальный аккаунт
        if (window.ClearBeautyAuth && ClearBeautyAuth.isLoggedIn()) {
            // Передаём изменяемые поля в модуль профиля
            ClearBeautyAuth.updateCurrentUser({
                // Имя пользователя
                firstName: data.firstName,
                // Фамилия для подписи профиля
                lastName: data.lastName,
                // Телефон для связи
                phone: data.phone
            });
            // Обновляем инициалы в меню
            ClearBeautyAuth.updateHeader();
        }

        // Возвращаем кнопке исходное действие
        editBtn.textContent = "Изменить";
        // Закрываем режим редактирования
        isEditing = false;
        // Заново заполняем все подписи сохранёнными данными
        applySaved();
    });
})();