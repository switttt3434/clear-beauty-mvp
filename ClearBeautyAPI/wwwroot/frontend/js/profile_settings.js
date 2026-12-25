// Настраиваем личные параметры внутри страницы профиля
(function () {
    // Храним настройки всех пользователей под общим ключом
    const STORAGE_KEY = "clearBeautyUserSettings";

    // Задаём исходное положение переключателей
    const DEFAULTS = {
        // Группа параметров уведомлений
        notifications: {
            // Почта аккаунта
            email: true,
            // Уведомления о визитах
            bookings: true,
            // Настройка получения предложений
            marketing: false
        },
        // Параметры видимости профиля
        privacy: {
            // Разрешение показывать телефон
            showPhone: false,
            // Видимость анкеты в поиске
            showInSearch: true
        }
    };

    // Определяем владельца настроек
    function userId() {
        // Читаем текущий аккаунт из модуля входа
        const user = window.ClearBeautyAuth?.getCurrentUser();
        // Переводим номер в число
        const id = Number(user?.id);
        // Для гостя и встроенного администратора персональный ключ не создаём
        return user?.role !== "admin" && Number.isInteger(id) && id > 0 ? String(id) : null;
    }

    // Загружаем настройки выбранного аккаунта
    function loadSettings() {
        // Узнаём номер владельца
        const id = userId();
        // Гостю выдаём независимую копию начальных параметров
        if (!id) return structuredClone(DEFAULTS);
        // При ошибке переходим к обработчику catch
        try {
            // Читаем настройки всех аккаунтов на устройстве
            const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
            // При первом входе изменений ещё нет
            const saved = all[id] || {};
            // В каждом разделе дополняем стандартные настройки сохранёнными
            return {
                // Группа параметров уведомлений
                notifications: { ...DEFAULTS.notifications, ...(saved.notifications || {}) },
                // Параметры видимости профиля
                privacy: { ...DEFAULTS.privacy, ...(saved.privacy || {}) }
            };
        // Если браузер вернул повреждённые данные, восстанавливаем начальные значения
        } catch {
            // Копируем настройки, чтобы переключатели не изменяли общий образец
            return structuredClone(DEFAULTS);
        }
    }

    // Записываем новый выбор пользователя
    function saveSettings(next) {
        // Уточняем, чей раздел обновить
        const id = userId();
        // Для гостя пропускаем запись
        if (!id) return;
        // Меняем настройки только текущего пользователя, сохраняя выбор остальных.
        const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
        // Подменяем раздел текущего аккаунта
        all[id] = next;
        // Сохраняем общий объект в браузере
        localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
    }

    // Сворачиваем разделы кроме выбранного
    function closePanels(except) {
        // Проверяем все раскрывающиеся блоки
        document.querySelectorAll(".settings-panel").forEach(panel => {
            // Скрываем соседние панели
            if (panel !== except) panel.hidden = true;
        });
        // Обновляем вид заголовков разделов
        document.querySelectorAll(".settings-row").forEach(row => {
            // Ищем строки, которые перестали быть активными
            if (!except || row.dataset.panel !== except.dataset.panel) {
                // Снимаем выделение заголовка
                row.classList.remove("is-open");
                // Ищем указатель состояния строки
                const arrow = row.querySelector(".settings-row-arrow");
                // Возвращаем стрелку закрытого раздела
                if (arrow) arrow.textContent = "→";
            }
        });
    }

    // Открываем или закрываем настройки по нажатию
    function togglePanel(row) {
        // Читаем имя раздела из data-panel
        const key = row.dataset.panel;
        // Находим панель по имени из нажатой строки
        const panel = document.querySelector(`.settings-panel[data-panel="${key}"]`);
        // Пропускаем строку без содержимого
        if (!panel) return;
        // Скрытую панель нужно открыть, видимую закрыть
        const opening = panel.hidden;
        // При повторном клике закрываем все панели
        closePanels(opening ? panel : null);
        // Выставляем новое состояние видимости
        panel.hidden = !opening;
        // Подсвечиваем открытую строку
        row.classList.toggle("is-open", opening);
        // Берём стрелку выбранного раздела
        const arrow = row.querySelector(".settings-row-arrow");
        // Меняем направление стрелки
        if (arrow) arrow.textContent = opening ? "↓" : "→";
        // При открытии настроек перечитываем сохранённый выбор
        if (opening && (key === "notifications" || key === "privacy")) syncToggles(key);
    }

    // Выставляем переключатели одного раздела
    function syncToggles(section) {
        // Загружаем настройки пользователя
        const settings = loadSettings();
        // Берём только нужную группу параметров
        const values = settings[section] || {};
        // Проходим по переключателям нужного раздела
        document.querySelectorAll(`.settings-panel[data-panel="${section}"] [data-setting]`).forEach(input => {
            // Узнаём имя настройки из разметки
            const key = input.dataset.setting;
            // Отмечаем переключатель для включённой опции
            input.checked = Boolean(values[key]);
        });
    }

    // Подключаем сохранение при изменении переключателей
    function bindToggles(section) {
        // Находим блок с нужной группой настроек
        const panel = document.querySelector(`.settings-panel[data-panel="${section}"]`);
        // Пропускаем отсутствующий раздел
        if (!panel) return;
        // Подключаем все отмеченные в разметке настройки
        panel.querySelectorAll("[data-setting]").forEach(input => {
            // Отслеживаем смену положения переключателя
            input.addEventListener("change", () => {
                // Берём свежие данные перед правкой
                const settings = loadSettings();
                // При необходимости создаём группу параметров
                settings[section] = settings[section] || {};
                // Сохраняем положение именно этого переключателя
                settings[section][input.dataset.setting] = input.checked;
                // Записываем обновлённый набор
                saveSettings(settings);
                // Ищем место для подтверждения сохранения
                const status = panel.querySelector(".settings-status");
                // Проверяем наличие места для подтверждения
                if (status) {
                    // Показываем, что изменение принято
                    status.textContent = "Сохранено";
                    // Убираем оформление предыдущей ошибки
                    status.classList.remove("settings-error");
                }
            });
        });
    }

    // Подключаем форму смены пароля
    function bindPasswordForm() {
        // Получаем форму смены пароля
        const form = document.getElementById("settings-password-form");
        // Без формы пропускаем этот раздел
        if (!form) return;
        // Находим подпись результата смены пароля
        const feedback = form.querySelector(".settings-status");
        // На время запроса потребуется отключить эту кнопку
        const button = form.querySelector('button[type="submit"]');

        // Проверяем пароли при отправке формы
        form.addEventListener("submit", async event => {
            // Отменяем стандартное действие браузера, чтобы обработать событие на странице
            event.preventDefault();
            // Проверяем наличие аккаунта с номером в базе
            if (!userId()) {
                // Просим войти перед сменой пароля
                feedback.textContent = "Войдите в аккаунт, чтобы сменить пароль.";
                // Выделяем предупреждение
                feedback.classList.add("settings-error");
                // Выходим из обработчика
                return;
            }

            // Читаем действующий пароль
            const currentPassword = String(form.currentPassword.value || "");
            // Читаем желаемый пароль
            const newPassword = String(form.newPassword.value || "").trim();
            // Берём повторный ввод для проверки опечаток
            const confirmPassword = String(form.confirmPassword.value || "").trim();

            // Проверяем заполнение обоих паролей
            if (!currentPassword || !newPassword) {
                // Уточняем, каких данных не хватает
                feedback.textContent = "Заполните текущий и новый пароль.";
                // Подсвечиваем подсказку
                feedback.classList.add("settings-error");
                // Выходим из обработчика
                return;
            }
            // Проверяем длину нового пароля
            if (newPassword.length < 4) {
                // Указываем минимальное число символов
                feedback.textContent = "Новый пароль должен быть не короче 4 символов.";
                // Выделяем ошибку длины
                feedback.classList.add("settings-error");
                // Выходим из обработчика
                return;
            }
            // Сравниваем новый пароль с подтверждением
            if (newPassword !== confirmPassword) {
                // Просим повторить ввод при расхождении
                feedback.textContent = "Новый пароль и подтверждение не совпадают.";
                // Отмечаем несовпадение цветом
                feedback.classList.add("settings-error");
                // Выходим из обработчика
                return;
            }

            // Исключаем двойную отправку
            button.disabled = true;
            // Показываем ожидание ответа
            feedback.textContent = "Сохраняем…";
            // Убираем прошлый статус перед запросом
            feedback.classList.remove("settings-error", "settings-success");

            // При ошибке переходим к обработчику catch
            try {
                // Пароль меняем через сервер. В браузере остаются только настройки интерфейса.
                const response = await fetch("/api/auth/change-password", {
                    // Способ обращения к серверу
                    method: "POST",
                    // Указываем, когда браузеру передавать данные сеанса
                    credentials: "include",
                    // Передаём формат данных в заголовках
                    headers: {
                        // Указываем формат JSON
                        "Content-Type": "application/json",
                        // Передаём номер аккаунта для сверки с серверным сеансом
                        "X-Expected-User-Id": userId()
                    },
                    // Собираем содержимое запроса
                    body: JSON.stringify({ currentPassword, newPassword })
                });
                // Разбираем ответ даже при отсутствии текста
                const body = await response.json().catch(() => ({}));
                // Проверяем, действует ли вход на сервере
                if (response.status === 401 || response.status === 403) {
                    // Предлагаем повторный вход
                    throw new Error("Сеанс закончился. Войдите снова.");
                }
                // Обрабатываем прочие отказы
                if (!response.ok) {
                    // Используем пояснение сервера, когда оно есть
                    throw new Error(body.message || "Не удалось сменить пароль.");
                }
                // Очищаем все поля после успешной смены
                form.reset();
                // Подтверждаем сохранение нового пароля
                feedback.textContent = body.message || "Пароль обновлён.";
                // Выделяем успешный результат
                feedback.classList.add("settings-success");
            // Обрабатываем ошибку предыдущей операции
            } catch (error) {
                // Показываем причину неудачи под формой
                feedback.textContent = error.message;
                // Переключаем оформление на ошибку
                feedback.classList.add("settings-error");
            // Выполняем очистку при любом результате запроса
            } finally {
                // Возвращаем доступ к кнопке
                button.disabled = false;
            }
        });
    }

    // Подключаем настройки после загрузки страницы
    document.addEventListener("DOMContentLoaded", () => {
        // Пропускаем страницы без настроек
        if (!document.getElementById("settings")) return;

        // Настраиваем заголовки всех разделов
        document.querySelectorAll(".settings-row").forEach(row => {
            // Следим за нажатием на заголовок раздела
            row.addEventListener("click", event => {
                // Отменяем стандартное действие браузера, чтобы обработать событие на странице
                event.preventDefault();
                // Переключаем соответствующую панель
                togglePanel(row);
            });
        });

        // Подключаем параметры уведомлений
        bindToggles("notifications");
        // Подключаем настройки приватности
        bindToggles("privacy");
        // Включаем обработку смены пароля
        bindPasswordForm();
    });
})();
