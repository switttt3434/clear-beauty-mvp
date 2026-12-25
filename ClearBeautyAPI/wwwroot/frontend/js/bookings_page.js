// Подготавливаем текст для вставки в карточку записи
function escapeHtmlBookingsPage(value) {
    // Заменяем служебные символы HTML, чтобы текст отображался буквально
    return String(value ?? "")
        // Сначала заменяем амперсанд, чтобы сохранить последующие HTML-коды
        .replace(/&/g, "&amp;")
        // Экранируем начало тега
        .replace(/</g, "&lt;")
        // Показываем закрывающую угловую скобку как текст
        .replace(/>/g, "&gt;")
        // Экранируем двойные кавычки внутри атрибута
        .replace(/"/g, "&quot;")
        // Экранируем одинарные кавычки
        .replace(/'/g, "&#39;");
}

// Подбираем подпись и оформление по статусу визита
function getStatusMeta(statusRaw) {
    // Убираем различия в регистре статуса
    const s = String(statusRaw ?? "").toLowerCase();
    // Завершённый визит отмечаем галочкой
    if (s === "completed") return { key: "completed", text: "✓ Визит завершён" };
    // Подтверждённую запись показываем как действующую
    if (s === "confirmed") return { key: "confirmed", text: "Запись подтверждена" };
    // Для отмены используем отдельную подпись
    if (s === "cancelled") return { key: "cancelled", text: "Отменена" };
    // Неизвестный статус отображаем как подтверждённую запись
    return { key: "confirmed", text: "Запись подтверждена" };
}

// Определяем, показывать ли ссылку на отзыв
function canLeaveReview(booking) {
    // Приводим статус визита к нижнему регистру
    const status = String(booking.status ?? booking.Status ?? "").toLowerCase();
    // За отменённый визит отзыв недоступен
    if (status === "cancelled") return false;
    // После завершения разрешаем отзыв сразу
    if (status === "completed") return true;

    // Берём время начала визита
    const rawDate = booking.bookingDate ?? booking.BookingDate ?? booking.date;
    // Без даты нельзя проверить, состоялся ли визит
    if (!rawDate) return false;
    // Переводим дату в миллисекунды для сравнения
    const ts = new Date(rawDate).getTime();
    // При ошибочной дате скрываем ссылку
    if (Number.isNaN(ts)) return false;

    // Разрешаем отзыв только после прошедшего визита (через 1 час после начала)
    return ts + 60 * 60 * 1000 <= Date.now();
}

// Подбираем время для подписи визита
function formatBookingTime(booking, date, valid) {
    // Ищем отдельно переданное время
    const explicitTime = booking.time ?? booking.Time ?? booking.slotTime ?? booking.SlotTime;
    // Используем готовое значение в первую очередь
    if (explicitTime) return String(explicitTime).slice(0, 5);
    // Пропускаем время при повреждённой дате
    if (!valid) return "";
    // Выводим местные часы и минуты
    return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

// Запускаем страницу записей после загрузки разметки
document.addEventListener("DOMContentLoaded", async function () {
    // Находим приглашение для посетителя без входа
    const guestBox = document.getElementById("bookings-guest");
    // Получаем раздел личных записей
    const contentBox = document.getElementById("bookings-content");
    // Здесь разместим карточки визитов
    const listEl = document.getElementById("bookings-list");
    // Здесь находятся кнопки выбора статуса
    const filtersEl = document.getElementById("bookings-filters");
    // Проверяем наличие блоков гостя, клиента и списка
    if (!guestBox || !contentBox || !listEl) return;

    // Ищем вошедшего пользователя
    const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
    // Преобразуем номер клиента для запроса
    const numericUserId = Number(user?.id);
    // Проверяем, есть ли действительный номер в базе
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
        // Показываем гостю предложение войти
        guestBox.hidden = false;
        // Прячем личные визиты
        contentBox.hidden = true;
        // Выходим из обработчика
        return;
    }

    // Убираем гостевой блок для клиента
    guestBox.hidden = true;
    // Открываем раздел записей
    contentBox.hidden = false;
    // Здесь держим полный ответ для переключения фильтров
    let allBookings = [];
    // При первом открытии показываем все статусы
    let activeFilter = "all";

    // Перестраиваем список при смене фильтра или статуса
    function render() {
        // Оставляем час после начала, пока визит может ещё идти
        const now = Date.now() - 60 * 60 * 1000;
        // Отбираем визиты для активной вкладки
        const filtered = allBookings.filter(b => {
            // Получаем единое обозначение статуса
            const status = getStatusMeta(b.status).key;
            // Для отменённых и завершённых проверяем точное совпадение
            if (activeFilter === "cancelled" || activeFilter === "completed")
                // Оставляем визиты с выбранным статусом
                return status === activeFilter;
            // Для предстоящих дополнительно смотрим на время
            if (activeFilter === "upcoming") {
                // Исключаем отменённые и завершённые визиты
                return status !== "cancelled" && status !== "completed"
                    // Учитываем часовой запас после начала
                    && new Date(b.bookingDate).getTime() >= now;
            }
            // В режиме «Все» пропускаем каждую запись
            return true;
        });
        // Сверяем каждую кнопку с текущим фильтром
        filtersEl?.querySelectorAll("[data-filter]").forEach(btn => {
            // Обновляем состояние кнопок для экранного доступа
            btn.setAttribute("aria-pressed", String(btn.dataset.filter === activeFilter));
        });

        // Проверяем результат фильтрации
        if (!filtered.length) {
            // Показываем подсказку при пустой выборке
            listEl.innerHTML = '<p class="bookings-empty">Записей в этой категории пока нет. <a href="index.html" class="text-link">Выбрать мастера →</a></p>';
            // Выходим из обработчика
            return;
        }
        // Строим по одной карточке на каждый визит
        listEl.innerHTML = filtered.map(b => {
            // Учитываем оба написания даты из API
            const rawDate = b.bookingDate ?? b.BookingDate ?? b.date;
            // Разбираем момент начала визита
            const date = new Date(rawDate);
            // Проверяем наличие и правильность даты
            const valid = !!rawDate && !Number.isNaN(date.getTime());
            // Готовим месяц для значка
            const month = valid ? date.toLocaleDateString("ru-RU", { month: "short" }).toUpperCase().replace(".", "") : "—";
            // Берём день месяца
            const day = valid ? date.getDate() : "—";
            // Форматируем дату для русскоязычной страницы
            const dateStr = valid ? date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : "";
            // Подбираем время из записи или даты
            const timeStr = formatBookingTime(b, date, valid);
            // Соединяем только заполненные части
            const dateTime = [dateStr, timeStr].filter(Boolean).join(" · ");
            // Получаем подпись и цвет статуса
            const status = getStatusMeta(b.status);
            // Запоминаем номер для кнопок карточки
            const id = Number(b.id);
            // Собираем ссылку на отзывы конкретного мастера
            const reviewHref = b.masterId ? `master_profile.html?id=${encodeURIComponent(b.masterId)}#reviews` : "";
            // При отсутствии названия показываем номер услуги
            const name = b.serviceName || `Услуга #${b.serviceId}`;
            // Учитываем отличие нулевой цены от неизвестной
            const price = b.servicePrice != null ? ` · ${b.servicePrice} ₽` : "";
            // Проверяем наличие пояснения мастера
            const details = !!b.masterComment;
            // Показываем информацию о визите и доступные для его статуса действия
            return `
                <article class="appointment-card booking-history-card" data-booking-id="${id}">
                    <div class="appointment-date"><span>${escapeHtmlBookingsPage(month)}</span><strong>${day}</strong></div>
                    <div class="appointment-info">
                        <h4>${escapeHtmlBookingsPage(name)}</h4>
                        <p>${escapeHtmlBookingsPage(b.masterName || "Мастер")}${b.salonName ? " · " + escapeHtmlBookingsPage(b.salonName) : ""}${escapeHtmlBookingsPage(price)}</p>
                        <p>${escapeHtmlBookingsPage(dateTime)}</p>
                        <span class="appointment-status visit-status-${status.key}">${status.text}</span>
                        ${status.key === "completed" && details ? `
                            <div class="visit-comment">
                                <strong>Комментарий от мастера</strong>
                                <p>${escapeHtmlBookingsPage(b.masterComment)}</p>
                            </div>` : ""}
                        <div class="booking-history-actions">
                            ${reviewHref && canLeaveReview(b)
                                ? `<a class="appointment-review-btn" href="${escapeHtmlBookingsPage(reviewHref)}">Оставить отзыв</a>` : ""}
                            <button type="button" class="appointment-more" data-details="${id}">Подробнее</button>
                            ${status.key !== "cancelled" && status.key !== "completed"
                                ? `<button type="button" class="appointment-cancel" data-cancel="${id}">Отменить</button>`
                                : ""}
                        </div>
                    </div>
                </article>`;
        // Соединяем подготовленные части в одну строку
        }).join("");

        // Подключаем просмотр деталей на новых карточках
        listEl.querySelectorAll("[data-details]").forEach(btn => btn.addEventListener("click", () => {
            // По номеру на кнопке находим полную запись
            const b = allBookings.find(item => item.id === Number(btn.dataset.details));
            // Пропускаем удалённую запись
            if (!b) return;
            // Показываем услугу, мастера, телефон и статус
            alert(`Запись №${b.id}\nУслуга: ${b.serviceName || "Услуга"}\nМастер: ${b.masterName || "Мастер"}\nТелефон: ${b.clientPhone || "не указан"}\nСтатус: ${getStatusMeta(b.status).text}`
                // Для завершённого визита дописываем комментарий мастера
                + (b.status === "completed" && b.masterComment ? "\nКомментарий от мастера: " + b.masterComment : ""));
        }));

        // Разрешаем отмену через кнопки действующих записей
        listEl.querySelectorAll("[data-cancel]").forEach(btn => btn.addEventListener("click", async () => {
            // Читаем номер записи с кнопки отмены
            const id = Number(btn.dataset.cancel);
            // Останавливаемся, если клиент передумал
            if (!confirm("Отменить эту запись?")) return;
            // Исключаем повторную отмену до ответа
            btn.disabled = true;
            // При ошибке переходим к обработчику catch
            try {
                // Отправляем на сервер номер записи, которую клиент хочет отменить.
                const res = await fetch(`/api/bookings/${id}/cancel`, { method: "PATCH", credentials: "same-origin" });
                // Разбираем отказ сервера
                if (!res.ok) {
                    // Проверяем, сохранился ли доступ к аккаунту
                    if (res.status === 401 || res.status === 403) {
                        // Предлагаем повторить вход
                        showLogin();
                        // Выходим из обработчика
                        return;
                    }
                    // Пробуем получить объяснение отказа
                    const err = await res.json().catch(() => ({}));
                    // Показываем причину, если она доступна
                    alert(err.message || "Не удалось отменить запись.");
                    // Сверяем список с сервером после отказа
                    await loadBookings();
                    // Выходим из обработчика
                    return;
                }
                // Читаем новое состояние визита
                const updated = await res.json();
                // Заменяем только изменённую запись в памяти
                allBookings = allBookings.map(b => b.id === id ? updated : b);
                // Сразу обновляем карточки и фильтры
                render();
            // Обрабатываем ошибку предыдущей операции
            } catch (err) {
                // Сообщаем о сбое связи при отмене
                alert("Не удалось отменить запись. Попробуйте ещё раз.");
                // Разрешаем повторить попытку
                btn.disabled = false;
            }
        }));
    }

    // Показываем приглашение войти после завершения сеанса
    function showLogin() {
        // Удаляем список предыдущего аккаунта из памяти страницы
        allBookings = [];
        // Заменяем карточки ссылкой входа
        listEl.innerHTML = '<p class="bookings-empty">Сессия закончилась. <a class="text-link" href="auth.html?reauth=1&next=bookings_beauty.html">Войдите заново →</a></p>';
    }

    // Обновляем историю клиента с сервера
    async function loadBookings() {
        // При ошибке переходим к обработчику catch
        try {
            // Загружаем записи клиента заново и показываем сначала самые поздние по дате.
            const res = await fetch(`/api/bookings/user/${numericUserId}`, { cache: "no-store", credentials: "same-origin" });
            // При отказе в доступе возвращаемся к экрану входа
            if (res.status === 401 || res.status === 403) return showLogin();
            // Обрабатываем остальные коды ошибки
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            // Разбираем полученные визиты
            const payload = await res.json();
            // Сортируем по убыванию даты, начиная с самых поздних
            allBookings = (Array.isArray(payload) ? payload : []).slice()
                // Располагаем записи по времени визита
                .sort((a, b) => new Date(b.bookingDate) - new Date(a.bookingDate));
            // Применяем текущий фильтр к загруженным записям
            render();
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Пишем диагностику для разработчика
            console.error("Ошибка загрузки записей:", err);
            // Сообщаем о недоступности записей
            listEl.innerHTML = '<p class="bookings-empty">Не удалось загрузить записи. <button type="button" class="appointment-more" id="retry-bookings">Повторить</button></p>';
            // Подключаем повторную загрузку после ошибки связи
            document.getElementById("retry-bookings")?.addEventListener("click", loadBookings);
        }
    }

    // Обрабатываем все вкладки с фильтрами визитов
    filtersEl?.querySelectorAll("[data-filter]").forEach(btn => btn.addEventListener("click", () => {
        // Читаем фильтр нажатой кнопки
        activeFilter = btn.dataset.filter || "all";
        // Обновляем список без повторного запроса
        render();
    }));
    // При переходе обратно на вкладку клиента получаем актуальный статус визита.
    window.addEventListener("focus", loadBookings);
    // Загружаем историю при открытии страницы
    await loadBookings();
});
