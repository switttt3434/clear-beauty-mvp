// Готовим данные визита к вставке в разметку
function escapeHtmlBooking(value) {
    // Для пустых полей используем пустую строку и заменяем специальные символы HTML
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

// Загружаем историю после появления профиля
document.addEventListener("DOMContentLoaded", async function () {
    // Находим место для краткой истории визитов
    const container = document.getElementById("nearest-booking-container");
    // Если раздел отсутствует, загрузка не нужна
    if (!container) return;
    // Проверяем вход в аккаунт
    const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
    // Получаем числовой номер клиента
    const userId = Number(user?.id);
    // Без корректного номера запрос истории невозможен
    if (!Number.isInteger(userId) || userId <= 0) {
        // Предлагаем войти для просмотра записей
        container.innerHTML = '<p class="bookings-empty">Войдите, чтобы увидеть свои записи</p>';
        // Выходим из обработчика
        return;
    }

    // Собираем краткую карточку визита
    function renderCard(b) {
        // Переводим дату сервера в местное время
        const date = new Date(b.bookingDate);
        // Проверяем, распознана ли дата
        const valid = !Number.isNaN(date.getTime());
        // Готовим короткое название месяца
        const month = valid ? date.toLocaleDateString("ru-RU", { month: "short" }).toUpperCase().replace(".", "") : "—";
        // Извлекаем число для календарного значка
        const day = valid ? date.getDate() : "—";
        // Выводим дату и время по российским правилам
        const dateTime = valid ? date.toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";
        // Определяем, завершил ли мастер визит
        const completed = b.status === "completed";
        // Выбираем оформление для статуса
        const status = completed ? "completed" : "confirmed";
        // Готовим подпись для клиента
        const statusText = completed ? "✓ Визит завершён" : "Запись подтверждена";
        // Вставляем дату, услугу и имя мастера, а после визита добавляем комментарий
        return `
            <div class="appointment-card booking-history-card">
                <div class="appointment-date"><span>${escapeHtmlBooking(month)}</span><strong>${day}</strong></div>
                <div class="appointment-info">
                    <h4>${escapeHtmlBooking(b.serviceName || `Услуга #${b.serviceId}`)}</h4>
                    <p>${escapeHtmlBooking(b.masterName || "Мастер")}${b.salonName ? " · " + escapeHtmlBooking(b.salonName) : ""}</p>
                    <p>${escapeHtmlBooking(dateTime)}</p>
                    <span class="appointment-status visit-status-${status}">${statusText}</span>
                    ${completed && b.masterComment ? `<div class="visit-comment"><strong>Комментарий от мастера</strong><p>${escapeHtmlBooking(b.masterComment)}</p></div>` : ""}
                    <div class="booking-history-actions"><a class="appointment-more" href="bookings_beauty.html">Подробнее</a></div>
                </div>
            </div>`;
    }

    // Обновляем краткую историю профиля
    async function loadBookings() {
        // При ошибке переходим к обработчику catch
        try {
            // Из записей клиента выбираем ближайшие визиты и последний завершённый визит.
            const res = await fetch(`/api/bookings/user/${userId}`, { cache: "no-store", credentials: "same-origin" });
            // Проверяем, разрешён ли доступ к истории
            if (res.status === 401 || res.status === 403) {
                // Даём ссылку на повторный вход с возвратом в профиль
                container.innerHTML = '<p class="bookings-empty">Сессия закончилась. <a class="text-link" href="auth.html?reauth=1&next=profile_beauty.html">Войдите заново →</a></p>';
                // Выходим из обработчика
                return;
            }
            // Передаём остальные ошибки обработчику
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            // Разбираем ответ сервера
            const payload = await res.json();
            // Отбрасываем ответ неожиданного формата
            const bookings = Array.isArray(payload) ? payload : [];
            // Убираем отменённые и завершённые записи, остальные сортируем от ранних к поздним
            const active = bookings.filter(b => b.status !== "cancelled" && b.status !== "completed")
                // Располагаем записи по времени визита
                .sort((a, b) => new Date(a.bookingDate) - new Date(b.bookingDate));
            // Считаем визит ближайшим ещё час после его начала
            const upcoming = active.find(b => new Date(b.bookingDate).getTime() >= Date.now() - 3600000);
            // Среди завершённых находим последний по времени окончания
            const recent = bookings.filter(b => b.status === "completed")
                // Располагаем записи по времени визита
                .sort((a, b) => new Date(b.completedAt || b.bookingDate) - new Date(a.completedAt || a.bookingDate))[0];
            // Если будущих записей нет, ищем последнюю незавершённую
            const other = !upcoming && active.length ? active[active.length - 1] : null;
            // Собираем подходящие разделы профиля
            container.innerHTML = [
                // Первой показываем ближайшую запись, если она есть
                upcoming ? '<h4 class="booking-preview-title">Ближайшая запись</h4>' + renderCard(upcoming) : "",
                // При её отсутствии подставляем последнюю незавершённую
                other ? '<h4 class="booking-preview-title">Последняя незавершённая запись</h4>' + renderCard(other) : "",
                // Отдельно выводим последний состоявшийся визит
                recent ? '<h4 class="booking-preview-title">Последний завершённый визит</h4>' + renderCard(recent) : ""
            // Соединяем подготовленные части в одну строку
            ].join("") || '<p class="bookings-empty">Нет предстоящих или завершённых визитов. <a class="text-link" href="bookings_beauty.html">Все записи →</a></p>';
        // Обрабатываем ошибку предыдущей операции
        } catch (err) {
            // Сохраняем подробности ошибки в консоли
            console.error("Ошибка загрузки записей:", err);
            // Показываем сообщение вместо списка
            container.innerHTML = '<p class="bookings-empty">Не удалось загрузить записи. <button type="button" class="appointment-more" id="retry-profile-bookings">Повторить</button></p>';
            // Разрешаем повторить запрос прямо из профиля
            document.getElementById("retry-profile-bookings")?.addEventListener("click", loadBookings);
        }
    }
    // Проверяем изменения при возврате в окно
    window.addEventListener("focus", loadBookings);
    // Загружаем визиты сразу при открытии
    await loadBookings();
});
