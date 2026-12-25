// Загружаем кабинет после появления разметки
document.addEventListener("DOMContentLoaded", async function () {
    // Находим основной блок кабинета
    const root = document.getElementById("master-cabinet");
    // Для работы нужны контейнер, вход и модуль анкет
    if (!root || !window.ClearBeautyAuth || !window.ClearBeautyMasterData) return;

    // Определяем владельца кабинета
    const user = ClearBeautyAuth.getCurrentUser();
    // Проверяем, есть ли действующий вход в браузере
    if (!user) {
        // После входа возвращаем мастера в кабинет
        ClearBeautyAuth.requireAuth("master_cabinet.html");
        // Выходим из обработчика
        return;
    }
    // Отделяем мастера от других ролей
    if (!ClearBeautyAuth.isMaster(user)) {
        // Поясняем, кому доступен кабинет и как вернуться в профиль
        root.innerHTML = `
            <div class="cabinet-guest">
                <h2>Кабинет только для мастеров</h2>
                <p>Зарегистрируйтесь как мастер или войдите в мастер-аккаунт.</p>
                <a class="cabinet-link" href="auth.html?mode=register&next=master_cabinet.html">Регистрация мастера</a>
            </div>`;
        // Выходим из обработчика
        return;
    }

    // Готовим номер аккаунта для запроса анкеты
    const numericUserId = Number(user.id);
    // Отсекаем устаревшие локальные номера
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
        // Подсказываем, как подтвердить аккаунт для работы с базой
        root.innerHTML = `
            <div class="cabinet-guest">
                <h2>Ошибка сессии</h2>
                <p>Выйдите и войдите в аккаунт мастера заново.</p>
                <a class="cabinet-link" href="auth.html?next=master_cabinet.html">Войти заново</a>
            </div>`;
        // Выходим из обработчика
        return;
    }

    // Берём сохранённый профиль или создаём заготовку
    let profile = ClearBeautyMasterData.ensureForUser(user);

    // При ошибке переходим к обработчику catch
    try {
        // Ищем карточку по аккаунту мастера: у карточки и пользователя разные номера.
        const res = await fetch(`/api/masters/by-user/${numericUserId}`);
        // При наличии ответа обновляем местную копию
        if (res.ok) {
            // Получаем опубликованные данные мастера
            const dbMaster = await res.json();
            // Сохраняем объединённую анкету в браузере
            profile = ClearBeautyMasterData.save({
                // Начинаем с полей, уже заполненных на устройстве
                ...profile,
                // Номер записи
                id: dbMaster.id,
                // Номер анкеты в базе данных
                dbId: dbMaster.id,
                // Номер аккаунта владельца
                userId: numericUserId,
                // Имя для показа на странице
                name: dbMaster.name || profile.name,
                // Основное направление работы
                specialization: dbMaster.specialization || "",
                // Телефон для связи
                phone: dbMaster.phone || user.phone || "",
                // Место работы мастера
                salon: dbMaster.district || profile.salon || "",
                // Адрес приёма клиентов
                address: dbMaster.address || "",
                // Рассказ мастера о себе
                description: dbMaster.description || "",
                // Путь к фотографии анкеты
                imageUrl: dbMaster.photoUrl || profile.imageUrl || "",
                // Услуги с ценами и длительностью
                services: Array.isArray(dbMaster.services)
                    // Переводим каждую услугу сервера в формат редактора
                    ? dbMaster.services.map(s => ({
                        // Номер записи
                        id: s.id,
                        // Имя для показа на странице
                        name: s.name,
                        // Продолжительность визита в минутах
                        durationMinutes: s.durationMinutes || 60,
                        // Стоимость услуги в рублях
                        price: s.price || 0
                    }))
                    // При отсутствии серверного списка оставляем прежние услуги
                    : profile.services
            });
        }
    // Обрабатываем ошибку предыдущей операции
    } catch (err) {
        // Записываем причину перехода к анкете браузера
        console.warn("Не удалось загрузить профиль мастера из БД:", err);
    }

    // Создаём рабочие копии услуг для изменения прайса
    let services = (profile.services || []).map(s => ({ ...s }));
    // Приводим все работы к одному виду перед выводом
    let portfolio = (profile.portfolio || []).map(p =>
        // Старые пути к фото дополняем номером для удаления
        typeof p === "string" ? { id: Date.now() + Math.random(), imageUrl: p } : { ...p }
    );
    // Сохраняем ссылку на текущий портрет
    let imageUrl = profile.imageUrl || "";

    // Начинаем с пустой истории визитов
    let bookings = [];
    // До первого ответа показываем загрузку записей
    let bookingsLoading = true;
    // Оставляем место для ошибки получения визитов
    let bookingsError = "";
    // Предотвращаем наложение операций с визитами
    let bookingBusy = false;
    // Храним незавершённые комментарии по номерам визитов
    const completionDrafts = new Map();

    // Проверяем, требует ли визит действий
    function isActiveBooking(b) {
        // Исключаем отменённые и уже завершённые записи
        return b.status !== "cancelled" && b.status !== "completed";
    }

    // Определяем число новых обращений
    function unreadCount() {
        // Считаем только действующие записи без отметки мастера
        return bookings.filter(b => isActiveBooking(b) && !b.masterRead).length;
    }

    // Готовим введённый текст к вставке в HTML
    function escapeHtml(value) {
        // Преобразуем специальные знаки в видимый текст
        return String(value || "")
            // Сначала заменяем амперсанд, чтобы сохранить последующие HTML-коды
            .replace(/&/g, "&amp;")
            // Экранируем начало тега
            .replace(/</g, "&lt;")
            // Экранируем двойные кавычки внутри атрибута
            .replace(/"/g, "&quot;");
    }

    // Готовим дату для карточки клиента
    function formatBookingDate(value) {
        // При ошибке переходим к обработчику catch
        try {
            // Преобразуем дату сервера в объект браузера
            const d = new Date(value);
            // Сохраняем исходную подпись для неизвестного формата
            if (Number.isNaN(d.getTime())) return value || "—";
            // Показываем местное время и русское обозначение даты
            return d.toLocaleString("ru-RU", {
                // Формат числа месяца
                day: "numeric",
                // Формат названия месяца
                month: "long",
                // Формат часов
                hour: "2-digit",
                // Формат минут
                minute: "2-digit"
            });
        // Обрабатываем ошибку форматирования
        } catch {
            // Если исходной даты нет, ставим прочерк
            return value || "—";
        }
    }

    // Собираем раздел записей и счётчик
    function renderBookings() {
        // Считаем новые записи перед выводом
        const unread = unreadCount();
        // Создаём карточку для каждого визита
        const cards = bookings.map(b => {
            // Номер связывает действия с одной записью
            const id = Number(b.id);
            // Проверяем отметку мастера о завершении
            const completed = b.status === "completed";
            // Выделяем отменённые клиентом визиты
            const cancelled = b.status === "cancelled";
            // Уточняем доступность действий для этого визита
            const active = isActiveBooking(b);
            // Восстанавливаем незаконченный комментарий после перерисовки
            const draft = completionDrafts.get(id);
            // Для прошедшего визита выводим подтверждение
            const statusText = completed ? "✓ Визит завершён"
                // У отменённой записи своя подпись
                : cancelled ? "Отменена"
                // Остальные визиты показываем как подтверждённые
                : "Запись подтверждена";
            // По статусу подбираем цвет карточки
            const statusClass = completed ? "completed" : cancelled ? "cancelled" : "confirmed";
            // Выводим услугу и контакты, для активного визита добавляем действия мастера
            return `
                <article class="cabinet-booking ${active && !b.masterRead ? "is-unread" : ""}" data-booking-id="${id}">
                    <div class="cabinet-booking-top">
                        <strong>${escapeHtml(b.clientName || "Клиент")}</strong>
                        <span>${escapeHtml(formatBookingDate(b.bookingDate))}</span>
                    </div>
                    <p>${escapeHtml(b.serviceName || "Услуга")}${b.servicePrice != null ? ` · ${Number(b.servicePrice)} ₽` : ""}</p>
                    <p class="cabinet-booking-phone">${escapeHtml(b.clientPhone || "Телефон не указан")}</p>
                    <span class="appointment-status visit-status-${statusClass}">${statusText}</span>
                    ${completed ? `
                        <div class="visit-comment">
                            <strong>Комментарий для клиента</strong>
                            <p>${escapeHtml(b.masterComment || "Комментарий не оставлен")}</p>
                        </div>` : ""}
                    ${active ? `
                        <div class="cabinet-visit-actions">
                            ${!b.masterRead ? `<button type="button" class="cabinet-add-btn" data-mark-read="${id}">Прочитано</button>` : ""}
                            <label class="cabinet-complete-label">
                                <input type="checkbox" data-complete-toggle="${id}" ${draft ? "checked" : ""}>
                                Визит завершён
                            </label>
                        </div>
                        <form class="cabinet-completion-form" data-complete-form="${id}" ${draft ? "" : "hidden"}>
                            <label>Комментарий для клиента (необязательно)
                                <textarea rows="3" maxlength="2000" placeholder="Например, рекомендации после процедуры">${escapeHtml(draft?.comment || "")}</textarea>
                            </label>
                            <p class="cabinet-completion-hint">Комментарий появится в личном кабинете клиента.</p>
                            <button type="submit" class="cabinet-save">Завершить визит</button>
                        </form>` : ""}
                </article>`;
        // Соединяем подготовленные части в одну строку
        }).join("");

        // Объединяем счётчик, кнопки и карточки с сообщениями загрузки
        return `
            <section class="cabinet-section" id="cabinet-bookings">
                <div class="cabinet-section-head">
                    <h2>Записи клиентов ${unread ? `<span class="cabinet-badge">${unread}</span>` : ""}</h2>
                    <div class="cabinet-head-actions">
                        ${unread ? '<button type="button" class="cabinet-link" id="bookings-mark-all">Отметить все прочитанными</button>' : ""}
                        <button type="button" class="cabinet-link" id="bookings-refresh" ${bookingsLoading || bookingBusy ? "disabled" : ""}>Обновить</button>
                    </div>
                </div>
                ${bookingsError ? '<p class="cabinet-status error" role="alert">' + escapeHtml(bookingsError) + '</p>' : ""}
                ${bookingsLoading && !bookings.length ? '<p class="cabinet-empty">Загрузка записей...</p>'
                    : cards ? '<div class="cabinet-bookings">' + cards + '</div>'
                    : !bookingsError ? '<p class="cabinet-empty">Пока нет записей. Когда клиент запишется на вашу услугу, запись появится здесь.</p>' : ""}
                ${bookingsError.includes("Войдите") ? '<p><a class="cabinet-link" href="auth.html?reauth=1&next=master_cabinet.html">Войти заново</a></p>' : ""}
            </section>`;
    }

    // Используем общую обработку ответов для всех операций с визитами
    async function bookingRequest(url, options = {}) {
        // Здесь обрабатываем ответы сервера для всех действий с записями.
        const res = await fetch(url, { cache: "no-store", credentials: "same-origin", ...options });
        // Проверяем, что сервер разрешает открыть эти записи
        if (res.status === 401 || res.status === 403) {
            // Убираем личные данные прошлого сеанса
            bookings = [];
            // Удаляем связанные с ним черновики
            completionDrafts.clear();
            // Просим заново подтвердить вход мастера
            throw new Error("Войдите заново в свой аккаунт мастера.");
        }
        // Проверяем остальные причины отказа
        if (!res.ok) {
            // Получаем пояснение даже при пустом теле ответа
            const data = await res.json().catch(() => ({}));
            // Передаём сообщение в раздел визитов
            throw new Error(data.message || "Не удалось выполнить запрос. Обновите список записей.");
        }
        // Для ответа 204 пропускаем разбор пустого тела
        return res.status === 204 ? null : await res.json();
    }

    // Обновляем визиты отдельно от редактируемой анкеты
    function updateBookingSection() {
        // Получаем раздел списка визитов
        const section = document.getElementById("cabinet-bookings");
        // Проверяем наличие области записей
        if (section) {
            // Заменяем только разметку визитов
            section.outerHTML = renderBookings();
            // Подключаем действия к новым кнопкам
            bindBookingEvents();
        }
        // Ищем значок новых записей в шапке
        const headerCount = document.getElementById("cabinet-unread-count");
        // Проверяем счётчик в шапке сайта
        if (headerCount) {
            // При отсутствии новых визитов прячем значок
            headerCount.hidden = !unreadCount();
            // Показываем текущее количество новых заявок
            headerCount.textContent = unreadCount();
        }
        // Находим ссылку на записи в меню
        const link = document.getElementById("cabinet-bookings-link");
        // Обновляем подпись ссылки кабинета
        if (link) link.textContent = unreadCount() ? `Записи (${unreadCount()})` : "Записи";
    }

    // Загружаем список визитов мастера
    async function loadBookings() {
        // Пропускаем загрузку во время изменений
        if (bookingBusy) return;
        // Занимаем очередь запросов к визитам
        bookingBusy = true;
        // Включаем сообщение ожидания
        bookingsLoading = true;
        // Убираем прошлую ошибку
        bookingsError = "";
        // Показываем ход запроса
        updateBookingSection();
        // При ошибке переходим к обработчику catch
        try {
            // Запрашиваем визиты по номеру аккаунта мастера
            const data = await bookingRequest(`/api/bookings/master/${numericUserId}`);
            // Проверяем, что сервер прислал массив
            bookings = Array.isArray(data) ? data : [];
            // Проверяем, к каким визитам остались черновики
            for (const id of completionDrafts.keys()) {
                // Удаляем черновики исчезнувших или закрытых записей
                if (!bookings.some(b => b.id === id && isActiveBooking(b))) completionDrafts.delete(id);
            }
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Запоминаем причину сбоя обновления
            bookingsError = err.message || "Не удалось загрузить записи.";
        // Выполняем очистку при любом результате запроса
        } finally {
            // Разрешаем следующие действия
            bookingBusy = false;
            // Снимаем индикатор загрузки
            bookingsLoading = false;
            // Показываем записи или сообщение о сбое
            updateBookingSection();
            // Синхронизируем счётчик в шапке
            ClearBeautyAuth.updateHeader();
        }
    }

    // Меняем статус визита и обновляем интерфейс после подтверждения
    async function mutateBooking(url, options, onSuccess) {
        // Во время другого запроса пропускаем изменение
        if (bookingBusy) return;
        // Блокируем параллельные операции
        bookingBusy = true;
        // Убираем прошлое сообщение об ошибке
        bookingsError = "";
        // Ограничиваем блокировку областью визитов
        const section = document.getElementById("cabinet-bookings");
        // На время изменения отключаем кнопки и поля списка
        section?.querySelectorAll("button, input, textarea").forEach(el => el.disabled = true);
        // При ошибке переходим к обработчику catch
        try {
            // Ждём ответ сервера на выбранное действие
            const result = await bookingRequest(url, options);
            // Передаём подтверждённые данные обработчику кнопки
            onSuccess(result);
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Сохраняем объяснение отказа для вывода
            bookingsError = err.message || "Не удалось сохранить изменения.";
        // Выполняем очистку при любом результате запроса
        } finally {
            // Освобождаем кнопки для следующего действия
            bookingBusy = false;
            // Перестраиваем список с новыми отметками
            updateBookingSection();
            // Актуализируем число непрочитанных записей в меню
            ClearBeautyAuth.updateHeader();
        }
    }

    // Подключаем действия после создания карточек визитов
    function bindBookingEvents() {
        // Находим новую разметку после обновления визитов
        const section = document.getElementById("cabinet-bookings");
        // Без списка кнопки искать негде
        if (!section) return;
        // По кнопке перечитываем записи с сервера
        section.querySelector("#bookings-refresh")?.addEventListener("click", loadBookings);

        // Подключаем массовое прочтение визитов
        section.querySelector("#bookings-mark-all")?.addEventListener("click", () => {
            // Просим отметить прочитанными все записи мастера
            mutateBooking("/api/bookings/master/read-all", { method: "PATCH" }, () => {
                // Меняем флаг у всех действующих визитов в памяти
                bookings = bookings.map(b => isActiveBooking(b) ? { ...b, masterRead: true } : b);
            });
        });
        // Находим индивидуальные кнопки прочтения
        section.querySelectorAll("[data-mark-read]").forEach(button => {
            // Подключаем отметку прочтения конкретного визита
            button.addEventListener("click", () => {
                // Определяем номер по кнопке прочтения
                const id = Number(button.dataset.markRead);
                // Сообщаем серверу о прочтении выбранной записи
                mutateBooking(`/api/bookings/${id}/read`, { method: "PATCH" }, () => {
                    // Обновляем только строку с совпавшим номером
                    bookings = bookings.map(b => b.id === id ? { ...b, masterRead: true } : b);
                });
            });
        });
        // Собираем переключатели завершения визитов
        section.querySelectorAll("[data-complete-toggle]").forEach(checkbox => {
            // Отслеживаем намерение завершить визит
            checkbox.addEventListener("change", () => {
                // Читаем номер рядом с отметкой завершения
                const id = Number(checkbox.dataset.completeToggle);
                // Находим редактор именно этой записи
                const form = section.querySelector(`[data-complete-form="${id}"]`);
                // При установке галочки открываем редактор итога
                if (checkbox.checked) {
                    // Запоминаем комментарий при открытии редактора
                    completionDrafts.set(id, { comment: form.querySelector("textarea").value });
                    // Показываем поле для комментария
                    form.hidden = false;
                    // Переносим курсор в поле комментария
                    form.querySelector("textarea").focus();
                // При снятии отметки отменяем подготовку к завершению
                } else {
                    // При отмене убираем черновик этого визита
                    completionDrafts.delete(id);
                    // Сворачиваем редактор комментария
                    form.hidden = true;
                }
            });
        });
        // Настраиваем каждую форму завершения отдельно
        section.querySelectorAll("[data-complete-form]").forEach(form => {
            // Привязываем форму к номеру визита
            const id = Number(form.dataset.completeForm);
            // Получаем поле для заметки клиенту
            const input = form.querySelector("textarea");
            // Запоминаем ввод до возможного обновления списка
            input.addEventListener("input", () => completionDrafts.set(id, { comment: input.value }));
            // Каждая форма относится к одному визиту, поэтому изменения отправляем для конкретной записи.
            form.addEventListener("submit", e => {
                // Отменяем стандартное действие браузера, чтобы обработать событие на странице
                e.preventDefault();
                // Продолжаем только для открытой формы с черновиком
                if (!completionDrafts.has(id)) return;
                // Отправляем итог визита вместе с комментарием
                mutateBooking(`/api/bookings/${id}/complete`, {
                    // Способ обращения к серверу
                    method: "PATCH",
                    // Передаём формат данных в заголовках
                    headers: { "Content-Type": "application/json" },
                    // Собираем содержимое запроса
                    body: JSON.stringify({ comment: input.value.trim() })
                // Обрабатываем подтверждение мастеру от сервера
                }, result => {
                    // Подменяем сведения только о завершённом визите
                    bookings = bookings.map(b => b.id === id ? result : b);
                    // Удаляем уже опубликованный черновик
                    completionDrafts.delete(id);
                });
            });
        });
        // Блокируем новые элементы, если запрос ещё выполняется
        if (bookingBusy) section.querySelectorAll("button, input, textarea").forEach(el => el.disabled = true);
    }

    // Готовим прайс-лист для кабинета
    function renderServices() {
        // Отдельно обрабатываем пустой набор услуг
        if (!services.length) {
            // Подсказываем, как добавить первую услугу
            return '<p style="color:#888;font-size:13px;margin:0 0 8px;">Пока нет услуг — добавьте первую.</p>';
        }
        // Показываем цену и длительность, а номер позиции привязываем к удалению
        return services.map((s, index) => `
            <div class="cabinet-service-row">
                <span>${escapeHtml(s.name)}</span>
                <span>${Number(s.durationMinutes) || 0} мин</span>
                <span>${Number(s.price) || 0} ₽</span>
                <button type="button" class="cabinet-remove" data-remove-service="${index}">Удалить</button>
            </div>
        `).join("");
    }

    // Подготавливаем галерею примеров работ
    function renderPortfolio() {
        // Проверяем, добавлены ли снимки
        if (!portfolio.length) {
            // Предлагаем заполнить пустую галерею
            return '<p style="grid-column:1/-1;color:#888;font-size:13px;margin:0;">Добавьте фото работ для портфолио.</p>';
        }
        // Для каждого фото создаём миниатюру с кнопкой удаления
        return portfolio.map((item, index) => `
            <div class="cabinet-portfolio-item">
                <img src="${escapeHtml(item.imageUrl)}" alt="Работа">
                <button type="button" data-remove-portfolio="${index}" title="Удалить">×</button>
            </div>
        `).join("");
    }

    // Сообщаем мастеру результат последнего действия
    function setStatus(message, isError) {
        // Находим место для сообщений кабинета
        const el = document.getElementById("cabinet-status");
        // Пропускаем отсутствующую область подсказки
        if (!el) return;
        // Выводим сообщение или очищаем его
        el.textContent = message || "";
        // Ошибки выделяем другим цветом
        el.classList.toggle("error", !!isError);
    }

    // Читаем текущие изменения из кабинета
    function collectProfile() {
        // Собираем анкету перед передачей серверу
        return {
            // Сохраняем сведения, для которых в форме нет редактора
            ...profile,
            // Номер аккаунта владельца
            userId: numericUserId,
            // Номер записи
            id: profile.dbId || profile.id || ClearBeautyMasterData.localId(numericUserId),
            // Имя для показа на странице
            name: document.getElementById("cabinet-name").value.trim() || profile.name,
            // Основное направление работы
            specialization: document.getElementById("cabinet-spec").value.trim(),
            // Рассказ мастера о себе
            description: document.getElementById("cabinet-desc").value.trim(),
            // Опыт работы для публичного профиля
            experience: document.getElementById("cabinet-exp").value.trim(),
            // Адрес приёма клиентов
            address: document.getElementById("cabinet-address").value.trim(),
            // Место работы мастера
            salon: document.getElementById("cabinet-salon").value.trim(),
            // Путь к фотографии анкеты
            imageUrl,
            // Услуги с ценами и длительностью
            services: services.map(s => ({ ...s })),
            // Фотографии выполненных работ
            portfolio: portfolio.map(p => ({ ...p }))
        };
    }

    // Передаём анкету и услуги в базу
    async function syncMasterToApi(draft) {
        // Готовим поля, которые принимает обработчик мастеров
        const payload = {
            // Номер аккаунта владельца
            userId: numericUserId,
            // Имя для показа на странице
            name: draft.name || "",
            // Основное направление работы
            specialization: draft.specialization || "",
            // Телефон для связи
            phone: user.phone || draft.phone || "",
            // Район для поиска на карте
            district: draft.salon || draft.district || "",
            // Адрес приёма клиентов
            address: draft.address || "",
            // Рассказ мастера о себе
            description: draft.description || "",
            // Ссылка на фотографию мастера
            photoUrl: draft.imageUrl || "",
            // Услуги с ценами и длительностью
            services: (draft.services || []).map(s => ({
                // Номер записи
                id: Number.isInteger(Number(s.id)) && Number(s.id) < 2147483647 ? Number(s.id) : null,
                // Имя для показа на странице
                name: s.name,
                // Продолжительность визита в минутах
                durationMinutes: Number(s.durationMinutes) || 60,
                // Стоимость услуги в рублях
                price: Number(s.price) || 0
            }))
        };

        // Просим создать или обновить карточку этого аккаунта
        const res = await fetch("/api/masters/sync", {
            // Способ обращения к серверу
            method: "POST",
            // Передаём формат данных в заголовках
            headers: { "Content-Type": "application/json" },
            // Собираем содержимое запроса
            body: JSON.stringify(payload)
        });

        // Проверяем результат сохранения профиля
        if (!res.ok) {
            // Читаем подробности, если они пришли в формате JSON
            const errData = await res.json().catch(() => ({}));
            // Отличаем потерю входа от ошибки сохранения
            throw new Error(res.status === 401 || res.status === 403 ? "Войдите заново в аккаунт мастера." : errData.message || `HTTP ${res.status}`);
        }

        // Получаем карточку с номерами, присвоенными базой
        const savedMaster = await res.json();

        // Проверяем наличие обновлённого прайса
        if (Array.isArray(savedMaster.services)) {
            // Сохраняем серверные номера услуг для будущих записей
            services = savedMaster.services.map(s => ({
                // Номер записи
                id: s.id,
                // Имя для показа на странице
                name: s.name,
                // Продолжительность визита в минутах
                durationMinutes: s.durationMinutes || 60,
                // Стоимость услуги в рублях
                price: s.price || 0
            }));
        }

        // Обновляем локальную копию после ответа базы
        profile = ClearBeautyMasterData.save({
            // Берём данные отправленной анкеты
            ...draft,
            // Номер записи
            id: savedMaster.id,
            // Номер анкеты в базе данных
            dbId: savedMaster.id,
            // Услуги с ценами и длительностью
            services
        });

        // Возвращаем сохранённую версию для перехода к карточке
        return savedMaster;
    }

    // Перестраиваем содержимое кабинета
    function render() {
        // Подсчитываем записи для подписи в меню
        const unread = unreadCount();
        // Показываем профиль, визиты, прайс и галерею с редакторами
        root.innerHTML = `
            <div class="cabinet-head">
                <div>
                    <h1>Кабинет мастера <span class="cabinet-badge" id="cabinet-unread-count" ${unread ? "" : "hidden"}>${unread}</span></h1>
                    <p>Заполните профиль — эти данные увидят клиенты на странице мастера.</p>
                </div>
                <div class="cabinet-head-actions">
                    <a class="cabinet-link" id="cabinet-bookings-link" href="#cabinet-bookings">Записи${unread ? ` (${unread})` : ""}</a>
                    <a class="cabinet-link" href="master_profile.html" id="cabinet-preview">Публичный профиль</a>
                    <button type="button" class="cabinet-save" id="cabinet-save">Сохранить</button>
                </div>
            </div>
            <p class="cabinet-status" id="cabinet-status"></p>

            ${renderBookings()}

            <section class="cabinet-section">
                <h2>О себе</h2>
                <div class="cabinet-grid">
                    <div class="cabinet-photo-box">
                        <img class="cabinet-photo-preview" id="cabinet-photo" src="${escapeHtml(imageUrl || "images/masters/master-01.jpg")}" alt="Фото">
                        <input class="cabinet-file" type="file" id="cabinet-photo-input" accept="image/*">
                    </div>
                    <div class="cabinet-fields">
                        <label>Имя для клиентов
                            <input type="text" id="cabinet-name" value="${escapeHtml(profile.name || "")}" placeholder="Анна Смирнова">
                        </label>
                        <label>Специализация
                            <input type="text" id="cabinet-spec" value="${escapeHtml(profile.specialization || "")}" placeholder="Мастер маникюра">
                        </label>
                        <label>Описание
                            <textarea id="cabinet-desc" placeholder="Расскажите о себе и подходе к работе">${escapeHtml(profile.description || "")}</textarea>
                        </label>
                        <label>Опыт работы
                            <input type="text" id="cabinet-exp" value="${escapeHtml(profile.experience || "")}" placeholder="5 лет">
                        </label>
                    </div>
                </div>
            </section>

            <section class="cabinet-section">
                <h2>Место работы</h2>
                <div class="cabinet-fields">
                    <label>Адрес
                        <input type="text" id="cabinet-address" value="${escapeHtml(profile.address || "")}" placeholder="ул. Тверская, 12">
                    </label>
                    <label>Название салона (необязательно)
                        <input type="text" id="cabinet-salon" value="${escapeHtml(profile.salon || "")}" placeholder="Nail Lab">
                    </label>
                </div>
            </section>

            <section class="cabinet-section">
                <h2>Услуги, время и цены</h2>
                <div class="cabinet-services" id="cabinet-services">${renderServices()}</div>
                <div class="cabinet-inline">
                    <label>Услуга
                        <input type="text" id="service-name" placeholder="Маникюр с покрытием">
                    </label>
                    <label>Минуты
                        <input type="number" id="service-duration" min="5" step="5" value="60">
                    </label>
                    <label>Цена, ₽
                        <input type="number" id="service-price" min="0" step="50" value="1500">
                    </label>
                    <button type="button" class="cabinet-add-btn" id="service-add">Добавить</button>
                </div>
            </section>

            <section class="cabinet-section">
                <h2>Фото работ</h2>
                <div class="cabinet-portfolio" id="cabinet-portfolio">${renderPortfolio()}</div>
                <input class="cabinet-file" type="file" id="portfolio-input" accept="image/*" multiple>
            </section>
        `;

        // После замены содержимого кабинета заново подключаем кнопки и поля.
        bindEvents();
        // Отдельно подключаем действия с визитами
        bindBookingEvents();
    }

    // Настраиваем кнопки редактора и загрузку фотографий
    function bindEvents() {
        // Открываем предпросмотр по кнопке анкеты
        document.getElementById("cabinet-preview").addEventListener("click", async function (e) {
            // Отменяем стандартное действие браузера, чтобы обработать событие на странице
            e.preventDefault();
            // При ошибке переходим к обработчику catch
            try {
                // Перед просмотром сохраняем форму, чтобы открыть актуальную карточку по номеру из базы.
                const saved = await syncMasterToApi(collectProfile());
                // Запоминаем мастера для страницы просмотра
                localStorage.setItem("selectedMasterId", String(saved.id));
                // Открываем подтверждённую карточку по ссылке
                location.href = `master_profile.html?id=${encodeURIComponent(saved.id)}`;
            // Обрабатываем ошибку предыдущей операции
            } catch (err) {
                // При отказе остаёмся в кабинете и объясняем причину
                setStatus(err.message || "Сначала сохраните профиль", true);
            }
        });

        // Подключаем явное сохранение профиля
        document.getElementById("cabinet-save").addEventListener("click", async function () {
            // Сохраняем ссылку на нажатую кнопку
            const btn = this;
            // Блокируем повторное сохранение
            btn.disabled = true;
            // При ошибке переходим к обработчику catch
            try {
                // Ждём передачи всех полей профиля
                await syncMasterToApi(collectProfile());
                // Показываем версию анкеты после ответа
                render();
                // Подтверждаем сохранение профиля и услуг
                setStatus("Профиль и услуги сохранены в БД");
            // Обрабатываем ошибку предыдущей операции
            } catch (err) {
                // Выводим причину неудачи под формой
                setStatus(err.message || "Не удалось сохранить в БД", true);
            // Выполняем очистку при любом результате запроса
            } finally {
                // Возвращаем доступ к кнопке
                btn.disabled = false;
            }
        });

        // Следим за выбором портрета мастера
        document.getElementById("cabinet-photo-input").addEventListener("change", async function (e) {
            // Берём выбранный файл портрета
            const file = e.target.files && e.target.files[0];
            // Пропускаем отмену выбора
            if (!file) return;
            // При ошибке переходим к обработчику catch
            try {
                // Уменьшаем фотографию перед добавлением в анкету
                imageUrl = await ClearBeautyMasterData.readImageFile(file, 900);
                // Сразу показываем подготовленный снимок в кабинете
                document.getElementById("cabinet-photo").src = imageUrl;
                // Напоминаем, что смену фото нужно сохранить
                setStatus("Фото обновлено — нажмите «Сохранить»");
            // Обрабатываем ошибку предыдущей операции
            } catch (err) {
                // Показываем ошибку чтения снимка
                setStatus(err.message || "Ошибка загрузки фото", true);
            }
        });

        // Подключаем добавление услуги к прайсу
        document.getElementById("service-add").addEventListener("click", function () {
            // Читаем название без крайних пробелов
            const name = document.getElementById("service-name").value.trim();
            // Получаем длительность в минутах
            const durationMinutes = parseInt(document.getElementById("service-duration").value, 10);
            // Берём стоимость в целых рублях
            const price = parseInt(document.getElementById("service-price").value, 10);
            // Проверяем название перед добавлением услуги
            if (!name) {
                // Подсказываем, какое поле заполнить
                setStatus("Укажите название услуги", true);
                // Выходим из обработчика
                return;
            }
            // Создаём строку прайса, номер ей присвоит сервер
            services.push({
                // Номер записи
                id: null,
                // Имя для показа на странице
                name,
                // Продолжительность визита в минутах
                durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : 60,
                // Стоимость услуги в рублях
                price: Number.isFinite(price) ? price : 0
            });
            // Освобождаем поле для следующей услуги
            document.getElementById("service-name").value = "";
            // Показываем дополненный прайс
            render();
            // Объясняем, что пока услуга добавлена в редакторе
            setStatus("Услуга добавлена — нажмите «Сохранить»");
        });

        // Находим кнопки напротив каждой строки прайса
        root.querySelectorAll("[data-remove-service]").forEach(btn => {
            // Подключаем удаление каждой услуги
            btn.addEventListener("click", function () {
                // Узнаём её позицию по кнопке
                const index = parseInt(btn.getAttribute("data-remove-service"), 10);
                // Вырезаем одну строку прайса
                services.splice(index, 1);
                // Обновляем нумерацию после удаления
                render();
            });
        });

        // Обрабатываем выбор нескольких работ для портфолио
        document.getElementById("portfolio-input").addEventListener("change", async function (e) {
            // Берём сразу все выбранные примеры работ
            const files = Array.from(e.target.files || []);
            // Если выбор отменили, оставляем галерею без изменений
            if (!files.length) return;
            // При ошибке переходим к обработчику catch
            try {
                // Обрабатываем снимки по одному
                for (const file of files) {
                    // Подготавливаем уменьшенную копию работы
                    const dataUrl = await ClearBeautyMasterData.readImageFile(file, 1000);
                    // Назначаем снимку локальный номер и сохраняем путь
                    portfolio.push({ id: Date.now() + Math.random(), imageUrl: dataUrl });
                }
                // Перестраиваем галерею с новыми работами
                render();
                // Напоминаем, как подтвердить изменения портфолио
                setStatus("Фото работ добавлены — нажмите «Сохранить»");
            // Обрабатываем ошибку предыдущей операции
            } catch (err) {
                // Показываем причину ошибки обработки фото
                setStatus(err.message || "Ошибка загрузки работ", true);
            }
        });

        // Подключаем кнопки на миниатюрах работ
        root.querySelectorAll("[data-remove-portfolio]").forEach(btn => {
            // Подключаем удаление фотографии работы
            btn.addEventListener("click", function () {
                // Находим положение снимка в галерее
                const index = parseInt(btn.getAttribute("data-remove-portfolio"), 10);
                // Убираем только выбранное фото
                portfolio.splice(index, 1);
                // Обновляем оставшиеся миниатюры
                render();
            });
        });


    }

    // Первый раз показываем кабинет с данными анкеты
    render();
    // Проверяем новые записи после возвращения в окно
    window.addEventListener("focus", loadBookings);
    // Загружаем визиты сразу после открытия кабинета
    await loadBookings();
});
