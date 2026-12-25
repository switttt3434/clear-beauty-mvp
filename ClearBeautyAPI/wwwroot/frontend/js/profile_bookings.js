function escapeHtmlBooking(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

document.addEventListener("DOMContentLoaded", async function () {
    const container = document.getElementById("nearest-booking-container");
    if (!container) return;
    const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
    const userId = Number(user?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
        container.innerHTML = '<p class="bookings-empty">Войдите, чтобы увидеть свои записи</p>';
        return;
    }

    function renderCard(b) {
        const date = new Date(b.bookingDate);
        const valid = !Number.isNaN(date.getTime());
        const month = valid ? date.toLocaleDateString("ru-RU", { month: "short" }).toUpperCase().replace(".", "") : "—";
        const day = valid ? date.getDate() : "—";
        const dateTime = valid ? date.toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";
        const completed = b.status === "completed";
        const status = completed ? "completed" : "confirmed";
        const statusText = completed ? "✓ Визит завершён" : "Запись подтверждена";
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

    async function loadBookings() {
        try {
            // Из записей клиента выбираем ближайшие визиты и последний завершённый визит.
            const res = await fetch(`/api/bookings/user/${userId}`, { cache: "no-store", credentials: "same-origin" });
            if (res.status === 401 || res.status === 403) {
                container.innerHTML = '<p class="bookings-empty">Сессия закончилась. <a class="text-link" href="auth.html?reauth=1&next=profile_beauty.html">Войдите заново →</a></p>';
                return;
            }
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const payload = await res.json();
            const bookings = Array.isArray(payload) ? payload : [];
            const active = bookings.filter(b => b.status !== "cancelled" && b.status !== "completed")
                .sort((a, b) => new Date(a.bookingDate) - new Date(b.bookingDate));
            const upcoming = active.find(b => new Date(b.bookingDate).getTime() >= Date.now() - 3600000);
            const recent = bookings.filter(b => b.status === "completed")
                .sort((a, b) => new Date(b.completedAt || b.bookingDate) - new Date(a.completedAt || a.bookingDate))[0];
            const other = !upcoming && active.length ? active[active.length - 1] : null;
            container.innerHTML = [
                upcoming ? '<h4 class="booking-preview-title">Ближайшая запись</h4>' + renderCard(upcoming) : "",
                other ? '<h4 class="booking-preview-title">Последняя незавершённая запись</h4>' + renderCard(other) : "",
                recent ? '<h4 class="booking-preview-title">Последний завершённый визит</h4>' + renderCard(recent) : ""
            ].join("") || '<p class="bookings-empty">Нет предстоящих или завершённых визитов. <a class="text-link" href="bookings_beauty.html">Все записи →</a></p>';
        } catch (err) {
            console.error("Ошибка загрузки записей:", err);
            container.innerHTML = '<p class="bookings-empty">Не удалось загрузить записи. <button type="button" class="appointment-more" id="retry-profile-bookings">Повторить</button></p>';
            document.getElementById("retry-profile-bookings")?.addEventListener("click", loadBookings);
        }
    }
    window.addEventListener("focus", loadBookings);
    await loadBookings();
});
