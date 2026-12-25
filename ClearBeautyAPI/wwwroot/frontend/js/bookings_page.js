function escapeHtmlBookingsPage(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function getStatusMeta(statusRaw) {
    const s = String(statusRaw ?? "").toLowerCase();
    if (s === "completed") return { key: "completed", text: "✓ Визит завершён" };
    if (s === "confirmed") return { key: "confirmed", text: "Запись подтверждена" };
    if (s === "cancelled") return { key: "cancelled", text: "Отменена" };
    return { key: "confirmed", text: "Запись подтверждена" };
}

function canLeaveReview(booking) {
    const status = String(booking.status ?? booking.Status ?? "").toLowerCase();
    if (status === "cancelled") return false;
    if (status === "completed") return true;

    const rawDate = booking.bookingDate ?? booking.BookingDate ?? booking.date;
    if (!rawDate) return false;
    const ts = new Date(rawDate).getTime();
    if (Number.isNaN(ts)) return false;

    // Разрешаем отзыв только после прошедшего визита (через 1 час после начала)
    return ts + 60 * 60 * 1000 <= Date.now();
}

function formatBookingTime(booking, date, valid) {
    const explicitTime = booking.time ?? booking.Time ?? booking.slotTime ?? booking.SlotTime;
    if (explicitTime) return String(explicitTime).slice(0, 5);
    if (!valid) return "";
    return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

document.addEventListener("DOMContentLoaded", async function () {
    const guestBox = document.getElementById("bookings-guest");
    const contentBox = document.getElementById("bookings-content");
    const listEl = document.getElementById("bookings-list");
    const filtersEl = document.getElementById("bookings-filters");
    if (!guestBox || !contentBox || !listEl) return;

    const user = window.ClearBeautyAuth ? ClearBeautyAuth.getCurrentUser() : null;
    const numericUserId = Number(user?.id);
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
        guestBox.hidden = false;
        contentBox.hidden = true;
        return;
    }

    guestBox.hidden = true;
    contentBox.hidden = false;
    let allBookings = [];
    let activeFilter = "all";

    function render() {
        const now = Date.now() - 60 * 60 * 1000;
        const filtered = allBookings.filter(b => {
            const status = getStatusMeta(b.status).key;
            if (activeFilter === "cancelled" || activeFilter === "completed")
                return status === activeFilter;
            if (activeFilter === "upcoming") {
                return status !== "cancelled" && status !== "completed"
                    && new Date(b.bookingDate).getTime() >= now;
            }
            return true;
        });
        filtersEl?.querySelectorAll("[data-filter]").forEach(btn => {
            btn.setAttribute("aria-pressed", String(btn.dataset.filter === activeFilter));
        });

        if (!filtered.length) {
            listEl.innerHTML = '<p class="bookings-empty">Записей в этой категории пока нет. <a href="index.html" class="text-link">Выбрать мастера →</a></p>';
            return;
        }
        listEl.innerHTML = filtered.map(b => {
            const rawDate = b.bookingDate ?? b.BookingDate ?? b.date;
            const date = new Date(rawDate);
            const valid = !!rawDate && !Number.isNaN(date.getTime());
            const month = valid ? date.toLocaleDateString("ru-RU", { month: "short" }).toUpperCase().replace(".", "") : "—";
            const day = valid ? date.getDate() : "—";
            const dateStr = valid ? date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : "";
            const timeStr = formatBookingTime(b, date, valid);
            const dateTime = [dateStr, timeStr].filter(Boolean).join(" · ");
            const status = getStatusMeta(b.status);
            const id = Number(b.id);
            const reviewHref = b.masterId ? `master_profile.html?id=${encodeURIComponent(b.masterId)}#reviews` : "";
            const name = b.serviceName || `Услуга #${b.serviceId}`;
            const price = b.servicePrice != null ? ` · ${b.servicePrice} ₽` : "";
            const details = !!b.masterComment;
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
        }).join("");

        listEl.querySelectorAll("[data-details]").forEach(btn => btn.addEventListener("click", () => {
            const b = allBookings.find(item => item.id === Number(btn.dataset.details));
            if (!b) return;
            alert(`Запись №${b.id}\nУслуга: ${b.serviceName || "Услуга"}\nМастер: ${b.masterName || "Мастер"}\nТелефон: ${b.clientPhone || "не указан"}\nСтатус: ${getStatusMeta(b.status).text}`
                + (b.status === "completed" && b.masterComment ? "\nКомментарий от мастера: " + b.masterComment : ""));
        }));

        listEl.querySelectorAll("[data-cancel]").forEach(btn => btn.addEventListener("click", async () => {
            const id = Number(btn.dataset.cancel);
            if (!confirm("Отменить эту запись?")) return;
            btn.disabled = true;
            try {
                // Отправляем на сервер номер записи, которую клиент хочет отменить.
                const res = await fetch(`/api/bookings/${id}/cancel`, { method: "PATCH", credentials: "same-origin" });
                if (!res.ok) {
                    if (res.status === 401 || res.status === 403) {
                        showLogin();
                        return;
                    }
                    const err = await res.json().catch(() => ({}));
                    alert(err.message || "Не удалось отменить запись.");
                    await loadBookings();
                    return;
                }
                const updated = await res.json();
                allBookings = allBookings.map(b => b.id === id ? updated : b);
                render();
            } catch (err) {
                alert("Не удалось отменить запись. Попробуйте ещё раз.");
                btn.disabled = false;
            }
        }));
    }

    function showLogin() {
        allBookings = [];
        listEl.innerHTML = '<p class="bookings-empty">Сессия закончилась. <a class="text-link" href="auth.html?reauth=1&next=bookings_beauty.html">Войдите заново →</a></p>';
    }

    async function loadBookings() {
        try {
            // Загружаем записи клиента заново и показываем сначала самые поздние по дате.
            const res = await fetch(`/api/bookings/user/${numericUserId}`, { cache: "no-store", credentials: "same-origin" });
            if (res.status === 401 || res.status === 403) return showLogin();
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const payload = await res.json();
            allBookings = (Array.isArray(payload) ? payload : []).slice()
                .sort((a, b) => new Date(b.bookingDate) - new Date(a.bookingDate));
            render();
        } catch (err) {
            console.error("Ошибка загрузки записей:", err);
            listEl.innerHTML = '<p class="bookings-empty">Не удалось загрузить записи. <button type="button" class="appointment-more" id="retry-bookings">Повторить</button></p>';
            document.getElementById("retry-bookings")?.addEventListener("click", loadBookings);
        }
    }

    filtersEl?.querySelectorAll("[data-filter]").forEach(btn => btn.addEventListener("click", () => {
        activeFilter = btn.dataset.filter || "all";
        render();
    }));
    // При переходе обратно на вкладку клиента получаем актуальный статус визита.
    window.addEventListener("focus", loadBookings);
    await loadBookings();
});
