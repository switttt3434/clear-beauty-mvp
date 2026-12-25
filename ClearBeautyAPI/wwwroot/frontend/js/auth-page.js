// Дожидаемся загрузки разметки, чтобы обе формы уже были на странице
document.addEventListener("DOMContentLoaded", function () {
    // Разбираем параметры после знака вопроса в адресе
    const params = new URLSearchParams(location.search);
    // Читаем адрес возврата из next
    const rawNext = params.get("next");
    // Возвращаем пользователя только на внутреннюю HTML-страницу.
    const requestedNext = rawNext && /^[a-zA-Z0-9_-]+\.html(?:[?#].*)?$/.test(rawNext)
        // Для неподходящего адреса сбрасываем next, чтобы перейти по роли
        ? rawNext : null;
    // Здесь показываем причину отказа для обеих форм
    const errorEl = document.getElementById("auth-error");
    // Находим переключатели входа и регистрации
    const tabs = document.querySelectorAll(".auth-tab");
    // Получаем форму проверки почты и пароля
    const loginForm = document.getElementById("login-form");
    // Получаем форму создания нового аккаунта
    const registerForm = document.getElementById("register-form");

    // Выбираем стартовую страницу по роли
    function defaultNext(user) {
        // Администратор управляет каталогом
        if (user && ClearBeautyAuth.isAdmin(user)) return "admin_beauty.html";
        // Мастер попадает в свой кабинет
        if (user && ClearBeautyAuth.isMaster(user)) return "master_cabinet.html";
        // Клиенту открываем личный профиль
        return "profile_beauty.html";
    }

    // Определяем, куда перейти после входа или регистрации
    function goAfterAuth(user) {
        // Для администратора роль важнее параметра next
        if (user && ClearBeautyAuth.isAdmin(user)) {
            // Открываем панель управления
            location.href = "admin_beauty.html";
            // Выходим из обработчика
            return;
        }
        // Проверяем, была ли в ссылке допустимая страница возврата
        if (requestedNext) {
            // Возвращаем туда, где потребовался вход
            location.href = requestedNext;
            // Выходим из обработчика
            return;
        }
        // При прямом входе используем страницу по роли
        location.href = defaultNext(user);
    }

    // Пользователя с активным входом пропускаем дальше, кроме случая reauth=1
    if (ClearBeautyAuth.isLoggedIn() && params.get("reauth") !== "1") {
        // Узнаём, какой аккаунт сейчас открыт
        const currentUser = ClearBeautyAuth.getCurrentUser();
        // Сначала проверяем права администратора
        const target = ClearBeautyAuth.isAdmin(currentUser)
            // Администратора сразу направляем в панель управления
            ? "admin_beauty.html"
            // Остальным подходит next или обычная страница их роли
            : (requestedNext || defaultNext(currentUser));
        // Заменяем страницу входа в истории, чтобы кнопка «Назад» не вернула на форму
        location.replace(target);
        // Выходим из обработчика
        return;
    }

    // Обе формы используют одно место для ошибок
    function showError(message) {
        // Выводим сообщение как текст или очищаем его
        if (errorEl) errorEl.textContent = message || "";
    }

    // Переключаемся между входом и созданием аккаунта
    function switchTab(name) {
        // Подсвечиваем вкладку, у которой data-tab совпадает с выбранным режимом
        tabs.forEach(tab => tab.classList.toggle("active", tab.dataset.tab === name));
        // Открываем форму входа только на вкладке login
        loginForm.classList.toggle("active", name === "login");
        // Показываем поля регистрации при выборе register
        registerForm.classList.toggle("active", name === "register");
        // Убираем ошибку от предыдущей формы
        showError("");
    }

    // Подключаем каждую вкладку к общей функции переключения
    tabs.forEach(tab => {
        // При клике берём режим из атрибута нажатой вкладки
        tab.addEventListener("click", () => switchTab(tab.dataset.tab));
    });

    // По ссылке с mode=register сразу открываем регистрацию
    if (params.get("mode") === "register") switchTab("register");

        // После входа учитываем роль и страницу возврата.
        loginForm.addEventListener("submit", async function (e) {
        // Отменяем стандартное действие браузера, чтобы обработать событие на странице
        e.preventDefault();
        // Читаем текущие значения полей входа
        const data = new FormData(loginForm);
        // При ошибке переходим к обработчику catch
        try {
            // Ждём результата проверки почты и пароля
            const user = await ClearBeautyAuth.login(data.get("email"), data.get("password"));
            // По роли и адресу возврата выбираем следующую страницу
            goAfterAuth(user);
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Если причина неизвестна, показываем общее сообщение о сбое входа
            showError(err.message || "Не удалось войти");
        }
    });

    // Ошибку регистрации показываем прямо в форме, чтобы можно было исправить данные.
    registerForm.addEventListener("submit", async function (e) {
        // Отменяем стандартное действие браузера, чтобы обработать событие на странице
        e.preventDefault();
        // Собираем поля регистрации по их именам в HTML
        const data = new FormData(registerForm);
        // При ошибке переходим к обработчику catch
        try {
            // Передаём данные формы в модуль регистрации
            const user = await ClearBeautyAuth.register({
                // Имя пользователя
                firstName: data.get("firstName"),
                // Фамилия для подписи профиля
                lastName: data.get("lastName"),
                // Телефон для связи
                phone: data.get("phone"),
                // Почта аккаунта
                email: data.get("email"),
                // Пароль для проверки входа
                password: data.get("password"),
                // Значение 1 означает регистрацию мастера
                asMaster: data.get("asMaster") === "1"
            });
            // Сразу открываем нужную страницу для созданного аккаунта
            goAfterAuth(user);
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Оставляем форму открытой и сообщаем, что нужно исправить
            showError(err.message || "Не удалось зарегистрироваться");
        }
    });

});
