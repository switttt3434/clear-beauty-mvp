// Делаем функции входа и работы с профилем доступными всем страницам
window.ClearBeautyAuth = (function () {
    // Здесь браузер хранит список известных аккаунтов
    const USERS_KEY = "clearBeautyUsers";
    // По этому ключу находим текущий сеанс
    const SESSION_KEY = "clearBeautySession";
    // Здесь лежат поля для отображения в профиле
    const PROFILE_KEY = "clearBeautyProfile";

    // Встроенный администратор входит через отдельную локальную проверку
    const HARDCODED_ADMIN = {
        // Номер записи
        id: "admin",
        // Имя для входа
        login: "admin",
        // Почта аккаунта
        email: "admin",
        // Пароль для проверки входа
        password: "admin",
        // Имя пользователя
        firstName: "Админ",
        // Фамилия для подписи профиля
        lastName: "",
        // Телефон для связи
        phone: "",
        // Роль определяет доступные разделы сайта
        role: "admin"
    };

    // Читаем сохранённые данные с запасным значением
    function readJson(key, fallback) {
        // При ошибке переходим к обработчику catch
        try {
            // Разбираем строку из хранилища браузера как JSON
            const raw = JSON.parse(localStorage.getItem(key) || "null");
            // Если ключа нет, используем переданное значение по умолчанию
            return raw == null ? fallback : raw;
        // Обрабатываем повреждённую запись в браузере
        } catch {
            // Возвращаем запасное значение, чтобы страница продолжила работу
            return fallback;
        }
    }

    // Сохраняем объект под заданным ключом
    function writeJson(key, value) {
        // Хранилище принимает строки, поэтому переводим данные в JSON
        localStorage.setItem(key, JSON.stringify(value));
    }

    // Приводим логины к одному виду перед поиском
    function normalizeLogin(value) {
        // Убираем пробелы по краям и различия в регистре букв
        return String(value || "").trim().toLowerCase();
    }

    // Проверяем, принадлежит ли логин этому пользователю
    function userMatchesLogin(user, login) {
        // Готовим введённый текст к сравнению
        const key = normalizeLogin(login);
        // Сравниваем с почтой и логином аккаунта
        return normalizeLogin(user.email) === key || normalizeLogin(user.login) === key;
    }

    // Разделяем полное имя из базы на поля профиля
    function splitFullName(fullName) {
        // Разбиваем строку по пробелам и пропускаем пустые части
        const parts = String(fullName || "").trim().split(/\s+/).filter(Boolean);
        // Первое слово считаем именем, остальные записываем в фамилию
        return {
            // Имя пользователя
            firstName: parts[0] || "",
            // Фамилия для подписи профиля
            lastName: parts.slice(1).join(" ")
        };
    }

    // Приводим ответ сервера к формату, который используют страницы сайта.
    function normalizeApiUser(apiUser, fallback = {}) {
        // Разбираем имя, которое вернул сервер
        const split = splitFullName(apiUser.name);
        // Недостающие поля берём из данных формы
        return {
            // Номер записи
            id: apiUser.id,
            // Почта аккаунта
            email: normalizeLogin(apiUser.email || fallback.email || ""),
            // Имя для показа на странице
            name: apiUser.name || [fallback.firstName, fallback.lastName].filter(Boolean).join(" "),
            // Имя пользователя
            firstName: fallback.firstName || split.firstName,
            // Фамилия для подписи профиля
            lastName: fallback.lastName || split.lastName,
            // Телефон для связи
            phone: apiUser.phone || fallback.phone || "",
            // Роль определяет доступные разделы сайта
            role: apiUser.role || fallback.role || "client"
        };
    }

    // Следим, чтобы локальный администратор присутствовал в списке
    function ensureAdminUser(users) {
        // Копируем массив, а при неверном формате начинаем с пустого списка
        const list = Array.isArray(users) ? users.slice() : [];
        // Ищем ранее сохранённого администратора по любому из признаков
        const index = list.findIndex(u =>
            // Проверяем служебный логин
            normalizeLogin(u.login) === "admin" ||
            // Учитываем старые записи с логином в поле почты
            normalizeLogin(u.email) === "admin" ||
            // Проверяем строковый номер встроенной записи
            u.id === "admin" ||
            // Учитываем аккаунты с ролью администратора
            u.role === "admin"
        );
        // Обновляем найденную запись встроенными значениями
        if (index >= 0) list[index] = { ...list[index], ...HARDCODED_ADMIN };
        // При первом запуске добавляем администратора в начало
        else list.unshift({ ...HARDCODED_ADMIN });
        // Возвращаем список с учётом обновления
        return list;
    }

    // Загружаем локальные аккаунты
    function getUsers() {
        // При первом посещении список пуст
        const users = readJson(USERS_KEY, []);
        // Проверяем наличие встроенной записи
        const withAdmin = ensureAdminUser(Array.isArray(users) ? users : []);
        // Для сравнения берём исходный массив без исправлений
        const raw = Array.isArray(users) ? users : [];
        // Проверяем, изменилось ли содержимое после проверки
        if (JSON.stringify(raw) !== JSON.stringify(withAdmin)) {
            // Записываем исправленный список только при изменениях
            writeJson(USERS_KEY, withAdmin);
        }
        // Отдаём актуальные аккаунты
        return withAdmin;
    }

    // Сохраняем список пользователей в этом браузере
    function saveUsers(users) {
        // Перед записью восстанавливаем обязательную запись администратора
        writeJson(USERS_KEY, ensureAdminUser(users));
    }

    // Добавляем пользователя или обновляем его прежнюю запись
    function upsertLocalUser(user) {
        // Берём текущий список из браузера
        const users = getUsers();
        // Ищем совпадение, чтобы избежать дубля после входа
        const idx = users.findIndex(u =>
            // Сравниваем номера как строки и учитываем совпадение почты
            String(u.id) === String(user.id) || userMatchesLogin(u, user.email)
        );
        // Новые данные заменяют совпавшие поля старого профиля
        if (idx >= 0) users[idx] = { ...users[idx], ...user };
        // Нового пользователя добавляем в конец
        else users.push(user);
        // Сохраняем результат объединения
        saveUsers(users);
    }

    // Проверяем, кто входил в этом браузере
    function getSession() {
        // При отсутствии сеанса возвращаем null
        return readJson(SESSION_KEY, null);
    }

    // По данным сессии браузер определяет, чей профиль показывать.
    function setSession(session) {
        // При выходе удаляем ключ сеанса
        if (!session) localStorage.removeItem(SESSION_KEY);
        // При входе запоминаем, какой аккаунт выбран
        else writeJson(SESSION_KEY, session);
    }

    // Находим пользователя по сохранённому сеансу
    function getCurrentUser() {
        // Читаем сведения о последнем входе
        const session = getSession();
        // Без сеанса страница работает в гостевом режиме
        if (!session) return null;
        // Получаем список для поиска аккаунта
        const users = getUsers();
        // Если в сеансе есть номер, ищем сначала по нему
        if (session.userId != null) {
            // Учитываем, что один и тот же номер может прийти строкой или числом
            const byId = users.find(u => String(u.id) === String(session.userId));
            // Сразу возвращаем найденную запись
            if (byId) return byId;
        }
        // Для старых сеансов пробуем найти пользователя по почте
        const key = normalizeLogin(session.email || session.login);
        // Без адреса продолжать поиск нельзя
        if (!key) return null;
        // Возвращаем совпавшую учётную запись или null
        return users.find(u => userMatchesLogin(u, key)) || null;
    }

    // Проверяем вход по данным браузера
    function isLoggedIn() {
        // Преобразуем результат поиска в true или false
        return !!getCurrentUser();
    }

    // Определяем, показывать ли функции администратора
    function isAdmin(user) {
        // Если пользователь не передан, берём текущего
        const current = user || getCurrentUser();
        // Проверяем роль admin
        return !!(current && current.role === "admin");
    }

    // Определяем доступность кабинета мастера
    function isMaster(user) {
        // По умолчанию проверяем вошедшего пользователя
        const current = user || getCurrentUser();
        // Проверяем роль master
        return !!(current && current.role === "master");
    }

    // Готовим анкету мастера при первом входе
    function ensureMasterProfile(user) {
        // Пропускаем другие роли и страницы без модуля анкет
        if (!user || user.role !== "master" || !window.ClearBeautyMasterData) return null;
        // Получаем существующую анкету или создаём её
        return ClearBeautyMasterData.ensureForUser(user);
    }

    // Обновляем данные для страницы профиля
    function syncProfile(user) {
        // При выходе очищаем сведения прошлого аккаунта
        if (!user) {
            // Удаляем сохранённые поля из браузера
            localStorage.removeItem(PROFILE_KEY);
            // Выходим из обработчика
            return;
        }
        // Копируем контактные данные текущего пользователя
        writeJson(PROFILE_KEY, {
            // Имя пользователя
            firstName: user.firstName || "",
            // Фамилия для подписи профиля
            lastName: user.lastName || "",
            // Телефон для связи
            phone: user.phone || "",
            // Почта аккаунта
            email: user.email || ""
        });
    }

    // Сохраняем изменения текущего аккаунта в браузере
    function updateCurrentUser(patch) {
        // Определяем, чей профиль открыт
        const current = getCurrentUser();
        // Гость не может обновить профиль
        if (!current) return null;
        // Получаем список для внесения правок
        const users = getUsers();
        // Находим позицию пользователя по номеру
        const index = users.findIndex(u => String(u.id) === String(current.id));
        // Прекращаем обновление, если аккаунт исчез
        if (index < 0) return null;

        // Для администратора ограничиваем набор изменяемых полей
        if (users[index].role === "admin") {
            // Работаем с копией переданных изменений
            const safe = { ...patch };
            // Не даём форме изменить роль администратора
            delete safe.role;
            // Сохраняем служебный логин
            delete safe.login;
            // Исключаем смену пароля через поля профиля
            delete safe.password;
            // Сохраняем исходный номер аккаунта
            delete safe.id;
            // Собираем обновлённую запись администратора
            users[index] = {
                // Начинаем с прежних данных
                ...users[index],
                // Подставляем встроенные поля администратора
                ...HARDCODED_ADMIN,
                // Имя пользователя
                firstName: safe.firstName != null ? safe.firstName : users[index].firstName,
                // Фамилия для подписи профиля
                lastName: safe.lastName != null ? safe.lastName : users[index].lastName,
                // Телефон для связи
                phone: safe.phone != null ? safe.phone : users[index].phone
            };
        // Для обычных пользователей разрешаем стандартные правки
        } else {
            // Для обычного аккаунта объединяем старые поля с новыми
            users[index] = {
                // Сохраняем поля, которые форма не меняла
                ...users[index],
                // Подставляем отредактированные значения
                ...patch,
                // Почта аккаунта
                email: users[index].email,
                // Роль определяет доступные разделы сайта
                role: users[index].role || "client"
            };
        }
        // Записываем обновлённый список
        saveUsers(users);
        // Обновляем отдельную копию для страницы профиля
        syncProfile(users[index]);
        // Возвращаем сохранённую запись вызывающей форме
        return users[index];
    }

    // Создаём аккаунт по данным формы
    async function register(data) {
        // Убираем пробелы и приводим почту к нижнему регистру
        const email = normalizeLogin(data.email);
        // Сохраняем регистр символов пароля
        const password = String(data.password || "");
        // Убираем лишние пробелы вокруг имени
        const firstName = String(data.firstName || "").trim();
        // Очищаем фамилию по краям
        const lastName = String(data.lastName || "").trim();
        // Подготавливаем телефон для отправки
        const phone = String(data.phone || "").trim();

        // Проверяем обязательные поля до запроса
        if (!email || !password || !firstName) {
            // Подсказываем, какие поля нужно заполнить
            throw new Error("Заполните имя, email и пароль");
        }
        // Отдельно проверяем служебное имя
        if (email === "admin") {
            // Останавливаем регистрацию с зарезервированным логином
            throw new Error("Этот логин зарезервирован");
        }
        // Проверяем минимальную длину пароля
        if (password.length < 4) {
            // Сообщаем о слишком коротком пароле
            throw new Error("Пароль должен быть не короче 4 символов");
        }

        // Собираем полное имя без лишнего пробела при пустой фамилии
        const fullName = [firstName, lastName].filter(Boolean).join(" ");
        // По отметке в форме выбираем роль мастера или клиента
        const role = data.asMaster ? "master" : "client";

        // Сначала регистрируем пользователя на сервере, затем сохраняем его данные в браузере.
        const res = await fetch("/api/auth/register", {
            // Способ обращения к серверу
            method: "POST",
            // Передаём формат данных в заголовках
            headers: { "Content-Type": "application/json" },
            // Собираем содержимое запроса
            body: JSON.stringify({
                // Имя для показа на странице
                name: fullName,
                // Почта аккаунта
                email,
                // Пароль для проверки входа
                password,
                // Телефон для связи
                phone,
                // Роль определяет доступные разделы сайта
                role
            })
        });

        // Проверяем, принял ли сервер регистрацию
        if (!res.ok) {
            // Читаем объяснение отказа
            const text = await res.text();
            // Передаём причину в форму регистрации
            throw new Error(text || "Не удалось зарегистрироваться");
        }

        // Разбираем созданную запись из ответа
        const apiUser = await res.json();
        // Дополняем её данными, введёнными при регистрации
        const user = normalizeApiUser(apiUser, { firstName, lastName, phone, email, role });

        // Добавляем аккаунт в локальный список
        upsertLocalUser(user);
        // Запоминаем вход по номеру и почте
        setSession({ userId: user.id, email: user.email, role: user.role });
        // Готовим поля для страницы профиля
        syncProfile(user);
        // Создаём анкету, если зарегистрировался мастер
        ensureMasterProfile(user);
        // Передаём пользователя форме для перехода в кабинет
        return user;
    }

    // Проверяем введённые данные при входе
    async function login(loginOrEmail, password) {
        // Приводим почту или логин к виду для сравнения
        const normalized = normalizeLogin(loginOrEmail);
        // Оставляем пароль в исходном регистре
        const pass = String(password || "");

        // Встроенного администратора проверяем в браузере
        if (normalized === "admin") {
            // Ищем соответствующий аккаунт среди сохранённых
            const adminUser = getUsers().find(u =>
                // Сверяем одновременно логин и пароль
                userMatchesLogin(u, normalized) && String(u.password || "") === pass
            );
            // При несовпадении останавливаем вход
            if (!adminUser) throw new Error("Неверный логин или пароль");
            // Локальный администратор не должен наследовать чужую серверную сессию.
            await endServerSession();
            // Запоминаем локальный вход администратора
            setSession({ userId: adminUser.id, email: adminUser.email, role: "admin" });
            // Обновляем отображаемые поля администратора
            syncProfile(adminUser);
            // Возвращаем данные для перехода в панель управления
            return adminUser;
        }

        // Для остальных пользователей проверяем данные на сервере
        const res = await fetch("/api/auth/login", {
            // Способ обращения к серверу
            method: "POST",
            // Передаём формат данных в заголовках
            headers: { "Content-Type": "application/json" },
            // Собираем содержимое запроса
            body: JSON.stringify({
                // Почта аккаунта
                email: normalized,
                // Пароль для проверки входа
                password: pass
            })
        });

        // Проверяем ответ на запрос входа
        if (!res.ok) {
            // Читаем причину отказа сервера
            const text = await res.text();
            // Показываем причину в форме входа
            throw new Error(text || "Неверный логин или пароль");
        }

        // Получаем сведения об авторизованном пользователе
        const apiUser = await res.json();
        // Приводим поля к формату сайта
        const user = normalizeApiUser(apiUser, { email: normalized });

        // Обновляем сохранённый аккаунт
        upsertLocalUser(user);
        // Привязываем текущий сеанс к этому пользователю
        setSession({ userId: user.id, email: user.email, role: user.role });
        // Обновляем профиль после входа
        syncProfile(user);
        // Проверяем наличие анкеты мастера
        ensureMasterProfile(user);
        // Передаём данные для выбора страницы
        return user;
    }

    // Завершаем вход на стороне сервера
    async function endServerSession() {
        // Завершаем сеанс на сервере, чтобы браузер больше не мог отправлять запросы от имени пользователя.
        const response = await fetch("/api/auth/logout", { method: "POST" });
        // Сообщаем, если сервер не подтвердил выход
        if (!response.ok) throw new Error("Не удалось завершить сеанс. Попробуйте ещё раз.");
    }

    // Выходим из аккаунта на сайте
    async function logout() {
        // Ждём подтверждения выхода от сервера
        await endServerSession();
        // Очищаем текущий вход в браузере
        setSession(null);
        // Удаляем данные профиля из локального хранилища
        syncProfile(null);
    }

    // Проверяем вход перед действием, доступным только пользователям
    function requireAuth(nextUrl) {
        // Разрешаем действие вошедшему пользователю
        if (isLoggedIn()) return true;
        // Выбираем страницу возврата после входа
        const next = nextUrl || (location.pathname.split("/").pop() + location.search);
        // Кодируем адрес, чтобы его параметры не смешались с параметрами входа
        location.href = "auth.html?next=" + encodeURIComponent(next);
        // Останавливаем действие до завершения входа
        return false;
    }

    // Готовим ссылку для кнопки входа
    function authPageUrl(nextUrl) {
        // Используем переданный адрес или имя открытой страницы
        const current = nextUrl || (location.pathname.split("/").pop() || "");
        // Исключаем пустой адрес и служебную страницу
        if (!current || current === "admin_beauty.html" || current === "auth.html") {
            // Открываем вход без адреса возврата
            return "auth.html";
        }
        // Передаём страницу возврата через next
        return "auth.html?next=" + encodeURIComponent(current);
    }

    // Составляем подпись для аватара
    function initials(user) {
        // При отсутствии данных показываем вопросительный знак
        if (!user) return "?";
        // Берём первую букву имени
        const a = (user.firstName || "").charAt(0);
        // Добавляем первую букву фамилии
        const b = (user.lastName || "").charAt(0);
        // Переводим инициалы в верхний регистр
        return (a + b || a || "?").toUpperCase();
    }

    // Обновляем кнопки в шапке после смены аккаунта
    function updateHeader() {
        // Находим область кнопок в верхнем меню
        const actions = document.querySelector(".header-actions");
        // Пропускаем страницы без блока действий
        if (!actions) return;

        // Перед обновлением удаляем прошлое меню аккаунта
        actions.querySelectorAll("[data-auth-slot]").forEach(el => el.remove());

        // Определяем, кому показываем шапку
        const user = getCurrentUser();
        // Создаём контейнер для ссылок аккаунта
        const slot = document.createElement("div");
        // Назначаем оформление блока входа
        slot.className = "header-auth-slot";
        // Помечаем блок для замены при следующем обновлении
        slot.setAttribute("data-auth-slot", "1");

        // Для вошедшего пользователя собираем меню по роли
        if (user) {
            // Проверяем, открыт ли аккаунт администратора
            const isAdminUser = isAdmin(user);
            // Выбираем адрес для ссылки с инициалами
            const home = isAdminUser
                // Администратор переходит к управлению мастерами
                ? "admin_beauty.html"
                // Мастеру открываем кабинет, клиенту личный профиль
                : (isMaster(user) ? "master_cabinet.html" : "profile_beauty.html");
            // Отдельную ссылку на кабинет добавляем только мастеру
            const masterLink = (!isAdminUser && isMaster(user))
                // Добавляем переход в кабинет мастера
                ? '<a class="header-auth-login" data-master-bookings href="master_cabinet.html">Кабинет</a>'
                // Для других ролей оставляем строку пустой
                : "";
            // Собираем меню авторизованного пользователя
            slot.innerHTML =
                // Ставим ссылку мастера перед остальными кнопками
                masterLink +
                // Собираем ссылку на личную страницу
                '<a class="header-auth-user" href="' + home + '" title="' + (isAdminUser ? "Админка" : "Профиль") + '">' +
                // Показываем инициалы на аватаре
                '<span class="header-auth-avatar">' + initials(user) + "</span>" +
                // Выводим подпись профиля
                '<span class="header-auth-name">' + (user.firstName || "Профиль") + "</span>" +
                // Завершаем кликабельную область профиля
                "</a>" +
                // Добавляем кнопку завершения сеанса
                '<button type="button" class="header-auth-logout" data-auth-logout>Выйти</button>';
        }
        // Для гостя оставляем только вход
        else {
            // Для гостя готовим ссылку входа
            slot.innerHTML =
                // Добавляем в ссылку текущий адрес для возврата
                '<a class="header-auth-login" href="' + authPageUrl(location.pathname.split("/").pop()) + '">Войти</a>';
        }

        // Вставляем готовый блок в шапку
        actions.appendChild(slot);
        // Ищем ссылку мастера для счётчика новых визитов
        const masterLink = slot.querySelector("[data-master-bookings]");
        // Запрашиваем счётчик только для мастера с числовым номером
        if (masterLink && Number.isInteger(Number(user?.id)) && Number(user.id) > 0) {
            // Для значка в шапке достаточно узнать число непрочитанных записей.
            fetch(`/api/bookings/master/${Number(user.id)}/unread-count`, { cache: "no-store" })
                // Обрабатываем результат после ответа сервера
                .then(res => res.ok ? res.json() : null)
                // Обрабатываем результат после ответа сервера
                .then(data => {
                    // Отбрасываем ответ, если ссылка исчезла или аккаунт сменился
                    if (!masterLink.isConnected || String(getCurrentUser()?.id) !== String(user.id)) return;
                    // При нуле скрываем счётчик
                    if (Number(data?.count) > 0) {
                        // Создаём элемент для числа новых записей
                        const badge = document.createElement("span");
                        // Задаём оформление значка
                        badge.className = "header-auth-badge";
                        // Выводим число из ответа
                        badge.textContent = String(data.count);
                        // Помещаем счётчик внутрь ссылки мастера
                        masterLink.appendChild(badge);
                    }
                // Учитываем ошибку фонового запроса
                }).catch(() => {});
        }

        // Находим кнопку выхода в готовом меню
        const logoutBtn = slot.querySelector("[data-auth-logout]");
        // Проверяем, есть ли кнопка выхода в этом меню
        if (logoutBtn) {
            // При клике запускаем завершение сеанса
            logoutBtn.addEventListener("click", async function () {
                // Исключаем повторный клик до ответа
                logoutBtn.disabled = true;
                // Ждём окончания выхода
                try { await logout(); }
                // Обрабатываем неудачный выход
                catch (err) {
                    // Показываем причину сбоя
                    alert(err.message || "Не удалось выйти.");
                    // Разрешаем повторить попытку
                    logoutBtn.disabled = false;
                    // Выходим из обработчика
                    return;
                }
                // Узнаём, на какой странице нажали выход
                const currentPage = location.pathname.split("/").pop() || "index.html";
                // Проверяем, нужно ли уйти из закрытого раздела
                if (currentPage === "admin_beauty.html" || currentPage === "master_cabinet.html") {
                    // Отправляем пользователя на страницу входа
                    location.href = "auth.html";
                // С общедоступной страницы можно остаться на месте
                } else {
                    // На остальных страницах обновляем интерфейс для гостя
                    location.reload();
                }
            });
        }
    }

    // Открываем другим скриптам функции работы с аккаунтом
    return {
        // Читаем локальный список пользователей
        getUsers,
        // Узнаём, кто вошёл в браузере
        getCurrentUser,
        // Узнаём, показывать ли меню аккаунта
        isLoggedIn,
        // Проверяем роль администратора
        isAdmin,
        // Проверяем наличие роли мастера
        isMaster,
        // Регистрируем новый аккаунт
        register,
        // Проверяем данные при входе
        login,
        // Завершаем текущий сеанс
        logout,
        // Переводим гостя на вход перед закрытым действием
        requireAuth,
        // Готовим ссылку на вход с возвратом
        authPageUrl,
        // Готовим буквы для аватара
        initials,
        // Обновляем кнопки аккаунта в шапке
        updateHeader,
        // Обновляем копию контактов для страницы профиля
        syncProfile,
        // Вносим изменения в текущий аккаунт браузера
        updateCurrentUser
    };
})();

// Дожидаемся появления шапки в разметке
document.addEventListener("DOMContentLoaded", function () {
    // Заполняем шапку по сохранённому сеансу
    if (window.ClearBeautyAuth) ClearBeautyAuth.updateHeader();
});
